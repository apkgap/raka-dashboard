package httpserver

import (
	"net/http"
	"time"

	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
)

const (
	sessionCookieName = "raka_session"
	csrfCookieName    = "raka_csrf"
)

func (s *Server) setAuthCookies(w http.ResponseWriter, session *auth.Session) {
	maxAge := int(time.Until(session.ExpiresAt).Seconds())
	if maxAge < 1 {
		maxAge = 1
	}

	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    session.ID,
		Path:     "/",
		Domain:   s.cfg.CookieDomain,
		HttpOnly: true,
		Secure:   s.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   maxAge,
		Expires:  session.ExpiresAt,
	})

	http.SetCookie(w, &http.Cookie{
		Name:     csrfCookieName,
		Value:    session.CSRF,
		Path:     "/",
		Domain:   s.cfg.CookieDomain,
		HttpOnly: false,
		Secure:   s.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   maxAge,
		Expires:  session.ExpiresAt,
	})
}

func (s *Server) setCSRFCookie(w http.ResponseWriter, token string) {
	expires := time.Now().Add(s.cfg.SessionTTL)

	http.SetCookie(w, &http.Cookie{
		Name:     csrfCookieName,
		Value:    token,
		Path:     "/",
		Domain:   s.cfg.CookieDomain,
		HttpOnly: false,
		Secure:   s.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   int(s.cfg.SessionTTL.Seconds()),
		Expires:  expires,
	})
}

func (s *Server) clearAuthCookies(w http.ResponseWriter) {
	expired := time.Unix(1, 0)

	for _, name := range []string{sessionCookieName, csrfCookieName} {
		http.SetCookie(w, &http.Cookie{
			Name:     name,
			Value:    "",
			Path:     "/",
			Domain:   s.cfg.CookieDomain,
			HttpOnly: name == sessionCookieName,
			Secure:   s.cfg.CookieSecure,
			SameSite: http.SameSiteLaxMode,
			MaxAge:   -1,
			Expires:  expired,
		})
	}
}