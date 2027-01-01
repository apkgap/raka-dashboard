package httpserver

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"

	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
)

type userProfileMeta struct {
	DisplayName string
	Phone       string
	Bio         string
	LastLoginAt *time.Time
	CreatedAt   *time.Time
}

func (s *Server) lookupUserProfile(ctx context.Context, userID int64) userProfileMeta {
	var meta userProfileMeta
	_ = s.pool.QueryRow(ctx, `
SELECT COALESCE(display_name, ''), COALESCE(phone, ''), COALESCE(bio, ''), last_login_at, created_at
FROM users
WHERE id = $1`, userID).Scan(&meta.DisplayName, &meta.Phone, &meta.Bio, &meta.LastLoginAt, &meta.CreatedAt)
	return meta
}

func sessionRef(rawSessionID string) string {
	sum := sha256.Sum256([]byte(rawSessionID))
	return hex.EncodeToString(sum[:12])
}

func sanitizePhoneInput(raw string) (string, bool) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "", true
	}
	if utf8.RuneCountInString(trimmed) > 30 {
		return "", false
	}
	for _, r := range trimmed {
		if unicode.IsDigit(r) || r == '+' || r == '-' || r == '(' || r == ')' || r == ' ' {
			continue
		}
		return "", false
	}
	return trimmed, true
}

type updateProfileRequest struct {
	DisplayName string `json:"display_name"`
	Phone       string `json:"phone"`
	Bio         string `json:"bio"`
}

func (s *Server) handleUpdateProfile(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	var req updateProfileRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "ข้อมูลที่ส่งมาไม่ถูกต้อง")
		return
	}

	displayName := strings.TrimSpace(req.DisplayName)
	if utf8.RuneCountInString(displayName) > 80 {
		writeError(w, http.StatusBadRequest, "invalid_profile", "ชื่อที่แสดงต้องไม่เกิน 80 ตัวอักษร")
		return
	}

	phone, validPhone := sanitizePhoneInput(req.Phone)
	if !validPhone {
		writeError(w, http.StatusBadRequest, "invalid_profile", "เบอร์โทรศัพท์ต้องเป็นตัวเลขหรือเครื่องหมาย + - ( ) ไม่เกิน 30 ตัวอักษร")
		return
	}

	bio := strings.TrimSpace(req.Bio)
	if utf8.RuneCountInString(bio) > 240 {
		writeError(w, http.StatusBadRequest, "invalid_profile", "ข้อความแนะนำตัว/ตำแหน่งต้องไม่เกิน 240 ตัวอักษร")
		return
	}

	_, err := s.pool.Exec(r.Context(), `
UPDATE users
SET display_name = $1,
    phone = $2,
    bio = $3,
    updated_at = now()
WHERE id = $4`, displayName, phone, bio, user.ID)
	if err != nil {
		s.log.Error("update user profile", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "ไม่สามารถบันทึกข้อมูลส่วนตัวได้")
		return
	}

	writeData(w, http.StatusOK, s.buildUserResponse(r.Context(), user))
}

type changePasswordRequest struct {
	CurrentPassword string `json:"current_password"`
	NewPassword     string `json:"new_password"`
}

func (s *Server) handleChangePassword(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	var req changePasswordRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "ข้อมูลที่ส่งมาไม่ถูกต้อง")
		return
	}

	if req.CurrentPassword == "" {
		writeError(w, http.StatusBadRequest, "invalid_password", "กรุณากรอกรหัสผ่านปัจจุบัน")
		return
	}
	if utf8.RuneCountInString(req.NewPassword) < 8 || utf8.RuneCountInString(req.NewPassword) > 128 {
		writeError(w, http.StatusBadRequest, "invalid_password", "รหัสผ่านใหม่ต้องยาวระหว่าง 8 ถึง 128 ตัวอักษร")
		return
	}
	if req.NewPassword == req.CurrentPassword {
		writeError(w, http.StatusBadRequest, "invalid_password", "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม")
		return
	}

	var storedHash string
	err := s.pool.QueryRow(r.Context(), `SELECT password_hash FROM users WHERE id = $1`, user.ID).Scan(&storedHash)
	if err != nil {
		s.log.Error("load password hash", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "ไม่สามารถตรวจสอบรหัสผ่านได้")
		return
	}

	matched, err := auth.VerifyPassword(storedHash, req.CurrentPassword)
	if err != nil || !matched {
		writeError(w, http.StatusUnauthorized, "invalid_credentials", "รหัสผ่านปัจจุบันไม่ถูกต้อง")
		return
	}

	newHash, err := auth.HashPassword(req.NewPassword)
	if err != nil {
		s.log.Error("hash new password", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "ไม่สามารถเปลี่ยนรหัสผ่านได้")
		return
	}

	_, err = s.pool.Exec(r.Context(), `
UPDATE users
SET password_hash = $1,
    updated_at = now()
WHERE id = $2`, newHash, user.ID)
	if err != nil {
		s.log.Error("update password hash", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "ไม่สามารถบันทึกรหัสผ่านใหม่ได้")
		return
	}

	currentSessionID := ""
	if cookie, cookieErr := r.Cookie(sessionCookieName); cookieErr == nil {
		currentSessionID = cookie.Value
	}

	var revoked int64
	if currentSessionID != "" {
		tag, execErr := s.pool.Exec(r.Context(), `
DELETE FROM sessions
WHERE user_id = $1 AND id <> $2`, user.ID, currentSessionID)
		if execErr == nil {
			revoked = tag.RowsAffected()
		}
	}

	writeData(w, http.StatusOK, map[string]any{
		"changed":          true,
		"revoked_sessions": revoked,
	})
}

