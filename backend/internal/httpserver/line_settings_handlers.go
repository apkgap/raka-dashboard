package httpserver

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/raka-gadget/raka-dashboard/backend/internal/notify"
)

type lineRuntimeConfig struct {
	Enabled        bool
	AccessToken    string
	TargetID       string
	TokenSource    string // "database" | "env" | "none"
	TargetIDSource string // "database" | "env" | "none"
	DigestHour     int
	DigestMinute   int
	UpdatedAt      *time.Time
}

func (s *Server) loadLineRuntimeConfig(ctx context.Context) lineRuntimeConfig {
	cfg := lineRuntimeConfig{
		Enabled:        true,
		TokenSource:    "none",
		TargetIDSource: "none",
		DigestHour:     21,
		DigestMinute:   0,
	}

	var dbEnabled bool
	var dbToken, dbTargetID string
	var dbHour, dbMinute int
	var updatedAt *time.Time
	err := s.pool.QueryRow(ctx, `
SELECT enabled, COALESCE(channel_access_token, ''), COALESCE(target_id, ''),
       COALESCE(digest_hour, 21), COALESCE(digest_minute, 0), updated_at
FROM line_settings
WHERE id = 1`).Scan(&dbEnabled, &dbToken, &dbTargetID, &dbHour, &dbMinute, &updatedAt)
	if err == nil {
		cfg.Enabled = dbEnabled
		cfg.DigestHour = dbHour
		cfg.DigestMinute = dbMinute
		cfg.UpdatedAt = updatedAt
		if strings.TrimSpace(dbToken) != "" {
			cfg.AccessToken = strings.TrimSpace(dbToken)
			cfg.TokenSource = "database"
		}
		if strings.TrimSpace(dbTargetID) != "" {
			cfg.TargetID = strings.TrimSpace(dbTargetID)
			cfg.TargetIDSource = "database"
		}
	}

	if cfg.AccessToken == "" {
		if envTok := strings.TrimSpace(os.Getenv("LINE_CHANNEL_ACCESS_TOKEN")); envTok != "" {
			cfg.AccessToken = envTok
			cfg.TokenSource = "env"
		}
	}
	if cfg.TargetID == "" {
		if envTarget := strings.TrimSpace(os.Getenv("LINE_TARGET_ID")); envTarget != "" {
			cfg.TargetID = envTarget
			cfg.TargetIDSource = "env"
		}
	}
	return cfg
}

func (s *Server) loadLineNotifier(ctx context.Context) (*notify.Line, lineRuntimeConfig) {
	cfg := s.loadLineRuntimeConfig(ctx)
	return notify.NewLine(cfg.AccessToken, cfg.TargetID), cfg
}

func (s *Server) handleGetLineSettings(w http.ResponseWriter, r *http.Request) {
	cfg := s.loadLineRuntimeConfig(r.Context())
	writeData(w, http.StatusOK, map[string]any{
		"enabled":              cfg.Enabled,
		"has_access_token":     cfg.AccessToken != "",
		"access_token_masked":  maskAPIKey(cfg.AccessToken),
		"token_source":         cfg.TokenSource,
		"target_id":            cfg.TargetID,
		"target_id_source":     cfg.TargetIDSource,
		"digest_hour":          cfg.DigestHour,
		"digest_minute":        cfg.DigestMinute,
		"configured":           cfg.AccessToken != "" && cfg.TargetID != "",
		"updated_at":           cfg.UpdatedAt,
	})
}

type updateLineSettingsRequest struct {
	Enabled          *bool   `json:"enabled"`
	AccessToken      *string `json:"channel_access_token"`
	ClearAccessToken bool    `json:"clear_access_token"`
	TargetID         *string `json:"target_id"`
	DigestHour       *int    `json:"digest_hour"`
	DigestMinute     *int    `json:"digest_minute"`
}

