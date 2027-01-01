package httpserver

import (
	"context"
	"errors"
	"net/http"
	"net/mail"
	"strings"
	"time"

	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
	"github.com/raka-gadget/raka-dashboard/backend/internal/db"
)

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type userResponse struct {
	ID          int64      `json:"id"`
	Email       string     `json:"email"`
	Role        string     `json:"role"`
	DisplayName string     `json:"display_name,omitempty"`
	Phone       string     `json:"phone,omitempty"`
	Bio         string     `json:"bio,omitempty"`
	AvatarURL   string     `json:"avatar_url,omitempty"`
	LastLoginAt *time.Time `json:"last_login_at,omitempty"`
	CreatedAt   *time.Time `json:"created_at,omitempty"`
}

func (s *Server) handleCSRF(w http.ResponseWriter, r *http.Request) {
	token := ""

	if cookie, err := r.Cookie(csrfCookieName); err == nil && cookie.Value != "" {
		token = cookie.Value
	} else {
		generated, err := auth.GenerateToken()
		if err != nil {
			s.log.Error("generate csrf token", "error", err)
			writeError(w, http.StatusInternalServerError, "internal_error", "could not issue CSRF token")
			return
		}
		token = generated
	}

	s.setCSRFCookie(w, token)
	writeData(w, http.StatusOK, map[string]string{"csrf_token": token})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var req loginRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "request body must be valid JSON")
		return
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))
	password := req.Password

	address, err := mail.ParseAddress(email)
	if err != nil || address.Address != email {
		writeError(w, http.StatusBadRequest, "invalid_email", "email is invalid")
		return
	}
	if password == "" {
		writeError(w, http.StatusBadRequest, "invalid_password", "password is required")
		return
	}

	limitKey := clientIP(r) + "|" + email
	if !s.loginLimiter.Allow(limitKey) {
		writeError(w, http.StatusTooManyRequests, "too_many_attempts", "too many login attempts, try again later")
		return
	}

	user, err := s.auth.Authenticate(r.Context(), email, password)
	if err != nil {
		if errors.Is(err, auth.ErrInvalidCredentials) {
			writeError(w, http.StatusUnauthorized, "invalid_credentials", "email or password is incorrect")
			return
		}
		s.log.Error("authenticate user", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "could not authenticate")
		return
	}

	if cookie, cookieErr := r.Cookie(sessionCookieName); cookieErr == nil && cookie.Value != "" {
		_ = s.auth.DeleteSession(r.Context(), cookie.Value)
	}

	session, err := s.auth.CreateSession(r.Context(), user.ID, r.UserAgent())
	if err != nil {
		s.log.Error("create session", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "could not create session")
		return
	}

	s.setAuthCookies(w, session)
	writeData(w, http.StatusOK, s.buildUserResponse(r.Context(), user))
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	writeData(w, http.StatusOK, s.buildUserResponse(r.Context(), user))
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(sessionCookieName); err == nil && cookie.Value != "" {
		if err := s.auth.DeleteSession(r.Context(), cookie.Value); err != nil {
			s.log.Error("delete session", "error", err)
		}
	}

	s.clearAuthCookies(w)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) buildUserResponse(ctx context.Context, user *db.User) userResponse {
	profile := s.lookupUserProfile(ctx, user.ID)
	return userResponse{
		ID:          user.ID,
		Email:       user.Email,
		Role:        user.Role,
		DisplayName: profile.DisplayName,
		Phone:       profile.Phone,
		Bio:         profile.Bio,
		AvatarURL:   s.lookupAvatarURL(ctx, user.ID),
		LastLoginAt: profile.LastLoginAt,
		CreatedAt:   profile.CreatedAt,
	}
}