type sessionItemResponse struct {
	Ref       string    `json:"ref"`
	UserAgent string    `json:"user_agent"`
	CreatedAt time.Time `json:"created_at"`
	ExpiresAt time.Time `json:"expires_at"`
	IsCurrent bool      `json:"is_current"`
}

func (s *Server) handleListSessions(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	currentSessionID := ""
	if cookie, cookieErr := r.Cookie(sessionCookieName); cookieErr == nil {
		currentSessionID = cookie.Value
	}

	rows, err := s.pool.Query(r.Context(), `
SELECT id, COALESCE(user_agent, ''), created_at, expires_at
FROM sessions
WHERE user_id = $1 AND expires_at > now()
ORDER BY created_at DESC`, user.ID)
	if err != nil {
		s.log.Error("list user sessions", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "ไม่สามารถโหลดรายการอุปกรณ์ที่เข้าสู่ระบบได้")
		return
	}
	defer rows.Close()

	items := make([]sessionItemResponse, 0)
	for rows.Next() {
		var rawID, userAgent string
		var createdAt, expiresAt time.Time
		if scanErr := rows.Scan(&rawID, &userAgent, &createdAt, &expiresAt); scanErr != nil {
			continue
		}
		items = append(items, sessionItemResponse{
			Ref:       sessionRef(rawID),
			UserAgent: userAgent,
			CreatedAt: createdAt,
			ExpiresAt: expiresAt,
			IsCurrent: rawID == currentSessionID,
		})
	}

	writeData(w, http.StatusOK, map[string]any{"sessions": items})
}

func (s *Server) handleRevokeSession(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	targetRef := strings.TrimSpace(chi.URLParam(r, "ref"))
	if targetRef == "" {
		writeError(w, http.StatusBadRequest, "invalid_request", "ไม่พบรหัสอุปกรณ์ที่ต้องการยกเลิก")
		return
	}

	currentSessionID := ""
	if cookie, cookieErr := r.Cookie(sessionCookieName); cookieErr == nil {
		currentSessionID = cookie.Value
	}

	rows, err := s.pool.Query(r.Context(), `SELECT id FROM sessions WHERE user_id = $1`, user.ID)
	if err != nil {
		s.log.Error("find session to revoke", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "ไม่สามารถยกเลิกอุปกรณ์ได้")
		return
	}
	var matchedID string
	for rows.Next() {
		var rawID string
		if scanErr := rows.Scan(&rawID); scanErr == nil && sessionRef(rawID) == targetRef {
			matchedID = rawID
			break
		}
	}
	rows.Close()

	if matchedID == "" {
		writeError(w, http.StatusNotFound, "not_found", "ไม่พบอุปกรณ์ที่ต้องการยกเลิก")
		return
	}
	if matchedID == currentSessionID {
		writeError(w, http.StatusBadRequest, "invalid_request", "ไม่สามารถยกเลิกอุปกรณ์ที่กำลังใช้งานอยู่ได้ กรุณาใช้ปุ่มออกจากระบบแทน")
		return
	}

	if _, err := s.pool.Exec(r.Context(), `DELETE FROM sessions WHERE id = $1 AND user_id = $2`, matchedID, user.ID); err != nil {
		s.log.Error("delete session by ref", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "ไม่สามารถยกเลิกอุปกรณ์ได้")
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleRevokeOtherSessions(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	currentSessionID := ""
	if cookie, cookieErr := r.Cookie(sessionCookieName); cookieErr == nil {
		currentSessionID = cookie.Value
	}
	if currentSessionID == "" {
		writeError(w, http.StatusBadRequest, "invalid_request", "ไม่พบ session ปัจจุบัน")
		return
	}

	tag, err := s.pool.Exec(r.Context(), `
DELETE FROM sessions
WHERE user_id = $1 AND id <> $2`, user.ID, currentSessionID)
	if err != nil {
		s.log.Error("revoke other sessions", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "ไม่สามารถยกเลิกอุปกรณ์อื่นได้")
		return
	}

	writeData(w, http.StatusOK, map[string]any{"revoked": tag.RowsAffected()})
}
