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
	Model             string
	APIKey            string
	KeySource         string // "database" | "env" | "none"
	SystemPromptExtra string
	UpdatedAt         *time.Time
}

func (s *Server) loadAssistantConfig(ctx context.Context) assistantRuntimeConfig {
	cfg := assistantRuntimeConfig{
		Enabled:   true,
		Model:     defaultGeminiModel,
		KeySource: "none",
	}

	var dbModel, dbKey, dbExtra string
	var dbEnabled bool
	var updatedAt *time.Time
	err := s.pool.QueryRow(ctx, `
SELECT enabled, COALESCE(model, ''), COALESCE(api_key, ''), COALESCE(system_prompt_extra, ''), updated_at
FROM assistant_settings
WHERE id = 1`).Scan(&dbEnabled, &dbModel, &dbKey, &dbExtra, &updatedAt)
	if err == nil {
		cfg.Enabled = dbEnabled
		if strings.TrimSpace(dbModel) != "" {
			cfg.Model = strings.TrimSpace(dbModel)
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
		if envKey := strings.TrimSpace(os.Getenv("GEMINI_API_KEY")); envKey != "" {
			cfg.APIKey = envKey
			cfg.KeySource = "env"
		}
	}
	if cfg.Model == "" {
		if envModel := strings.TrimSpace(os.Getenv("GEMINI_MODEL")); envModel != "" {
			cfg.Model = envModel
		} else {
			cfg.Model = defaultGeminiModel
		}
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
	Model             *string `json:"model"`
	APIKey            *string `json:"api_key"`
	ClearAPIKey       *bool   `json:"clear_api_key"`
	SystemPromptExtra *string `json:"system_prompt_extra"`
}

var allowedGeminiModels = map[string]struct{}{
	"gemini-2.5-flash": {},
	"gemini-2.5-pro":   {},
	"gemini-2.0-flash": {},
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
	model := cur.Model
	if req.Model != nil {
		trimmed := strings.TrimSpace(*req.Model)
		if _, valid := allowedGeminiModels[trimmed]; !valid {
			writeError(w, http.StatusBadRequest, "invalid_model", "โมเดลที่เลือกไม่ถูกต้อง")
			return
		}
		model = trimmed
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
INSERT INTO assistant_settings (id, enabled, model, api_key, system_prompt_extra, updated_by, updated_at)
VALUES (1, $1, $2, $3, $4, $5, now())
ON CONFLICT (id) DO UPDATE
SET enabled = EXCLUDED.enabled,
    model = EXCLUDED.model,
    api_key = EXCLUDED.api_key,
    system_prompt_extra = EXCLUDED.system_prompt_extra,
    updated_by = EXCLUDED.updated_by,
    updated_at = now()`, enabled, model, nextDBKey, extra, user.ID)
	if err != nil {
		s.log.Error("save assistant settings", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "ไม่สามารถบันทึกการตั้งค่าผู้ช่วย AI ได้")
		return
	}

	s.handleGetAssistantSettings(w, r)
}

func (s *Server) handleTestAssistantSettings(w http.ResponseWriter, r *http.Request) {
	cfg := s.loadAssistantConfig(r.Context())
	if cfg.APIKey == "" {
		writeError(w, http.StatusBadRequest, "assistant_not_configured", "ยังไม่ได้ตั้งค่า GEMINI_API_KEY")
		return
	}

	contents := []map[string]any{
		{
			"role":  "user",
			"parts": []map[string]any{{"text": "ตอบสั้นๆ ว่าพร้อมทำงาน"}},
		},
	}
	resp, err := callGeminiAPI(r.Context(), cfg.APIKey, cfg.Model, "ตอบภาษาไทยสั้นมากไม่เกิน 1 ประโยค", contents, nil)
	if err != nil {
		writeError(w, http.StatusBadGateway, "assistant_test_failed", err.Error())
		return
	}

	reply := "เชื่อมต่อสำเร็จ"
	if len(resp.Candidates) > 0 && len(resp.Candidates[0].Content.Parts) > 0 {
		if t := strings.TrimSpace(resp.Candidates[0].Content.Parts[0].Text); t != "" {
			reply = t
		}
	}
	writeData(w, http.StatusOK, map[string]any{
		"ok":    true,
		"model": cfg.Model,
		"reply": reply,
	})
}
