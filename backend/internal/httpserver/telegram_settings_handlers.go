package httpserver

import (
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/raka-gadget/raka-dashboard/backend/internal/notify"
)

type telegramRuntimeConfig struct {
	Enabled      bool
	BotToken     string
	ChatID       string
	TokenSource  string // "database" | "env" | "none"
	ChatIDSource string // "database" | "env" | "none"
	DigestHour   int
	DigestMinute int
	UpdatedAt    *time.Time
}

func (s *Server) loadTelegramRuntimeConfig(ctx context.Context) telegramRuntimeConfig {
	cfg := telegramRuntimeConfig{
		Enabled:      true,
		TokenSource:  "none",
		ChatIDSource: "none",
		DigestHour:   21,
		DigestMinute: 0,
	}

	var dbEnabled bool
	var dbToken, dbChatID string
	var dbHour, dbMinute int
	var updatedAt *time.Time
	err := s.pool.QueryRow(ctx, `
SELECT enabled, COALESCE(bot_token, ''), COALESCE(chat_id, ''),
       COALESCE(digest_hour, 21), COALESCE(digest_minute, 0), updated_at
FROM telegram_settings
WHERE id = 1`).Scan(&dbEnabled, &dbToken, &dbChatID, &dbHour, &dbMinute, &updatedAt)
	if err == nil {
		cfg.Enabled = dbEnabled
		cfg.DigestHour = dbHour
		cfg.DigestMinute = dbMinute
		cfg.UpdatedAt = updatedAt
		if strings.TrimSpace(dbToken) != "" {
			cfg.BotToken = strings.TrimSpace(dbToken)
			cfg.TokenSource = "database"
		}
		if strings.TrimSpace(dbChatID) != "" {
			cfg.ChatID = strings.TrimSpace(dbChatID)
			cfg.ChatIDSource = "database"
		}
	}

	// Fallback to environment variables when not stored in DB.
	if cfg.BotToken == "" && strings.TrimSpace(s.cfg.TelegramBotToken) != "" {
		cfg.BotToken = strings.TrimSpace(s.cfg.TelegramBotToken)
		cfg.TokenSource = "env"
	}
	if cfg.ChatID == "" && strings.TrimSpace(s.cfg.TelegramChatID) != "" {
		cfg.ChatID = strings.TrimSpace(s.cfg.TelegramChatID)
		cfg.ChatIDSource = "env"
	}
	return cfg
}

func (s *Server) loadTelegramNotifier(ctx context.Context) (*notify.Telegram, telegramRuntimeConfig) {
	cfg := s.loadTelegramRuntimeConfig(ctx)
	return notify.NewTelegram(cfg.BotToken, cfg.ChatID), cfg
}

func (s *Server) handleGetTelegramSettings(w http.ResponseWriter, r *http.Request) {
	cfg := s.loadTelegramRuntimeConfig(r.Context())
	writeData(w, http.StatusOK, map[string]any{
		"enabled":          cfg.Enabled,
		"has_bot_token":    cfg.BotToken != "",
		"bot_token_masked": maskAPIKey(cfg.BotToken),
		"token_source":     cfg.TokenSource,
		"chat_id":          cfg.ChatID,
		"chat_id_source":   cfg.ChatIDSource,
		"digest_hour":      cfg.DigestHour,
		"digest_minute":    cfg.DigestMinute,
		"configured":       cfg.BotToken != "" && cfg.ChatID != "",
		"updated_at":       cfg.UpdatedAt,
	})
}

type updateTelegramSettingsRequest struct {
	Enabled       *bool   `json:"enabled"`
	BotToken      *string `json:"bot_token"`
	ClearBotToken bool    `json:"clear_bot_token"`
	ChatID        *string `json:"chat_id"`
	DigestHour    *int    `json:"digest_hour"`
	DigestMinute  *int    `json:"digest_minute"`
}

func (s *Server) handleUpdateTelegramSettings(w http.ResponseWriter, r *http.Request) {
	var req updateTelegramSettingsRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "รูปแบบข้อมูลไม่ถูกต้อง")
		return
	}

	var currentEnabled bool = true
	var currentToken, currentChatID string
	var currentHour, currentMinute int = 21, 0
	_ = s.pool.QueryRow(r.Context(), `
SELECT enabled, COALESCE(bot_token, ''), COALESCE(chat_id, ''),
       COALESCE(digest_hour, 21), COALESCE(digest_minute, 0)
FROM telegram_settings
WHERE id = 1`).Scan(&currentEnabled, &currentToken, &currentChatID, &currentHour, &currentMinute)

	if req.Enabled != nil {
		currentEnabled = *req.Enabled
	}
	if req.ClearBotToken {
		currentToken = ""
	} else if req.BotToken != nil && strings.TrimSpace(*req.BotToken) != "" {
		currentToken = strings.TrimSpace(*req.BotToken)
	}
	if req.ChatID != nil {
		currentChatID = strings.TrimSpace(*req.ChatID)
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
INSERT INTO telegram_settings (id, enabled, bot_token, chat_id, digest_hour, digest_minute, updated_at)
VALUES (1, $1, $2, $3, $4, $5, now())
ON CONFLICT (id) DO UPDATE SET
  enabled       = EXCLUDED.enabled,
  bot_token     = EXCLUDED.bot_token,
  chat_id       = EXCLUDED.chat_id,
  digest_hour   = EXCLUDED.digest_hour,
  digest_minute = EXCLUDED.digest_minute,
  updated_at    = now()`,
		currentEnabled, currentToken, currentChatID, currentHour, currentMinute)
	if err != nil {
		s.log.Error("update telegram settings", "error", err)
		writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถบันทึกการตั้งค่า Telegram ได้")
		return
	}

	s.handleGetTelegramSettings(w, r)
}
