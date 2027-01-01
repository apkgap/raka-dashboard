package httpserver

import (
	"context"
	"net/http"
	"os"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
)

type assistantRuntimeConfig struct {
	Enabled           bool
	Provider          string
	BaseURL           string
	BotID             string
	Model             string
	APIKey            string
	KeySource         string // "database" | "env" | "none"
	SystemPromptExtra string
	UpdatedAt         *time.Time
}

func (s *Server) loadAssistantConfig(ctx context.Context) assistantRuntimeConfig {
	cfg := assistantRuntimeConfig{
		Enabled:   true,
		Provider:  providerGemini,
		Model:     defaultGeminiModel,
		KeySource: "none",
	}

	var dbProvider, dbBaseURL, dbBotID, dbModel, dbKey, dbExtra string
	var dbEnabled bool
	var updatedAt *time.Time
	err := s.pool.QueryRow(ctx, `
SELECT enabled, COALESCE(provider, 'gemini'), COALESCE(base_url, ''), COALESCE(bot_id, ''),
       COALESCE(model, ''), COALESCE(api_key, ''), COALESCE(system_prompt_extra, ''), updated_at
FROM assistant_settings
WHERE id = 1`).Scan(&dbEnabled, &dbProvider, &dbBaseURL, &dbBotID, &dbModel, &dbKey, &dbExtra, &updatedAt)
	if err == nil {
		cfg.Enabled = dbEnabled
		if p := strings.ToLower(strings.TrimSpace(dbProvider)); p != "" {
			if _, valid := allowedAssistantProviders[p]; valid {
				cfg.Provider = p
			}
		}
		cfg.BaseURL = strings.TrimSpace(dbBaseURL)
		cfg.BotID = strings.TrimSpace(dbBotID)
		if strings.TrimSpace(dbModel) != "" {
			cfg.Model = strings.TrimSpace(dbModel)
		} else {
			cfg.Model = defaultModelForProvider(cfg.Provider)
		}
		cfg.SystemPromptExtra = dbExtra
		cfg.UpdatedAt = updatedAt
		if strings.TrimSpace(dbKey) != "" {
			cfg.APIKey = strings.TrimSpace(dbKey)
			cfg.KeySource = "database"
		}
	}

	// Fallback to environment variables when not stored in DB.
	if cfg.APIKey == "" {
		var envName string
		switch cfg.Provider {
		case providerOpenRouter:
			envName = "OPENROUTER_API_KEY"
		case providerDeepSeek:
			envName = "DEEPSEEK_API_KEY"
		case providerCoze:
			envName = "COZE_API_KEY"
		case providerOpenAICompat:
			envName = "OPENAI_API_KEY"
		default:
			envName = "GEMINI_API_KEY"
		}
		if envKey := strings.TrimSpace(os.Getenv(envName)); envKey != "" {
			cfg.APIKey = envKey
			cfg.KeySource = "env"
		}
	}
	if cfg.BaseURL == "" {
		cfg.BaseURL = defaultBaseURLForProvider(cfg.Provider)
	}
	if cfg.Model == "" {
		cfg.Model = defaultModelForProvider(cfg.Provider)
	}
	return cfg
}

func maskAPIKey(key string) string {
	trimmed := strings.TrimSpace(key)
	if trimmed == "" {
		return ""
	}
	if len(trimmed) <= 4 {
		return "••••"
	}
	return "••••" + trimmed[len(trimmed)-4:]
}

func (s *Server) handleGetAssistantSettings(w http.ResponseWriter, r *http.Request) {
	cfg := s.loadAssistantConfig(r.Context())
	writeData(w, http.StatusOK, map[string]any{
		"enabled":             cfg.Enabled,
		"provider":            cfg.Provider,
		"base_url":            cfg.BaseURL,
		"bot_id":              cfg.BotID,
		"model":               cfg.Model,
		"has_api_key":         cfg.APIKey != "",
		"api_key_masked":      maskAPIKey(cfg.APIKey),
		"key_source":          cfg.KeySource,
		"system_prompt_extra": cfg.SystemPromptExtra,
		"updated_at":          cfg.UpdatedAt,
	})
}

type updateAssistantSettingsRequest struct {
	Enabled           *bool   `json:"enabled"`
	Provider          *string `json:"provider"`
	BaseURL           *string `json:"base_url"`
	BotID             *string `json:"bot_id"`
	Model             *string `json:"model"`
	APIKey            *string `json:"api_key"`
	ClearAPIKey       *bool   `json:"clear_api_key"`
	SystemPromptExtra *string `json:"system_prompt_extra"`
}

