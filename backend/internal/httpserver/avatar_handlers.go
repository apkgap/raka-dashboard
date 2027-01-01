package httpserver

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
)

const maxAvatarUploadBytes = 1024 * 1024 // 1 MB hard cap (client compresses to WebP <= 80 KB)

var allowedAvatarMIMEs = map[string]struct{}{
	"image/webp": {},
	"image/png":  {},
	"image/jpeg": {},
}

func (s *Server) lookupAvatarURL(ctx context.Context, userID int64) string {
	var updatedAt *time.Time
	err := s.pool.QueryRow(ctx, `SELECT avatar_updated_at FROM users WHERE id = $1`, userID).Scan(&updatedAt)
	if err != nil || updatedAt == nil {
		return ""
	}
	return fmt.Sprintf("/auth/avatar?v=%d", updatedAt.Unix())
}

func (s *Server) handleGetAvatar(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	var data []byte
	var mime *string
	err := s.pool.QueryRow(r.Context(), `
SELECT avatar_data, avatar_mime
FROM users
WHERE id = $1`, user.ID).Scan(&data, &mime)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			w.WriteHeader(http.StatusNotFound)
			return
		}
		s.log.Error("load user avatar", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "could not load avatar")
		return
	}
	if len(data) == 0 {
		w.WriteHeader(http.StatusNotFound)
		return
	}

	contentType := "image/webp"
	if mime != nil && *mime != "" {
		contentType = *mime
	}
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Cache-Control", "private, max-age=300")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

func (s *Server) handleUploadAvatar(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxAvatarUploadBytes+256*1024)
	if err := r.ParseMultipartForm(maxAvatarUploadBytes + 256*1024); err != nil {
		s.log.Error("parse avatar multipart form", "error", err)
		var maxBytesErr *http.MaxBytesError
		if errors.As(err, &maxBytesErr) {
			writeError(w, http.StatusRequestEntityTooLarge, "file_too_large", "ไฟล์รูปมีขนาดใหญ่เกินกำหนด (สูงสุด 1 MB)")
			return
		}
		writeError(w, http.StatusBadRequest, "invalid_file", "รูปแบบคำขออัปโหลดรูปไม่ถูกต้อง")
		return
	}
	defer func() {
		if r.MultipartForm != nil {
			_ = r.MultipartForm.RemoveAll()
		}
	}()

	file, _, err := r.FormFile("file")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_file", "ไม่พบไฟล์รูปที่อัปโหลด")
		return
	}
	defer file.Close()

	data, err := io.ReadAll(io.LimitReader(file, maxAvatarUploadBytes+1))
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_file", "ไม่สามารถอ่านไฟล์รูปได้")
		return
	}
	if len(data) == 0 || len(data) > maxAvatarUploadBytes {
		writeError(w, http.StatusBadRequest, "invalid_file", "ไฟล์รูปต้องมีขนาดไม่เกิน 1 MB")
		return
	}

	detected := http.DetectContentType(data)
	if _, allowed := allowedAvatarMIMEs[detected]; !allowed {
		writeError(w, http.StatusBadRequest, "invalid_file", "รองรับเฉพาะไฟล์รูป WebP, PNG หรือ JPG")
		return
	}

	var updatedAt time.Time
	err = s.pool.QueryRow(r.Context(), `
UPDATE users
SET avatar_data = $1,
    avatar_mime = $2,
    avatar_updated_at = now()
WHERE id = $3
RETURNING avatar_updated_at`, data, detected, user.ID).Scan(&updatedAt)
	if err != nil {
		s.log.Error("save user avatar", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "ไม่สามารถบันทึกรูปโปรไฟล์ได้")
		return
	}

	writeData(w, http.StatusOK, map[string]any{
		"avatar_url": fmt.Sprintf("/auth/avatar?v=%d", updatedAt.Unix()),
		"size_bytes": len(data),
		"mime_type":  detected,
	})
}

func (s *Server) handleDeleteAvatar(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	_, err := s.pool.Exec(r.Context(), `
UPDATE users
SET avatar_data = NULL,
    avatar_mime = NULL,
    avatar_updated_at = NULL
WHERE id = $1`, user.ID)
	if err != nil {
		s.log.Error("delete user avatar", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "ไม่สามารถลบรูปโปรไฟล์ได้")
		return
	}

	w.WriteHeader(http.StatusNoContent)
}
