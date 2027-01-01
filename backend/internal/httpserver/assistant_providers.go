package httpserver

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

const (
	providerGemini       = "gemini"
	providerOpenRouter   = "openrouter"
	providerDeepSeek     = "deepseek"
	providerOpenAICompat = "openai_compat"
	providerCoze         = "coze"
)

var allowedAssistantProviders = map[string]struct{}{
	providerGemini:       {},
	providerOpenRouter:   {},
	providerDeepSeek:     {},
	providerOpenAICompat: {},
	providerCoze:         {},
}

func defaultBaseURLForProvider(provider string) string {
	switch provider {
	case providerOpenRouter:
		return "https://openrouter.ai/api/v1"
	case providerDeepSeek:
		return "https://api.deepseek.com/v1"
	case providerCoze:
		return "https://api.coze.com"
	default:
		return ""
	}
}

func defaultModelForProvider(provider string) string {
	switch provider {
	case providerOpenRouter:
		return "google/gemini-2.5-flash"
	case providerDeepSeek:
		return "deepseek-chat"
	case providerOpenAICompat:
		return "gpt-4o-mini"
	case providerCoze:
		return "coze-bot"
	default:
		return defaultGeminiModel
	}
}

// Converts Gemini-style uppercase JSON schema types ("OBJECT", "STRING", ...)
// to standard OpenAI JSON Schema lowercase types ("object", "string", ...).
func normalizeSchemaTypes(v any) any {
	switch val := v.(type) {
	case map[string]any:
		out := make(map[string]any, len(val))
		for k, child := range val {
			if k == "type" {
				if s, ok := child.(string); ok {
					out[k] = strings.ToLower(s)
					continue
				}
			}
			out[k] = normalizeSchemaTypes(child)
		}
		return out
	case []any:
		out := make([]any, len(val))
		for i, child := range val {
			out[i] = normalizeSchemaTypes(child)
		}
		return out
	default:
		return val
	}
}

func openAIToolDefinitions() []map[string]any {
	decls := assistantToolDeclarations()
	tools := make([]map[string]any, 0, len(decls))
	for _, d := range decls {
		fn := map[string]any{
			"name":        d["name"],
			"description": d["description"],
		}
		if params, ok := d["parameters"]; ok {
			fn["parameters"] = normalizeSchemaTypes(params)
		}
		tools = append(tools, map[string]any{
			"type":     "function",
			"function": fn,
		})
	}
	return tools
}

type openAIToolCall struct {
	ID       string `json:"id"`
	Type     string `json:"type"`
	Function struct {
		Name      string `json:"name"`
		Arguments string `json:"arguments"`
	} `json:"function"`
}

type openAIChatResponse struct {
	Choices []struct {
		Message struct {
			Role      string           `json:"role"`
			Content   any              `json:"content"`
			ToolCalls []openAIToolCall `json:"tool_calls"`
		} `json:"message"`
	} `json:"choices"`
	Error *struct {
		Message string `json:"message"`
	} `json:"error,omitempty"`
}

func callOpenAICompatAPI(ctx context.Context, cfg assistantRuntimeConfig, messages []map[string]any, withTools bool) (*openAIChatResponse, error) {
	base := strings.TrimRight(strings.TrimSpace(cfg.BaseURL), "/")
	if base == "" {
		base = defaultBaseURLForProvider(cfg.Provider)
	}
	if base == "" {
		return nil, errors.New("กรุณาระบุ Base URL สำหรับ Custom OpenAI-Compatible")
	}
	endpoint := base + "/chat/completions"

	bodyMap := map[string]any{
		"model":       cfg.Model,
		"messages":    messages,
		"temperature": 0.2,
	}
	if withTools {
		bodyMap["tools"] = openAIToolDefinitions()
		bodyMap["tool_choice"] = "auto"
	}

	encoded, err := json.Marshal(bodyMap)
	if err != nil {
		return nil, err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(encoded))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+cfg.APIKey)
	if cfg.Provider == providerOpenRouter {
		req.Header.Set("HTTP-Referer", "https://raka-dashboard.vercel.app")
		req.Header.Set("X-Title", "Raka Dashboard")
	}

	client := &http.Client{Timeout: 45 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("ไม่สามารถเชื่อมต่อ %s ได้", cfg.Provider)
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 4*1024*1024))
	if err != nil {
		return nil, err
	}
	var parsed openAIChatResponse
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return nil, fmt.Errorf("%s decode error: %w", cfg.Provider, err)
	}
	if parsed.Error != nil && parsed.Error.Message != "" {
		return nil, fmt.Errorf("%s API: %s", cfg.Provider, parsed.Error.Message)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("%s API error (%d)", cfg.Provider, resp.StatusCode)
	}
	return &parsed, nil
}