func (s *Server) handleUpdateLineSettings(w http.ResponseWriter, r *http.Request) {
	var req updateLineSettingsRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "รูปแบบข้อมูลไม่ถูกต้อง")
		return
	}

	var currentEnabled = true
	var currentToken, currentTargetID string
	var currentHour, currentMinute = 21, 0
	_ = s.pool.QueryRow(r.Context(), `
SELECT enabled, COALESCE(channel_access_token, ''), COALESCE(target_id, ''),
       COALESCE(digest_hour, 21), COALESCE(digest_minute, 0)
FROM line_settings
WHERE id = 1`).Scan(&currentEnabled, &currentToken, &currentTargetID, &currentHour, &currentMinute)

	if req.Enabled != nil {
		currentEnabled = *req.Enabled
	}
	if req.ClearAccessToken {
		currentToken = ""
	} else if req.AccessToken != nil && strings.TrimSpace(*req.AccessToken) != "" {
		currentToken = strings.TrimSpace(*req.AccessToken)
	}
	if req.TargetID != nil {
		currentTargetID = strings.TrimSpace(*req.TargetID)
	}
	if req.DigestHour != nil {
		if *req.DigestHour < 0 || *req.DigestHour > 23 {
			writeError(w, http.StatusBadRequest, "invalid_hour", "ชั่วโมงต้องอยู่ระหว่าง 0 ถึง 23")
			return
		}
		currentHour = *req.DigestHour
	}
	if req.DigestMinute != nil {
		if *req.DigestMinute < 0 || *req.DigestMinute > 59 {
			writeError(w, http.StatusBadRequest, "invalid_minute", "นาทีต้องอยู่ระหว่าง 0 ถึง 59")
			return
		}
		currentMinute = *req.DigestMinute
	}

	_, err := s.pool.Exec(r.Context(), `
INSERT INTO line_settings (id, enabled, channel_access_token, target_id, digest_hour, digest_minute, updated_at)
VALUES (1, $1, $2, $3, $4, $5, now())
ON CONFLICT (id) DO UPDATE SET
  enabled              = EXCLUDED.enabled,
  channel_access_token = EXCLUDED.channel_access_token,
  target_id            = EXCLUDED.target_id,
  digest_hour          = EXCLUDED.digest_hour,
  digest_minute        = EXCLUDED.digest_minute,
  updated_at           = now()`,
		currentEnabled, currentToken, currentTargetID, currentHour, currentMinute)
	if err != nil {
		s.log.Error("update line settings", "error", err)
		writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถบันทึกการตั้งค่า LINE ได้")
		return
	}

	s.handleGetLineSettings(w, r)
}

func (s *Server) handleLineTest(w http.ResponseWriter, r *http.Request) {
	notifier, _ := s.loadLineNotifier(r.Context())
	if !notifier.Configured() {
		writeError(w, http.StatusBadRequest, "line_not_configured",
			"กรุณาตั้งค่า Channel Access Token และ Target ID ที่หน้า ตั้งค่า → LINE ก่อน")
		return
	}
	if err := notifier.Send(r.Context(), "ทดสอบการเชื่อมต่อแจ้งเตือน RAKA GADGET ผ่าน LINE"); err != nil {
		s.log.Error("line test send", "error", err)
		writeError(w, http.StatusBadGateway, "line_error", err.Error())
		return
	}
	writeData(w, http.StatusOK, map[string]bool{"sent": true})
}

func (s *Server) handleLineDigest(w http.ResponseWriter, r *http.Request) {
	notifier, _ := s.loadLineNotifier(r.Context())
	if !notifier.Configured() {
		writeError(w, http.StatusBadRequest, "line_not_configured",
			"กรุณาตั้งค่า Channel Access Token และ Target ID ที่หน้า ตั้งค่า → LINE ก่อน")
		return
	}
	msg, err := s.buildDailyDigestMessage(r.Context(), time.Now().In(s.sales.loc))
	if err != nil {
		s.log.Error("line digest query", "error", err)
		writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถสรุปยอดประจำวันได้")
		return
	}
	if err := notifier.Send(r.Context(), msg); err != nil {
		s.log.Error("line digest send", "error", err)
		writeError(w, http.StatusBadGateway, "line_error", err.Error())
		return
	}
	writeData(w, http.StatusOK, map[string]any{"sent": true, "message": msg})
}

func (s *Server) forwardNotificationToLine(nType, sev, title, body string) {
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()

		notifier, cfg := s.loadLineNotifier(ctx)
		if !cfg.Enabled || !notifier.Configured() {
			return
		}

		prefix := "🔔"
		switch nType {
		case "calendar":
			prefix = "📅"
		case "payment":
			prefix = "💳"
		case "order":
			prefix = "📦"
		}
		if sev == "danger" {
			prefix = "🚨"
		}

		msg := fmt.Sprintf("%s %s", prefix, title)
		if body != "" {
			msg += "\n" + body
		}
		if err := notifier.Send(ctx, msg); err != nil {
			s.log.Warn("line notification forward failed", "type", nType, "error", err)
		}
	}()
}
