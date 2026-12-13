package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/raka-gadget/raka-dashboard/backend/internal/db"
)

var (
	ErrInvalidCredentials = errors.New("invalid credentials")
	ErrInvalidSession     = errors.New("invalid session")
)

type Service struct {
	queries   *db.Queries
	ttl       time.Duration
	dummyHash string
}

type Session struct {
	ID        string
	CSRF      string
	ExpiresAt time.Time
}

func NewService(queries *db.Queries, ttl time.Duration) *Service {
	dummyHash, _ := HashPassword("dummy-password-for-timing")
	return &Service{
		queries:   queries,
		ttl:       ttl,
		dummyHash: dummyHash,
	}
}

func (s *Service) Authenticate(ctx context.Context, email, password string) (*db.User, error) {
	email = strings.ToLower(strings.TrimSpace(email))

	user, err := s.queries.GetUserByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			_, _ = VerifyPassword(s.dummyHash, password)
			return nil, ErrInvalidCredentials
		}
		return nil, fmt.Errorf("get user by email: %w", err)
	}

	ok, err := VerifyPassword(user.PasswordHash, password)
	if err != nil {
		return nil, fmt.Errorf("verify password: %w", err)
	}
	if !ok {
		return nil, ErrInvalidCredentials
	}

	if err := s.queries.UpdateLastLogin(ctx, user.ID); err != nil {
		return nil, fmt.Errorf("update last login: %w", err)
	}

	return user, nil
}

func (s *Service) CreateSession(ctx context.Context, userID int64, userAgent string) (*Session, error) {
	rawID, err := GenerateToken()
	if err != nil {
		return nil, fmt.Errorf("generate session id: %w", err)
	}

	csrf, err := GenerateToken()
	if err != nil {
		return nil, fmt.Errorf("generate csrf token: %w", err)
	}

	expiresAt := time.Now().Add(s.ttl)

	var ua *string
	if strings.TrimSpace(userAgent) != "" {
		ua = &userAgent
	}

	_, err = s.queries.CreateSession(ctx, &db.CreateSessionParams{
		ID:        hashSessionID(rawID),
		UserID:    userID,
		CsrfToken: csrf,
		UserAgent: ua,
		ExpiresAt: pgtype.Timestamptz{Time: expiresAt, Valid: true},
	})
	if err != nil {
		return nil, fmt.Errorf("create session: %w", err)
	}

	// Old rows are dead weight and made the table look like 100 live logins:
	// sweeping them here costs one indexed delete per login.
	_ = s.queries.DeleteExpiredSessions(ctx)

	return &Session{
		ID:        rawID,
		CSRF:      csrf,
		ExpiresAt: expiresAt,
	}, nil
}

func (s *Service) SessionUser(ctx context.Context, rawID string) (*db.User, error) {
	if rawID == "" {
		return nil, ErrInvalidSession
	}

	user, err := s.queries.GetSessionUser(ctx, hashSessionID(rawID))
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrInvalidSession
		}
		return nil, fmt.Errorf("get session user: %w", err)
	}

	return user, nil
}

func (s *Service) DeleteSession(ctx context.Context, rawID string) error {
	if rawID == "" {
		return nil
	}
	if err := s.queries.DeleteSession(ctx, hashSessionID(rawID)); err != nil {
		return fmt.Errorf("delete session: %w", err)
	}
	return nil
}

func hashSessionID(rawID string) string {
	sum := sha256.Sum256([]byte(rawID))
	return hex.EncodeToString(sum[:])
}

func GenerateToken() (string, error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}