func (s *Server) runOpenAICompatAgent(ctx context.Context, cfg assistantRuntimeConfig, systemText string, history []assistantMessage, img *assistantImageInput, marginVisible bool) (assistantChatResponse, error) {
	messages := make([]map[string]any, 0, len(history)+6)
	messages = append(messages, map[string]any{
		"role":    "system",
		"content": systemText,
	})
	for _, m := range history {
		role := "user"
		if m.Role == "assistant" {
			role = "assistant"
		}
		text := strings.TrimSpace(m.Text)
		if text == "" {
			continue
		}
		messages = append(messages, map[string]any{
			"role":    role,
			"content": text,
		})
	}
	if img != nil && img.DataBase64 != "" {
		mime := strings.TrimSpace(img.MimeType)
		if mime == "" {
			mime = "image/jpeg"
		}
		messages = append(messages, map[string]any{
			"role": "user",
			"content": []map[string]any{
				{
					"type": "text",
					"text": "อ่านรูปภาพแชทลูกค้าหรือสลิปโอนเงินนี้ ดึงชื่อลูกค้า รายการสินค้า จำนวน ราคาขาย ค่าส่ง ยอดโอน และวันที่/เวลาโอน แล้วเรียก search_customers และ search_products ก่อนสร้าง Draft Preview (draft_create_order)",
				},
				{
					"type": "image_url",
					"image_url": map[string]any{
						"url": fmt.Sprintf("data:%s;base64,%s", mime, img.DataBase64),
					},
				},
			},
		})
	}

	var (
		usedTools     []string
		pendingAction *assistantPendingAction
		chartData     *assistantChartData
		finalReply    string
	)

	for round := 0; round < maxAgentRounds; round++ {
		resp, err := callOpenAICompatAPI(ctx, cfg, messages, true)
		if err != nil {
			return assistantChatResponse{}, err
		}
		if len(resp.Choices) == 0 {
			finalReply = "ขออภัย ระบบ AI ไม่ได้ส่งคำตอบกลับมา กรุณาลองใหม่อีกครั้ง"
			break
		}
		msg := resp.Choices[0].Message
		if len(msg.ToolCalls) == 0 {
			if text, ok := msg.Content.(string); ok {
				finalReply = strings.TrimSpace(text)
			}
			break
		}

		assistantTurn := map[string]any{
			"role":       "assistant",
			"tool_calls": msg.ToolCalls,
		}
		if msg.Content != nil {
			assistantTurn["content"] = msg.Content
		}
		messages = append(messages, assistantTurn)

		for _, tc := range msg.ToolCalls {
			usedTools = append(usedTools, tc.Function.Name)
			var args map[string]any
			if strings.TrimSpace(tc.Function.Arguments) != "" {
				_ = json.Unmarshal([]byte(tc.Function.Arguments), &args)
			}
			if args == nil {
				args = map[string]any{}
			}
			toolResult, draft, chart := s.executeAssistantTool(ctx, tc.Function.Name, args, marginVisible)
			if draft != nil {
				pendingAction = draft
			}
			if chart != nil {
				chartData = chart
			}
			resultJSON, _ := json.Marshal(toolResult)
			messages = append(messages, map[string]any{
				"role":         "tool",
				"tool_call_id": tc.ID,
				"content":      string(resultJSON),
			})
		}
	}

	if finalReply == "" && pendingAction != nil {
		finalReply = "ผมเตรียมการ์ดสรุปรายการไว้ให้ตรวจสอบด้านล่างแล้วครับ กดยืนยันเพื่อบันทึกลงระบบได้เลย"
	}

	if finalReply == "" && chartData != nil {
		finalReply = "ดึงข้อมูลกราฟ " + chartData.Title + " มาแสดงให้ด้านล่างแล้วครับ"
	}

	return assistantChatResponse{
		Reply:         finalReply,
		Model:         cfg.Model,
		ToolCallsUsed: usedTools,
		PendingAction: pendingAction,
		Chart:         chartData,
	}, nil
}

// --- Coze Cloud /v3/chat adapter ---

