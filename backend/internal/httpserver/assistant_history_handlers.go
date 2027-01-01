package httpserver

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"

	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
)

type assistantConversationItem struct {
	ID           int64     `json:"id"`
	Title        string    `json:"title"`
	Provider     string    `json:"provider"`
	Model        string    `json:"model"`
	MessageCount int       `json:"message_count"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

type assistantHistoryMessage struct {
	ID               int64                   `json:"id"`
	Role             string                  `json:"role"`
	Text             string                  `json:"text"`
	ToolCallsUsed    []string                `json:"tool_calls_used,omitempty"`
	PendingAction    *assistantPendingAction `json:"pending_action,omitempty"`
	Chart            *assistantChartData     `json:"chart,omitempty"`
	ActionState      string                  `json:"action_state,omitempty"`
	ConfirmedHref    string                  `json:"confirmed_href,omitempty"`
	ConfirmedSummary string                  `json:"confirmed_summary,omitempty"`
	CreatedAt        time.Time               `json:"created_at"`
}

func makeConversationTitle(text string) string {
	clean := strings.Join(strings.Fields(strings.TrimSpace(text)), " ")
	if clean == "" {
		return "แชทเสียง"
	}
	if utf8.RuneCountInString(clean) > 60 {
		runes := []rune(clean)
		return string(runes[:60]) + "…"
	}
	return clean
}

// ensureAssistantConversation verifies ownership if convID > 0, or creates a new row.
func (s *Server) ensureAssistantConversation(ctx context.Context, userID, convID int64, firstUserText, provider, model string) (int64, error) {
	if convID > 0 {
		var exists int64
		err := s.pool.QueryRow(ctx, `
SELECT id FROM assistant_conversations WHERE id = $1 AND user_id = $2`, convID, userID).Scan(&exists)
		if err == nil {
			_, _ = s.pool.Exec(ctx, `
UPDATE assistant_conversations SET provider = $1, model = $2, updated_at = now() WHERE id = $3`,
				provider, model, exists)
			return exists, nil
		}
	}
	var newID int64
	title := makeConversationTitle(firstUserText)
	err := s.pool.QueryRow(ctx, `
INSERT INTO assistant_conversations (user_id, title, provider, model)
VALUES ($1, $2, $3, $4)
RETURNING id`, userID, title, provider, model).Scan(&newID)
	return newID, err
}

func (s *Server) saveAssistantTurn(ctx context.Context, userID, convID int64, userText string, reply assistantChatResponse, provider, model string) (int64, int64, int64) {
	resolvedConvID, err := s.ensureAssistantConversation(ctx, userID, convID, userText, provider, model)
	if err != nil {
		s.log.Error("assistant save conversation", "error", err)
		return 0, 0, 0
	}

	var userMsgID int64
	if err := s.pool.QueryRow(ctx, `
INSERT INTO assistant_messages (conversation_id, role, content)
VALUES ($1, 'user', $2)
RETURNING id`, resolvedConvID, userText).Scan(&userMsgID); err != nil {
		s.log.Error("assistant save user message", "error", err)
	}

	var toolCallsJSON []byte
	if len(reply.ToolCallsUsed) > 0 {
		toolCallsJSON, _ = json.Marshal(reply.ToolCallsUsed)
	}
	var pendingJSON []byte
	var actionState any
	if reply.PendingAction != nil {
		pendingJSON, _ = json.Marshal(reply.PendingAction)
		actionState = "pending"
	}

	var chartJSON []byte
	if reply.Chart != nil {
		chartJSON, _ = json.Marshal(reply.Chart)
	}

	var assistantMsgID int64
	if err := s.pool.QueryRow(ctx, `
INSERT INTO assistant_messages (conversation_id, role, content, tool_calls, pending_action, chart, action_state)
VALUES ($1, 'assistant', $2, $3, $4, $5, $6)
RETURNING id`, resolvedConvID, reply.Reply, nullableBytes(toolCallsJSON), nullableBytes(pendingJSON), nullableBytes(chartJSON), actionState).Scan(&assistantMsgID); err != nil {
		s.log.Error("assistant save assistant message", "error", err)
	}

	_, _ = s.pool.Exec(ctx, `UPDATE assistant_conversations SET updated_at = now() WHERE id = $1`, resolvedConvID)
	return resolvedConvID, userMsgID, assistantMsgID
}

func nullableBytes(b []byte) any {
	if len(b) == 0 {
		return nil
	}
	return b
}

func (s *Server) handleListAssistantConversations(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	rows, err := s.pool.Query(r.Context(), `
SELECT c.id, c.title, c.provider, c.model,
       COALESCE((SELECT count(*)::int FROM assistant_messages m WHERE m.conversation_id = c.id), 0),
       c.created_at, c.updated_at
FROM assistant_conversations c
WHERE c.user_id = $1
ORDER BY c.updated_at DESC
LIMIT 50`, user.ID)
	if err != nil {
		s.log.Error("list assistant conversations", "error", err)
		writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถโหลดประวัติแชทได้")
		return
	}
	defer rows.Close()

	items := make([]assistantConversationItem, 0, 16)
	for rows.Next() {
		var it assistantConversationItem
		if err := rows.Scan(&it.ID, &it.Title, &it.Provider, &it.Model, &it.MessageCount, &it.CreatedAt, &it.UpdatedAt); err == nil {
			items = append(items, it)
		}
	}
	writeData(w, http.StatusOK, map[string]any{"conversations": items})
}

func (s *Server) handleGetAssistantConversation(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	convID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil || convID <= 0 {
		writeError(w, http.StatusBadRequest, "invalid_id", "รหัสแชทไม่ถูกต้อง")
		return
	}

	var conv assistantConversationItem
	err = s.pool.QueryRow(r.Context(), `
SELECT id, title, provider, model, created_at, updated_at
FROM assistant_conversations
WHERE id = $1 AND user_id = $2`, convID, user.ID).Scan(&conv.ID, &conv.Title, &conv.Provider, &conv.Model, &conv.CreatedAt, &conv.UpdatedAt)
	if err != nil {
		writeError(w, http.StatusNotFound, "not_found", "ไม่พบประวัติแชทนี้")
		return
	}

	rows, err := s.pool.Query(r.Context(), `
SELECT id, role, content, tool_calls, pending_action, chart,
       COALESCE(action_state, ''), COALESCE(confirmed_href, ''), COALESCE(confirmed_summary, ''),
       created_at
FROM assistant_messages
WHERE conversation_id = $1
ORDER BY id ASC`, convID)
	if err != nil {
		s.log.Error("get assistant messages", "error", err)
		writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถโหลดข้อความได้")
		return
	}
	defer rows.Close()

	msgs := make([]assistantHistoryMessage, 0, 16)
	for rows.Next() {
		var m assistantHistoryMessage
		var toolCallsRaw, pendingRaw, chartRaw []byte
		if err := rows.Scan(&m.ID, &m.Role, &m.Text, &toolCallsRaw, &pendingRaw, &chartRaw,
			&m.ActionState, &m.ConfirmedHref, &m.ConfirmedSummary, &m.CreatedAt); err != nil {
			continue
		}
		if len(toolCallsRaw) > 0 {
			_ = json.Unmarshal(toolCallsRaw, &m.ToolCallsUsed)
		}
		if len(pendingRaw) > 0 {
			var pa assistantPendingAction
			if json.Unmarshal(pendingRaw, &pa) == nil {
				m.PendingAction = &pa
			}
		}
		if len(chartRaw) > 0 {
			var ch assistantChartData
			if json.Unmarshal(chartRaw, &ch) == nil {
				m.Chart = &ch
			}
		}
		msgs = append(msgs, m)
	}
	conv.MessageCount = len(msgs)
	writeData(w, http.StatusOK, map[string]any{
		"conversation": conv,
		"messages":     msgs,
	})
}

func (s *Server) handleDeleteAssistantConversation(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	convID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil || convID <= 0 {
		writeError(w, http.StatusBadRequest, "invalid_id", "รหัสแชทไม่ถูกต้อง")
		return
	}

	tag, err := s.pool.Exec(r.Context(), `
DELETE FROM assistant_conversations WHERE id = $1 AND user_id = $2`, convID, user.ID)
	if err != nil {
		s.log.Error("delete assistant conversation", "error", err)
		writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถลบประวัติแชทได้")
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "not_found", "ไม่พบประวัติแชทนี้")
		return
	}
	writeData(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handlePatchAssistantMessage(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	msgID, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil || msgID <= 0 {
		writeError(w, http.StatusBadRequest, "invalid_id", "รหัสข้อความไม่ถูกต้อง")
		return
	}

	var req struct {
		ActionState string `json:"action_state"`
	}
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "รูปแบบคำขอไม่ถูกต้อง")
		return
	}
	if req.ActionState != "cancelled" && req.ActionState != "pending" {
		writeError(w, http.StatusBadRequest, "invalid_state", "สถานะไม่ถูกต้อง")
		return
	}

	tag, err := s.pool.Exec(r.Context(), `
UPDATE assistant_messages m
SET action_state = $1
FROM assistant_conversations c
WHERE m.id = $2 AND m.conversation_id = c.id AND c.user_id = $3`, req.ActionState, msgID, user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถอัปเดตสถานะข้อความได้")
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "not_found", "ไม่พบข้อความนี้")
		return
	}
	writeData(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) markAssistantMessageConfirmed(ctx context.Context, userID, msgID int64, href, summary string) {
	if msgID <= 0 {
		return
	}
	_, _ = s.pool.Exec(ctx, `
UPDATE assistant_messages m
SET action_state = 'confirmed', confirmed_href = $1, confirmed_summary = $2
FROM assistant_conversations c
WHERE m.id = $3 AND m.conversation_id = c.id AND c.user_id = $4`, href, summary, msgID, userID)
}