func (s *Server) handleUpdateAssistantSettings(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	var req updateAssistantSettingsRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "รูปแบบข้อมูลไม่ถูกต้อง")
		return
	}

	cur := s.loadAssistantConfig(r.Context())
	enabled := cur.Enabled
	if req.Enabled != nil {
		enabled = *req.Enabled
	}
	provider := cur.Provider
	if req.Provider != nil {
		trimmed := strings.ToLower(strings.TrimSpace(*req.Provider))
		if _, valid := allowedAssistantProviders[trimmed]; !valid {
			writeError(w, http.StatusBadRequest, "invalid_provider", "Provider ที่เลือกไม่ถูกต้อง")
			return
		}
		provider = trimmed
	}
	baseURL := cur.BaseURL
	if req.BaseURL != nil {
		baseURL = strings.TrimSpace(*req.BaseURL)
	}
	botID := cur.BotID
	if req.BotID != nil {
		botID = strings.TrimSpace(*req.BotID)
	}
	model := cur.Model
	if req.Model != nil {
		trimmed := strings.TrimSpace(*req.Model)
		if trimmed != "" {
			if utf8.RuneCountInString(trimmed) > 120 {
				writeError(w, http.StatusBadRequest, "invalid_model", "ชื่อโมเดลต้องไม่เกิน 120 ตัวอักษร")
				return
			}
			model = trimmed
		}
	}
	extra := cur.SystemPromptExtra
	if req.SystemPromptExtra != nil {
		trimmed := strings.TrimSpace(*req.SystemPromptExtra)
		if utf8.RuneCountInString(trimmed) > 2000 {
			writeError(w, http.StatusBadRequest, "invalid_prompt", "คำสั่งเพิ่มเติมต้องไม่เกิน 2,000 ตัวอักษร")
			return
		}
		extra = trimmed
	}

	// Keep existing DB key unless a new key is provided or clear_api_key is true.
	var existingDBKey string
	_ = s.pool.QueryRow(r.Context(), `SELECT COALESCE(api_key, '') FROM assistant_settings WHERE id = 1`).Scan(&existingDBKey)
	nextDBKey := existingDBKey
	if req.ClearAPIKey != nil && *req.ClearAPIKey {
		nextDBKey = ""
	} else if req.APIKey != nil {
		trimmedKey := strings.TrimSpace(*req.APIKey)
		if trimmedKey != "" {
			nextDBKey = trimmedKey
		}
	}

	_, err := s.pool.Exec(r.Context(), `
INSERT INTO assistant_settings (id, enabled, provider, base_url, bot_id, model, api_key, system_prompt_extra, updated_by, updated_at)
VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, now())
ON CONFLICT (id) DO UPDATE
SET enabled = EXCLUDED.enabled,
    provider = EXCLUDED.provider,
    base_url = EXCLUDED.base_url,
    bot_id = EXCLUDED.bot_id,
    model = EXCLUDED.model,
    api_key = EXCLUDED.api_key,
    system_prompt_extra = EXCLUDED.system_prompt_extra,
    updated_by = EXCLUDED.updated_by,
    updated_at = now()`, enabled, provider, baseURL, botID, model, nextDBKey, extra, user.ID)
	if err != nil {
		s.log.Error("save assistant settings", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "ไม่สามารถบันทึกการตั้งค่าผู้ช่วย AI ได้")
		return
	}

	s.handleGetAssistantSettings(w, r)
}

func (s *Server) handleTestAssistantSettings(w http.ResponseWriter, r *http.Request) {
	user, _ := auth.UserFromContext(r.Context())
	cfg := s.loadAssistantConfig(r.Context())
	if cfg.APIKey == "" {
		writeError(w, http.StatusBadRequest, "assistant_not_configured", "ยังไม่ได้ตั้งค่า API Key สำหรับ "+cfg.Provider)
		return
	}

	var (
		reply string
		err   error
	)
	switch cfg.Provider {
	case providerOpenRouter, providerDeepSeek, providerOpenAICompat:
		msgs := []map[string]any{
			{"role": "system", "content": "ตอบภาษาไทยสั้นมากไม่เกิน 1 ประโยค"},
			{"role": "user", "content": "ตอบสั้นๆ ว่าพร้อมทำงาน"},
		}
		var resp *openAIChatResponse
		resp, err = callOpenAICompatAPI(r.Context(), cfg, msgs, false)
		if err == nil && len(resp.Choices) > 0 {
			if t, ok := resp.Choices[0].Message.Content.(string); ok {
				reply = strings.TrimSpace(t)
			}
		}
	case providerCoze:
		var uid int64 = 1
		if user != nil {
			uid = user.ID
		}
		reply, err = callCozeChat(r.Context(), cfg, uid, []assistantMessage{{Role: "user", Text: "ตอบสั้นๆ ว่าพร้อมทำงาน"}})
	default:
		contents := []map[string]any{
			{"role": "user", "parts": []map[string]any{{"text": "ตอบสั้นๆ ว่าพร้อมทำงาน"}}},
		}
		var resp *geminiResponse
		resp, err = callGeminiAPI(r.Context(), cfg.APIKey, cfg.Model, "ตอบภาษาไทยสั้นมากไม่เกิน 1 ประโยค", contents, nil)
		if err == nil && len(resp.Candidates) > 0 && len(resp.Candidates[0].Content.Parts) > 0 {
			reply = strings.TrimSpace(resp.Candidates[0].Content.Parts[0].Text)
		}
	}

	if err != nil {
		writeError(w, http.StatusBadGateway, "assistant_test_failed", err.Error())
		return
	}
	if reply == "" {
		reply = "เชื่อมต่อสำเร็จ"
	}
	writeData(w, http.StatusOK, map[string]any{
		"ok":       true,
		"provider": cfg.Provider,
		"model":    cfg.Model,
		"reply":    reply,
	})
}