func callCozeChat(ctx context.Context, cfg assistantRuntimeConfig, userID int64, messages []assistantMessage) (string, error) {
	if strings.TrimSpace(cfg.BotID) == "" {
		return "", errors.New("กรุณาระบุ Bot ID สำหรับ Coze Cloud")
	}
	base := strings.TrimRight(strings.TrimSpace(cfg.BaseURL), "/")
	if base == "" {
		base = defaultBaseURLForProvider(providerCoze)
	}

	additional := make([]map[string]any, 0, len(messages))
	for _, m := range messages {
		role := "user"
		mType := "question"
		if m.Role == "assistant" {
			role = "assistant"
			mType = "answer"
		}
		text := strings.TrimSpace(m.Text)
		if text == "" {
			continue
		}
		additional = append(additional, map[string]any{
			"role":         role,
			"type":         mType,
			"content":      text,
			"content_type": "text",
		})
	}

	payload, _ := json.Marshal(map[string]any{
		"bot_id":              strings.TrimSpace(cfg.BotID),
		"user_id":             fmt.Sprintf("raka-user-%d", userID),
		"stream":              false,
		"auto_save_history":   true,
		"additional_messages": additional,
	})

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/v3/chat", bytes.NewReader(payload))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+cfg.APIKey)

	client := &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return "", errors.New("ไม่สามารถเชื่อมต่อ Coze Cloud ได้")
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 2*1024*1024))
	if err != nil {
		return "", err
	}
	var startResp struct {
		Code int    `json:"code"`
		Msg  string `json:"msg"`
		Data struct {
			ID             string `json:"id"`
			ConversationID string `json:"conversation_id"`
			Status         string `json:"status"`
		} `json:"data"`
	}
	if err := json.Unmarshal(raw, &startResp); err != nil {
		return "", fmt.Errorf("coze decode error: %w", err)
	}
	if startResp.Code != 0 {
		return "", fmt.Errorf("Coze API: %s", startResp.Msg)
	}

	chatID := startResp.Data.ID
	convID := startResp.Data.ConversationID
	status := startResp.Data.Status

	// Poll up to 15 times (15s) until Coze completes.
	for i := 0; i < 15 && (status == "in_progress" || status == "created" || status == ""); i++ {
		select {
		case <-ctx.Done():
			return "", ctx.Err()
		case <-time.After(1 * time.Second):
		}
		pollURL := fmt.Sprintf("%s/v3/chat/retrieve?conversation_id=%s&chat_id=%s", base, convID, chatID)
		pReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, pollURL, nil)
		pReq.Header.Set("Authorization", "Bearer "+cfg.APIKey)
		pResp, pErr := client.Do(pReq)
		if pErr != nil {
			continue
		}
		pRaw, _ := io.ReadAll(io.LimitReader(pResp.Body, 1*1024*1024))
		pResp.Body.Close()
		var pr struct {
			Data struct {
				Status string `json:"status"`
			} `json:"data"`
		}
		_ = json.Unmarshal(pRaw, &pr)
		status = pr.Data.Status
	}

	if status == "failed" {
		return "", errors.New("Coze Bot ประมวลผลไม่สำเร็จ")
	}

	listURL := fmt.Sprintf("%s/v3/chat/message/list?conversation_id=%s&chat_id=%s", base, convID, chatID)
	lReq, _ := http.NewRequestWithContext(ctx, http.MethodGet, listURL, nil)
	lReq.Header.Set("Authorization", "Bearer "+cfg.APIKey)
	lResp, err := client.Do(lReq)
	if err != nil {
		return "", errors.New("ไม่สามารถดึงคำตอบจาก Coze ได้")
	}
	defer lResp.Body.Close()
	lRaw, _ := io.ReadAll(io.LimitReader(lResp.Body, 2*1024*1024))
	var lr struct {
		Data []struct {
			Role    string `json:"role"`
			Type    string `json:"type"`
			Content string `json:"content"`
		} `json:"data"`
	}
	_ = json.Unmarshal(lRaw, &lr)
	var answers []string
	for _, m := range lr.Data {
		if m.Role == "assistant" && m.Type == "answer" && strings.TrimSpace(m.Content) != "" {
			answers = append(answers, strings.TrimSpace(m.Content))
		}
	}
	if len(answers) == 0 {
		return "Coze Bot ตอบกลับแล้วแต่ไม่มีข้อความคำตอบ", nil
	}
	return strings.Join(answers, "\n"), nil
}
