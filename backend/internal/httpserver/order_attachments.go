package httpserver

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
)

const (
	maxOrderAttachmentBytes = 512 * 1024 // 512 KB server hard cap (client compresses WebP <= 100 KB)
	maxOrderAttachments     = 10
)

var attachmentFilePattern = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9._-]*\.(webp|jpe?g|png)$`)

type orderAttachmentPayload struct {
	ID        int64  `json:"id"`
	OrderID   int64  `json:"order_id"`
	Kind      string `json:"kind"`
	Path      string `json:"path"`
	URL       string `json:"url"`
	Mime      string `json:"mime"`
	Size      int64  `json:"size"`
	CreatedAt string `json:"created_at"`
}

func attachmentDir() string {
	if dir := strings.TrimSpace(os.Getenv("ORDER_ATTACHMENT_DIR")); dir != "" {
		return dir
	}
	return filepath.Join("data", "attachments")
}

func r2Configured() bool {
	return strings.TrimSpace(os.Getenv("R2_ACCOUNT_ID")) != "" &&
		strings.TrimSpace(os.Getenv("R2_ACCESS_KEY_ID")) != "" &&
		strings.TrimSpace(os.Getenv("R2_SECRET_ACCESS_KEY")) != "" &&
		strings.TrimSpace(os.Getenv("R2_BUCKET")) != ""
}

func attachmentPublicURL(storedPath string) string {
	if strings.HasPrefix(storedPath, "http://") || strings.HasPrefix(storedPath, "https://") {
		return storedPath
	}
	if pub := strings.TrimRight(strings.TrimSpace(os.Getenv("R2_PUBLIC_URL")), "/"); pub != "" && strings.HasPrefix(storedPath, "r2:") {
		return pub + "/" + strings.TrimPrefix(storedPath, "r2:")
	}
	return "/media/attachments/" + filepath.Base(storedPath)
}

func detectAllowedImageMime(data []byte) (mime string, ext string, ok bool) {
	if len(data) < 12 {
		return "", "", false
	}
	// WebP: RIFF....WEBP
	if bytes.Equal(data[0:4], []byte("RIFF")) && bytes.Equal(data[8:12], []byte("WEBP")) {
		return "image/webp", ".webp", true
	}
	// JPEG: FF D8 FF
	if data[0] == 0xFF && data[1] == 0xD8 && data[2] == 0xFF {
		return "image/jpeg", ".jpg", true
	}
	// PNG: 89 50 4E 47 0D 0A 1A 0A
	if bytes.Equal(data[0:8], []byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A}) {
		return "image/png", ".png", true
	}
	return "", "", false
}

func randomHex(n int) (string, error) {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func hmacSHA256(key []byte, data string) []byte {
	h := hmac.New(sha256.New, key)
	h.Write([]byte(data))
	return h.Sum(nil)
}

func sha256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

// putObjectR2 uploads bytes to Cloudflare R2 using pure-Go AWS SigV4 (no SDK dependency).
func putObjectR2(ctx context.Context, objectKey string, contentType string, data []byte) (string, error) {
	accountID := strings.TrimSpace(os.Getenv("R2_ACCOUNT_ID"))
	accessKey := strings.TrimSpace(os.Getenv("R2_ACCESS_KEY_ID"))
	secretKey := strings.TrimSpace(os.Getenv("R2_SECRET_ACCESS_KEY"))
	bucket := strings.TrimSpace(os.Getenv("R2_BUCKET"))
	publicURL := strings.TrimRight(strings.TrimSpace(os.Getenv("R2_PUBLIC_URL")), "/")

	host := fmt.Sprintf("%s.r2.cloudflarestorage.com", accountID)
	canonicalURI := "/" + bucket + "/" + strings.TrimLeft(objectKey, "/")
	endpoint := "https://" + host + canonicalURI

	now := time.Now().UTC()
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")
	payloadHash := sha256Hex(data)

	req, err := http.NewRequestWithContext(ctx, http.MethodPut, endpoint, bytes.NewReader(data))
	if err != nil {
		return "", err
	}
	req.Host = host
	req.ContentLength = int64(len(data))
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("X-Amz-Content-Sha256", payloadHash)
	req.Header.Set("X-Amz-Date", amzDate)

	canonicalHeaders := fmt.Sprintf("content-type:%s\nhost:%s\nx-amz-content-sha256:%s\nx-amz-date:%s\n",
		contentType, host, payloadHash, amzDate)
	signedHeaders := "content-type;host;x-amz-content-sha256;x-amz-date"
	canonicalRequest := strings.Join([]string{
		http.MethodPut,
		canonicalURI,
		"",
		canonicalHeaders,
		signedHeaders,
		payloadHash,
	}, "\n")

	region := "auto"
	service := "s3"
	credentialScope := fmt.Sprintf("%s/%s/%s/aws4_request", dateStamp, region, service)
	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256",
		amzDate,
		credentialScope,
		sha256Hex([]byte(canonicalRequest)),
	}, "\n")

	kDate := hmacSHA256([]byte("AWS4"+secretKey), dateStamp)
	kRegion := hmacSHA256(kDate, region)
	kService := hmacSHA256(kRegion, service)
	kSigning := hmacSHA256(kService, "aws4_request")
	signature := hex.EncodeToString(hmacSHA256(kSigning, stringToSign))

	authHeader := fmt.Sprintf("AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s",
		accessKey, credentialScope, signedHeaders, signature)
	req.Header.Set("Authorization", authHeader)

	client := &http.Client{Timeout: 20 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return "", fmt.Errorf("r2 upload failed (%d): %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}

	if publicURL != "" {
		return publicURL + "/" + strings.TrimLeft(objectKey, "/"), nil
	}
	return "r2:" + strings.TrimLeft(objectKey, "/"), nil
}

// getObjectR2 fetches a private object from Cloudflare R2 using pure-Go AWS SigV4.
func getObjectR2(ctx context.Context, objectKey string) ([]byte, string, error) {
	accountID := strings.TrimSpace(os.Getenv("R2_ACCOUNT_ID"))
	accessKey := strings.TrimSpace(os.Getenv("R2_ACCESS_KEY_ID"))
	secretKey := strings.TrimSpace(os.Getenv("R2_SECRET_ACCESS_KEY"))
	bucket := strings.TrimSpace(os.Getenv("R2_BUCKET"))

	host := fmt.Sprintf("%s.r2.cloudflarestorage.com", accountID)
	canonicalURI := "/" + bucket + "/" + strings.TrimLeft(objectKey, "/")
	endpoint := "https://" + host + canonicalURI

	now := time.Now().UTC()
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")
	emptyHash := sha256Hex(nil)

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, "", err
	}
	req.Host = host
	req.Header.Set("X-Amz-Content-Sha256", emptyHash)
	req.Header.Set("X-Amz-Date", amzDate)

	canonicalHeaders := fmt.Sprintf("host:%s\nx-amz-content-sha256:%s\nx-amz-date:%s\n",
		host, emptyHash, amzDate)
	signedHeaders := "host;x-amz-content-sha256;x-amz-date"
	canonicalRequest := strings.Join([]string{
		http.MethodGet,
		canonicalURI,
		"",
		canonicalHeaders,
		signedHeaders,
		emptyHash,
	}, "\n")

	region := "auto"
	service := "s3"
	credentialScope := fmt.Sprintf("%s/%s/%s/aws4_request", dateStamp, region, service)
	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256",
		amzDate,
		credentialScope,
		sha256Hex([]byte(canonicalRequest)),
	}, "\n")

	kDate := hmacSHA256([]byte("AWS4"+secretKey), dateStamp)
	kRegion := hmacSHA256(kDate, region)
	kService := hmacSHA256(kRegion, service)
	kSigning := hmacSHA256(kService, "aws4_request")
	signature := hex.EncodeToString(hmacSHA256(kSigning, stringToSign))

	authHeader := fmt.Sprintf("AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s",
		accessKey, credentialScope, signedHeaders, signature)
	req.Header.Set("Authorization", authHeader)

	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusNotFound {
		return nil, "", os.ErrNotExist
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return nil, "", fmt.Errorf("r2 get failed (%d): %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}

	data, err := io.ReadAll(io.LimitReader(resp.Body, 10*1024*1024))
	if err != nil {
		return nil, "", err
	}
	ct := resp.Header.Get("Content-Type")
	return data, ct, nil
}

func (s *Server) handleOrderAttachmentList(w http.ResponseWriter, r *http.Request) {
	ref := strings.TrimSpace(chi.URLParam(r, "id"))
	orderID, err := s.sales.ResolveOrderID(r.Context(), ref)
	if err != nil {
		writeError(w, http.StatusNotFound, apiCodeOrderNotFound, "order not found")
		return
	}

	rows, err := s.sales.pool.Query(r.Context(), `
		SELECT a.id, oa.order_id, oa.kind, a.path, a.mime, a.size, a.created_at
		FROM order_attachments oa
		JOIN attachments a ON a.id = oa.attachment_id
		WHERE oa.order_id = $1
		ORDER BY a.created_at ASC, a.id ASC`, orderID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to load order attachments")
		return
	}
	defer rows.Close()

	items := make([]orderAttachmentPayload, 0)
	for rows.Next() {
		var item orderAttachmentPayload
		var createdAt time.Time
		if scanErr := rows.Scan(&item.ID, &item.OrderID, &item.Kind, &item.Path, &item.Mime, &item.Size, &createdAt); scanErr != nil {
			continue
		}
		item.URL = attachmentPublicURL(item.Path)
		item.CreatedAt = createdAt.In(s.sales.loc).Format(time.RFC3339)
		items = append(items, item)
	}

	writeData(w, http.StatusOK, map[string]any{"items": items})
}

func (s *Server) handleOrderAttachmentUpload(w http.ResponseWriter, r *http.Request) {
	ref := strings.TrimSpace(chi.URLParam(r, "id"))
	orderID, err := s.sales.ResolveOrderID(r.Context(), ref)
	if err != nil {
		writeError(w, http.StatusNotFound, apiCodeOrderNotFound, "order not found")
		return
	}

	var existingCount int
	if err := s.sales.pool.QueryRow(r.Context(),
		`SELECT count(*) FROM order_attachments WHERE order_id = $1`, orderID,
	).Scan(&existingCount); err == nil && existingCount >= maxOrderAttachments {
		writeError(w, http.StatusBadRequest, "too_many_attachments", fmt.Sprintf("maximum %d attachments per order", maxOrderAttachments))
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxOrderAttachmentBytes+64*1024)
	if err := r.ParseMultipartForm(maxOrderAttachmentBytes + 64*1024); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_upload", "file too large or invalid multipart payload (max 512 KB)")
		return
	}

	file, _, err := r.FormFile("file")
	if err != nil {
		writeError(w, http.StatusBadRequest, "missing_file", "form field 'file' is required")
		return
	}
	defer func() { _ = file.Close() }()

	data, err := io.ReadAll(io.LimitReader(file, maxOrderAttachmentBytes+1))
	if err != nil {
		writeError(w, http.StatusBadRequest, "read_error", "failed to read uploaded file")
		return
	}
	if len(data) == 0 || len(data) > maxOrderAttachmentBytes {
		writeError(w, http.StatusBadRequest, "invalid_size", "image must be between 1 byte and 512 KB")
		return
	}

	mime, ext, ok := detectAllowedImageMime(data)
	if !ok {
		writeError(w, http.StatusBadRequest, "invalid_mime", "only WebP, JPEG, or PNG images are allowed")
		return
	}

	kind := strings.TrimSpace(r.FormValue("kind"))
	if kind != "receipt" && kind != "evidence" && kind != "other" {
		kind = "evidence"
	}

	randID, err := randomHex(12)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error", "failed to generate filename")
		return
	}
	filename := fmt.Sprintf("ord-%d-%s%s", orderID, randID, ext)
	sumHex := sha256Hex(data)

	var storedPath string
	if r2Configured() {
		objectKey := fmt.Sprintf("orders/%d/%s", orderID, filename)
		uploadedURL, upErr := putObjectR2(r.Context(), objectKey, mime, data)
		if upErr != nil {
			s.log.Error("r2 upload failed", "order_id", orderID, "error", upErr)
			writeError(w, http.StatusInternalServerError, "storage_error", "failed to upload image to storage")
			return
		}
		storedPath = uploadedURL
	} else {
		dir := attachmentDir()
		if mkErr := os.MkdirAll(dir, 0o755); mkErr != nil {
			writeError(w, http.StatusInternalServerError, "storage_error", "failed to prepare attachment directory")
			return
		}
		fullPath := filepath.Join(dir, filename)
		if wrErr := os.WriteFile(fullPath, data, 0o644); wrErr != nil {
			writeError(w, http.StatusInternalServerError, "storage_error", "failed to save attachment file")
			return
		}
		storedPath = filename
	}

	var uploadedBy *int64
	if user, hasUser := auth.UserFromContext(r.Context()); hasUser {
		id := user.ID
		uploadedBy = &id
	}

	tx, err := s.sales.pool.Begin(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback(r.Context()) }()

	var attachmentID int64
	var createdAt time.Time
	err = tx.QueryRow(r.Context(), `
		INSERT INTO attachments (path, mime, size, sha256, uploaded_by)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id, created_at`,
		storedPath, mime, int64(len(data)), sumHex, uploadedBy,
	).Scan(&attachmentID, &createdAt)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to record attachment")
		return
	}

	if _, err := tx.Exec(r.Context(), `
		INSERT INTO order_attachments (order_id, attachment_id, kind)
		VALUES ($1, $2, $3)`,
		orderID, attachmentID, kind,
	); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to link attachment to order")
		return
	}

	if err := tx.Commit(r.Context()); err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "failed to commit attachment")
		return
	}

	writeData(w, http.StatusCreated, orderAttachmentPayload{
		ID:        attachmentID,
		OrderID:   orderID,
		Kind:      kind,
		Path:      storedPath,
		URL:       attachmentPublicURL(storedPath),
		Mime:      mime,
		Size:      int64(len(data)),
		CreatedAt: createdAt.In(s.sales.loc).Format(time.RFC3339),
	})
}

func (s *Server) handleOrderAttachmentDelete(w http.ResponseWriter, r *http.Request) {
	ref := strings.TrimSpace(chi.URLParam(r, "id"))
	orderID, err := s.sales.ResolveOrderID(r.Context(), ref)
	if err != nil {
		writeError(w, http.StatusNotFound, apiCodeOrderNotFound, "order not found")
		return
	}
	attachmentID, err := strconv.ParseInt(strings.TrimSpace(chi.URLParam(r, "attachmentId")), 10, 64)
	if err != nil || attachmentID <= 0 {
		writeError(w, http.StatusBadRequest, "invalid_id", "invalid attachment id")
		return
	}

	var storedPath string
	err = s.sales.pool.QueryRow(r.Context(), `
		DELETE FROM attachments a
		USING order_attachments oa
		WHERE a.id = oa.attachment_id
		  AND oa.order_id = $1
		  AND a.id = $2
		RETURNING a.path`, orderID, attachmentID,
	).Scan(&storedPath)
	if err != nil {
		writeError(w, http.StatusNotFound, "attachment_not_found", "attachment not found")
		return
	}

	// Remove local file if stored on disk (ignore missing).
	if !strings.HasPrefix(storedPath, "http") && !strings.HasPrefix(storedPath, "r2:") {
		safeName := filepath.Base(storedPath)
		if attachmentFilePattern.MatchString(safeName) {
			_ = os.Remove(filepath.Join(attachmentDir(), safeName))
		}
	}

	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleAttachmentFile(w http.ResponseWriter, r *http.Request) {
	name := chi.URLParam(r, "file")
	if !attachmentFilePattern.MatchString(name) {
		writeError(w, http.StatusNotFound, "image_not_found", "image not found")
		return
	}

	// Serve from local disk first when present.
	path := filepath.Join(attachmentDir(), name)
	if info, err := os.Stat(path); err == nil && !info.IsDir() {
		w.Header().Set("Cache-Control", "private, max-age=3600")
		w.Header().Set("Content-Type", imageContentType(name))
		http.ServeFile(w, r, path)
		return
	}

	// Fall back to private Cloudflare R2 when configured.
	if r2Configured() {
		var storedPath string
		err := s.pool.QueryRow(r.Context(), `
SELECT path
FROM attachments
WHERE path = 'r2:' || $1 OR path LIKE 'r2:%/' || $1
LIMIT 1`, name).Scan(&storedPath)
		if err == nil && strings.HasPrefix(storedPath, "r2:") {
			objectKey := strings.TrimPrefix(storedPath, "r2:")
			data, ct, getErr := getObjectR2(r.Context(), objectKey)
			if getErr == nil {
				if ct == "" {
					ct = imageContentType(name)
				}
				w.Header().Set("Cache-Control", "private, max-age=3600")
				w.Header().Set("Content-Type", ct)
				w.Header().Set("X-Content-Type-Options", "nosniff")
				w.WriteHeader(http.StatusOK)
				_, _ = w.Write(data)
				return
			}
			if !errors.Is(getErr, os.ErrNotExist) {
				s.log.Error("fetch attachment from r2", "key", objectKey, "error", getErr)
			}
		}
	}

	writeError(w, http.StatusNotFound, "image_not_found", "image not found")
}
