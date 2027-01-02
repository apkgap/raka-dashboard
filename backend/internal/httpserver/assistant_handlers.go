package httpserver

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
)

const (
	defaultGeminiModel = "gemini-3.5-flash-lite"
	maxAgentRounds     = 5
)

type assistantMessage struct {
	Role string `json:"role"` // "user" | "assistant"
	Text string `json:"text"`
}

type assistantAudioInput struct {
	MimeType   string `json:"mime_type"`
	DataBase64 string `json:"data_base64"`
}

type assistantImageInput struct {
	MimeType   string `json:"mime_type"`
	DataBase64 string `json:"data_base64"`
}

type assistantChatRequest struct {
	ConversationID int64                `json:"conversation_id,omitempty"`
	Messages       []assistantMessage   `json:"messages"`
	Audio          *assistantAudioInput `json:"audio,omitempty"`
	Image          *assistantImageInput `json:"image,omitempty"`
}

type assistantPendingAction struct {
	Type    string         `json:"type"` // "create_order" | "create_product" | "update_order" | "update_tracking"
	Title   string         `json:"title"`
	Summary string         `json:"summary"`
	Payload map[string]any `json:"payload"`
}

type assistantChatResponse struct {
	ConversationID     int64                   `json:"conversation_id,omitempty"`
	UserMessageID      int64                   `json:"user_message_id,omitempty"`
	AssistantMessageID int64                   `json:"assistant_message_id,omitempty"`
	Reply              string                  `json:"reply"`
	Model              string                  `json:"model"`
	ToolCallsUsed      []string                `json:"tool_calls_used,omitempty"`
	PendingAction      *assistantPendingAction `json:"pending_action,omitempty"`
	Chart              *assistantChartData     `json:"chart,omitempty"`
}

type assistantConfirmRequest struct {
	MessageID int64          `json:"message_id,omitempty"`
	Type      string         `json:"type"`
	Payload   map[string]any `json:"payload"`
}

func geminiConfig() (apiKey, model string) {
	apiKey = strings.TrimSpace(os.Getenv("GEMINI_API_KEY"))
	model = strings.TrimSpace(os.Getenv("GEMINI_MODEL"))
	if model == "" {
		model = defaultGeminiModel
	}
	return apiKey, model
}

func (s *Server) handleAssistantStatus(w http.ResponseWriter, r *http.Request) {
	cfg := s.loadAssistantConfig(r.Context())
	writeData(w, http.StatusOK, map[string]any{
		"configured": cfg.APIKey != "" && cfg.Enabled,
		"enabled":    cfg.Enabled,
		"provider":   cfg.Provider,
		"model":      cfg.Model,
	})
}

func assistantToolDeclarations() []map[string]any {
	base := []map[string]any{
		{
			"name":        "search_customers",
			"description": "Search existing customers by name, chat name, phone, or Facebook URL.",
			"parameters": map[string]any{
				"type": "OBJECT",
				"properties": map[string]any{
					"query": map[string]any{"type": "STRING", "description": "Search keyword"},
				},
				"required": []string{"query"},
			},
		},
		{
			"name":        "search_products",
			"description": "Search existing products by name, model, or SKU. Returns id, name, sku, price_baht, cost_baht (owner only), stock_qty.",
			"parameters": map[string]any{
				"type": "OBJECT",
				"properties": map[string]any{
					"query": map[string]any{"type": "STRING", "description": "Product name or SKU keyword"},
				},
				"required": []string{"query"},
			},
		},
		{
			"name":        "get_report_summary",
			"description": "Get sales summary totals (orders, revenue, cost/profit for owner only) for an optional YYYY-MM-DD date range.",
			"parameters": map[string]any{
				"type": "OBJECT",
				"properties": map[string]any{
					"from": map[string]any{"type": "STRING", "description": "Start date YYYY-MM-DD (optional)"},
					"to":   map[string]any{"type": "STRING", "description": "End date YYYY-MM-DD (optional)"},
				},
			},
		},
		{
			"name":        "draft_create_order",
			"description": "Prepare a Draft Preview for creating a new order (and new customer if customer_id is omitted). NEVER writes to DB directly; the user must confirm.",
			"parameters": map[string]any{
				"type": "OBJECT",
				"properties": map[string]any{
					"customer_id":        map[string]any{"type": "INTEGER", "description": "Existing customer id if found"},
					"customer_name":      map[string]any{"type": "STRING", "description": "Customer display name"},
					"social_url":         map[string]any{"type": "STRING", "description": "Facebook or social URL (optional)"},
					"price_grade":        map[string]any{"type": "STRING", "description": "Price negotiation grade A-F (optional)"},
					"talk_grade":         map[string]any{"type": "STRING", "description": "Talk/behavior grade A-F (optional)"},
					"urgency_grade":      map[string]any{"type": "STRING", "description": "Urgency grade A-F (optional)"},
					"product_id":         map[string]any{"type": "INTEGER", "description": "Existing product id if found"},
					"product_name":       map[string]any{"type": "STRING", "description": "Product name snapshot"},
					"sku":                map[string]any{"type": "STRING", "description": "Product SKU (optional)"},
					"qty":                map[string]any{"type": "INTEGER", "description": "Quantity (default 1)"},
					"unit_price_baht":    map[string]any{"type": "NUMBER", "description": "Actual selling unit price in THB"},
					"unit_cost_baht":     map[string]any{"type": "NUMBER", "description": "Unit cost in THB"},
					"shipping_actual_baht": map[string]any{"type": "NUMBER", "description": "Actual courier fee in THB"},
					"shipping_paid_baht":   map[string]any{"type": "NUMBER", "description": "Shipping fee paid by customer in THB"},
					"paid_baht":          map[string]any{"type": "NUMBER", "description": "Amount already paid by customer in THB"},
					"delivery_channel":   map[string]any{"type": "STRING", "description": "Channel code: parcel, mess, pickup, own_delivery, admin_group, other"},
					"sale_date":          map[string]any{"type": "STRING", "description": "YYYY-MM-DD in Asia/Bangkok"},
					"is_personal":        map[string]any{"type": "BOOLEAN", "description": "True if personal second-hand item not belonging to shop account"},
					"notes":              map[string]any{"type": "STRING", "description": "Extra order notes (courier name, delivery time, etc.)"},
				},
				"required": []string{"customer_name", "product_name", "qty", "unit_price_baht"},
			},
		},
		{
			"name":        "draft_create_product",
			"description": "Prepare a Draft Preview for creating a new product. NEVER writes to DB directly; the user must confirm.",
			"parameters": map[string]any{
				"type": "OBJECT",
				"properties": map[string]any{
					"name":       map[string]any{"type": "STRING", "description": "Product name"},
					"sku":        map[string]any{"type": "STRING", "description": "SKU code (optional)"},
					"brand":      map[string]any{"type": "STRING", "description": "Brand name (optional)"},
					"model":      map[string]any{"type": "STRING", "description": "Model name (optional)"},
					"category":   map[string]any{"type": "STRING", "description": "Category (optional)"},
					"price_baht": map[string]any{"type": "NUMBER", "description": "Selling price in THB"},
					"cost_baht":  map[string]any{"type": "NUMBER", "description": "Cost price in THB"},
				},
				"required": []string{"name", "price_baht"},
			},
		},
		{
			"name":        "draft_update_order",
			"description": "Prepare a Draft Preview for updating an existing order (notes, status, is_personal, cost). NEVER writes to DB directly; the user must confirm.",
			"parameters": map[string]any{
				"type": "OBJECT",
				"properties": map[string]any{
					"order_id":    map[string]any{"type": "INTEGER", "description": "Order ID"},
					"order_no":    map[string]any{"type": "STRING", "description": "Order number"},
					"status":      map[string]any{"type": "STRING", "description": "Optional new status"},
					"is_personal": map[string]any{"type": "BOOLEAN", "description": "Optional personal flag"},
					"notes":       map[string]any{"type": "STRING", "description": "Optional updated notes"},
				},
				"required": []string{"order_id"},
			},
		},
		{
			"name":        "draft_missing_tracking",
			"description": "Find orders missing tracking_no for a date range (defaults to yesterday through today in Asia/Bangkok) and return an interactive Draft Card with tracking input boxes for each order so the user can fill them in and confirm saving.",
			"parameters": map[string]any{
				"type": "OBJECT",
				"properties": map[string]any{
					"from": map[string]any{"type": "STRING", "description": "Start date YYYY-MM-DD (optional, defaults to yesterday)"},
					"to":   map[string]any{"type": "STRING", "description": "End date YYYY-MM-DD (optional, defaults to today)"},
				},
			},
		},
	}
	return append(base, assistantReadToolDeclarations()...)
}

func assistantSystemPrompt(today string, marginVisible bool) string {
	marginRule := "ผู้ใช้คนนี้ไม่ใช่ owner ห้ามเปิดเผยต้นทุนหรือกำไรเด็ดขาด"
	if marginVisible {
		marginRule = "ผู้ใช้คนนี้เป็น owner สามารถแสดงต้นทุนและกำไรสุทธิได้"
	}
	return fmt.Sprintf(`คุณคือผู้ช่วยจัดการร้าน Raka Gadget (คีย์บอร์ด/เมาส์/หูฟังเกมมิ่ง) ตอบเป็นภาษาไทยสั้น ชัดเจน และเป็นกันเอง
วันนี้คือ %s (เขตเวลา Asia/Bangkok)
%s

กฎการทำงาน:
1. ก่อนสรุปสร้างออเดอร์หรือแก้ไขออเดอร์ ให้เรียก tool search_customers และ search_products เพื่อดึงข้อมูลจริงจากฐานข้อมูลก่อนเสมอ
2. หากเป็นคำขอสร้างออเดอร์ / สร้างสินค้า / แก้ไขออเดอร์ ให้เรียก tool draft_create_order / draft_create_product / draft_update_order เพื่อสร้างการ์ด Draft Preview ให้ผู้ใช้กดยืนยัน ห้ามบอกว่า "บันทึกเรียบร้อยแล้ว" เพราะระบบต้องรอผู้ใช้กดยืนยันก่อนเสมอ
3. แปลงภาษาพูดเรื่องค่าส่งอย่างแม่นยำ เช่น "ค่าส่ง 85 ร้านช่วย 35" -> shipping_actual_baht=85, shipping_paid_baht=50
4. ถ้าผู้ใช้บอกว่า "ของมือสองส่วนตัว" หรือ "ไม่เกี่ยวกับบัญชีร้าน" ให้ตั้ง is_personal=true
5. เกณฑ์เกรดลูกค้า (A=ดีสุด ถึง F=แย่สุด):
   - price_grade: A ไม่ต่อเลย, B ต่อนิดเดียว, C ต่อพอดี, D ต่อเก่ง, E ต่อหนักมาก, F ปั่นไม่ซื้อ
   - talk_grade: A โอนไวคุยดี, B ปกติ, C ถามเยอะ/ต่อหนัก, D จุกจิก/เลื่อน, E เท/บิด, F Toxic
   - urgency_grade: A รอได้, B รอพัสดุปกติ, C ถามรอบส่งบ้าง, D ค่อนข้างใจร้อน, E ใจร้อนตามถี่, F รอไม่ได้เลย
6. ถ้าข้อมูลสำคัญบางอย่างไม่ชัดเจน (เช่น วันที่สั่ง หรือจ่ายครบหรือยัง) ให้ระบุในคำตอบให้ผู้ใช้ตรวจสอบบนการ์ด Draft ก่อนกดยืนยัน
7. เมื่อผู้ใช้ขอดูกราฟยอดขาย กำไร ช่องทาง หรือสินค้าขายดี ให้เรียก tool get_sales_chart เพื่อแสดงกราฟจริงในแชทได้ทันที
8. เมื่อผู้ใช้ถามหาออเดอร์ที่ยังไม่ได้กรอกเลขพัสดุ / tracking (เช่น วันนี้กับเมื่อวาน) ให้เรียก tool draft_missing_tracking ทันที เพื่อให้ระบบแสดงการ์ดที่มีช่องกรอกเลข tracking และปุ่มยืนยันบันทึก
9. ข้อมูลที่ห้ามเข้าถึงหรือเปิดเผยโดยเด็ดขาด: users, sessions, password_hash, ชื่อบัญชีผู้ใช้, settings, assistant_settings, API keys, tokens, audit_log (เข้าถึงได้เฉพาะข้อมูลธุรกิจ read-only ผ่าน tools เท่านั้น)`, today, marginRule)
}

func (s *Server) handleAssistantChat(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	marginVisible := user.Role == "owner"

	cfg := s.loadAssistantConfig(r.Context())
	if !cfg.Enabled {
		writeError(w, http.StatusServiceUnavailable, "assistant_disabled",
			"ผู้ช่วย AI ถูกปิดใช้งานอยู่ในหน้าตั้งค่า (Settings → ผู้ช่วย AI)")
		return
	}
	apiKey, model := cfg.APIKey, cfg.Model
	if apiKey == "" {
		writeError(w, http.StatusServiceUnavailable, "assistant_not_configured",
			"ยังไม่ได้ตั้งค่า GEMINI_API_KEY — ตั้งค่าได้ที่หน้า ตั้งค่า → ผู้ช่วย AI")
		return
	}

	var req assistantChatRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "รูปแบบคำขอไม่ถูกต้อง")
		return
	}
	if len(req.Messages) == 0 && (req.Audio == nil || req.Audio.DataBase64 == "") && (req.Image == nil || req.Image.DataBase64 == "") {
		writeError(w, http.StatusBadRequest, "invalid_request", "กรุณาพิมพ์ข้อความ แนบรูป หรืออัดเสียงก่อนส่ง")
		return
	}

	// Build Gemini conversation contents.
	contents := make([]map[string]any, 0, len(req.Messages)+2)
	for _, msg := range req.Messages {
		role := "user"
		if msg.Role == "assistant" {
			role = "model"
		}
		text := strings.TrimSpace(msg.Text)
		if text == "" {
			continue
		}
		contents = append(contents, map[string]any{
			"role":  role,
			"parts": []map[string]any{{"text": text}},
		})
	}
	if req.Image != nil && req.Image.DataBase64 != "" {
		mime := strings.TrimSpace(req.Image.MimeType)
		if mime == "" {
			mime = "image/jpeg"
		}
		promptText := "อ่านรูปภาพแชทลูกค้าหรือสลิปโอนเงินนี้ ดึงชื่อลูกค้า รายการสินค้า จำนวน ราคาขาย ค่าส่ง ยอดโอน และวันที่/เวลาโอน แล้วเรียก search_customers และ search_products ก่อนสร้าง Draft Preview (draft_create_order) ให้ผู้ใช้ตรวจสอบ"
		for i := len(req.Messages) - 1; i >= 0; i-- {
			if req.Messages[i].Role == "user" && strings.TrimSpace(req.Messages[i].Text) != "" {
				promptText = strings.TrimSpace(req.Messages[i].Text) + "\n\n(อ่านรายละเอียดจากรูปที่แนบมา แล้วเรียก search_customers / search_products ก่อนสร้าง Draft Preview)"
				break
			}
		}
		contents = append(contents, map[string]any{
			"role": "user",
			"parts": []map[string]any{
				{
					"inlineData": map[string]any{
						"mimeType": mime,
						"data":     req.Image.DataBase64,
					},
				},
				{"text": promptText},
			},
		})
	}
	if req.Audio != nil && req.Audio.DataBase64 != "" {
		mime := strings.TrimSpace(req.Audio.MimeType)
		if mime == "" {
			mime = "audio/webm"
		}
		audioParts := []map[string]any{
			{
				"inlineData": map[string]any{
					"mimeType": mime,
					"data":     req.Audio.DataBase64,
				},
			},
			{
				"text": "ฟังเสียงภาษาไทย/อังกฤษนี้แล้วช่วยจัดการตามคำสั่ง (ถ้าเป็นออเดอร์ให้ค้นหาลูกค้า/สินค้าจริงแล้วสร้าง Draft Preview)",
			},
		}
		contents = append(contents, map[string]any{
			"role":  "user",
			"parts": audioParts,
		})
	}

	today := time.Now().In(s.sales.loc).Format("2006-01-02")
	systemText := assistantSystemPrompt(today, marginVisible)
	if strings.TrimSpace(cfg.SystemPromptExtra) != "" {
		systemText += "\n\nคำสั่งเพิ่มเติมจากเจ้าของร้าน:\n" + strings.TrimSpace(cfg.SystemPromptExtra)
	}

	// Route non-Gemini providers through unified adapters.
	lastUserText := ""
	for i := len(req.Messages) - 1; i >= 0; i-- {
		if req.Messages[i].Role == "user" && strings.TrimSpace(req.Messages[i].Text) != "" {
			lastUserText = strings.TrimSpace(req.Messages[i].Text)
			break
		}
	}
	if lastUserText == "" && req.Audio != nil && req.Audio.DataBase64 != "" {
		lastUserText = "ข้อความเสียง"
	}
	if lastUserText == "" && req.Image != nil && req.Image.DataBase64 != "" {
		lastUserText = "แนบรูปแชท/สลิปให้ AI อ่าน"
	}

	if cfg.Provider == providerOpenRouter || cfg.Provider == providerDeepSeek || cfg.Provider == providerOpenAICompat {
		if req.Audio != nil && req.Audio.DataBase64 != "" {
			writeError(w, http.StatusBadRequest, "audio_not_supported",
				"การสั่งด้วยไมค์เสียงรองรับเฉพาะ Gemini — กรุณาพิมพ์ข้อความหรือสลับ Provider เป็น Gemini")
			return
		}
		out, err := s.runOpenAICompatAgent(r.Context(), cfg, systemText, req.Messages, req.Image, marginVisible)
		if err != nil {
			s.log.Error("openai compat agent call", "provider", cfg.Provider, "error", err)
			writeError(w, http.StatusBadGateway, "assistant_error", err.Error())
			return
		}
		out.ConversationID, out.UserMessageID, out.AssistantMessageID = s.saveAssistantTurn(r.Context(), user.ID, req.ConversationID, lastUserText, out, cfg.Provider, cfg.Model)
		writeData(w, http.StatusOK, out)
		return
	}
	if cfg.Provider == providerCoze {
		if req.Audio != nil && req.Audio.DataBase64 != "" {
			writeError(w, http.StatusBadRequest, "audio_not_supported",
				"การสั่งด้วยไมค์เสียงรองรับเฉพาะ Gemini — กรุณาพิมพ์ข้อความหรือสลับ Provider เป็น Gemini")
			return
		}
		reply, err := callCozeChat(r.Context(), cfg, user.ID, req.Messages)
		if err != nil {
			s.log.Error("coze chat call", "error", err)
			writeError(w, http.StatusBadGateway, "assistant_error", err.Error())
			return
		}
		out := assistantChatResponse{
			Reply: reply,
			Model: cfg.Model,
		}
		out.ConversationID, out.UserMessageID, out.AssistantMessageID = s.saveAssistantTurn(r.Context(), user.ID, req.ConversationID, lastUserText, out, cfg.Provider, cfg.Model)
		writeData(w, http.StatusOK, out)
		return
	}

	tools := []map[string]any{{"functionDeclarations": assistantToolDeclarations()}}

	var (
		usedTools     []string
		pendingAction *assistantPendingAction
		chartData     *assistantChartData
		finalReply    string
	)

	for round := 0; round < maxAgentRounds; round++ {
		gemResp, err := callGeminiAPI(r.Context(), apiKey, model, systemText, contents, tools)
		if err != nil {
			s.log.Error("gemini api call", "error", err)
			writeError(w, http.StatusBadGateway, "assistant_error", err.Error())
			return
		}

		if len(gemResp.Candidates) == 0 {
			finalReply = "ขออภัย ระบบ AI ไม่ได้ส่งคำตอบกลับมา กรุณาลองใหม่อีกครั้ง"
			break
		}
		parts := gemResp.Candidates[0].Content.Parts
		if len(gemResp.Candidates[0].RawParts) > 0 {
			contents = append(contents, map[string]any{
				"role":  "model",
				"parts": gemResp.Candidates[0].RawParts,
			})
		} else {
			contents = append(contents, map[string]any{
				"role":  "model",
				"parts": parts,
			})
		}

		var fnCalls []geminiFunctionCall
		var texts []string
		for _, p := range parts {
			if p.FunctionCall != nil {
				fnCalls = append(fnCalls, *p.FunctionCall)
			}
			if !p.Thought && strings.TrimSpace(p.Text) != "" {
				texts = append(texts, strings.TrimSpace(p.Text))
			}
		}

		if len(fnCalls) == 0 {
			finalReply = strings.Join(texts, "\n")
			break
		}

		responseParts := make([]map[string]any, 0, len(fnCalls))
		for _, fc := range fnCalls {
			usedTools = append(usedTools, fc.Name)
			toolResult, draft, chart := s.executeAssistantTool(r.Context(), fc.Name, fc.Args, marginVisible)
			if draft != nil {
				pendingAction = draft
			}
			if chart != nil {
				chartData = chart
			}
			responseParts = append(responseParts, map[string]any{
				"functionResponse": map[string]any{
					"name":     fc.Name,
					"response": toolResult,
				},
			})
		}

		contents = append(contents, map[string]any{
			"role":  "user",
			"parts": responseParts,
		})
	}

	if finalReply == "" && pendingAction != nil {
		finalReply = "ผมเตรียมการ์ดสรุปรายการไว้ให้ตรวจสอบด้านล่างแล้วครับ กดยืนยันเพื่อบันทึกลงระบบได้เลย"
	}

	if finalReply == "" && chartData != nil {
		finalReply = "ดึงข้อมูลกราฟ " + chartData.Title + " มาแสดงให้ด้านล่างแล้วครับ"
	}

	out := assistantChatResponse{
		Reply:         finalReply,
		Model:         model,
		ToolCallsUsed: usedTools,
		PendingAction: pendingAction,
		Chart:         chartData,
	}
	out.ConversationID, out.UserMessageID, out.AssistantMessageID = s.saveAssistantTurn(r.Context(), user.ID, req.ConversationID, lastUserText, out, cfg.Provider, model)
	writeData(w, http.StatusOK, out)
}

func (s *Server) executeAssistantTool(ctx context.Context, name string, args map[string]any, marginVisible bool) (map[string]any, *assistantPendingAction, *assistantChartData) {
	if res, chart, handled := s.executeReadTool(ctx, name, args, marginVisible); handled {
		return res, nil, chart
	}
	switch name {
	case "search_customers":
		query := strings.TrimSpace(fmt.Sprint(args["query"]))
		rows, err := s.pool.Query(ctx, `
SELECT c.id, c.name, COALESCE(c.social_url, ''),
       COALESCE(pg.code, ''), COALESCE(tg.code, ''), COALESCE(ug.code, ''),
       COALESCE(c.overall_grade, '')
FROM customers c
LEFT JOIN price_grades pg ON pg.id = c.price_grade_id
LEFT JOIN talk_grades tg ON tg.id = c.talk_grade_id
LEFT JOIN urgency_grades ug ON ug.id = c.urgency_grade_id
WHERE c.deleted_at IS NULL
  AND (c.name ILIKE '%' || $1 || '%' OR COALESCE(c.social_url, '') ILIKE '%' || $1 || '%' OR COALESCE(c.phone, '') ILIKE '%' || $1 || '%')
ORDER BY c.name
LIMIT 8`, query)
		if err != nil {
			return map[string]any{"error": err.Error()}, nil, nil
		}
		defer rows.Close()
		items := make([]map[string]any, 0, 8)
		for rows.Next() {
			var id int64
			var cName, social, pg, tg, ug, og string
			if err := rows.Scan(&id, &cName, &social, &pg, &tg, &ug, &og); err == nil {
				items = append(items, map[string]any{
					"id": id, "name": cName, "social_url": social,
					"price_grade": pg, "talk_grade": tg, "urgency_grade": ug, "overall_grade": og,
				})
			}
		}
		return map[string]any{"customers": items}, nil, nil

	case "search_products":
		query := strings.TrimSpace(fmt.Sprint(args["query"]))
		items, err := s.products.LookupByCode(ctx, query, 8)
		if err != nil {
			return map[string]any{"error": err.Error()}, nil, nil
		}
		out := make([]map[string]any, 0, len(items))
		for _, p := range items {
			entry := map[string]any{
				"id":         p.ID,
				"name":       p.Name,
				"sku":        p.SKU,
				"status":     p.Status,
				"price_baht": float64(p.PriceSatang) / 100.0,
				"stock_qty":  p.StockQty,
			}
			if marginVisible {
				entry["cost_baht"] = float64(p.CostSatang) / 100.0
			}
			out = append(out, entry)
		}
		return map[string]any{"products": out}, nil, nil

	case "get_report_summary":
		fromStr := stringArg(args, "from")
		toStr := stringArg(args, "to")
		var from, to any
		if fromStr != "" {
			from = fromStr
		}
		if toStr != "" {
			to = toStr
		}
		var ordersCount, revSatang, costSatang, profitSatang int64
		err := s.pool.QueryRow(ctx, `
SELECT count(*)::bigint,
       COALESCE(SUM(bargained_total_satang), 0)::bigint,
       COALESCE(SUM(cost_total_satang), 0)::bigint,
       COALESCE(SUM(profit_satang), 0)::bigint
FROM v_order_360
WHERE `+closedStatuses+`
  AND ($1::date IS NULL OR sale_day >= $1::date)
  AND ($2::date IS NULL OR sale_day <= $2::date)`, from, to).Scan(&ordersCount, &revSatang, &costSatang, &profitSatang)
		if err != nil {
			return map[string]any{"error": err.Error()}, nil, nil
		}
		res := map[string]any{
			"from":         fromStr,
			"to":           toStr,
			"orders_count": ordersCount,
			"revenue_baht": float64(revSatang) / 100.0,
		}
		if marginVisible {
			res["cost_baht"] = float64(costSatang) / 100.0
			res["profit_baht"] = float64(profitSatang) / 100.0
		}
		return res, nil, nil

	case "draft_create_order":
		payload := copyMap(args)
		qty := intArg(payload, "qty", 1)
		if qty < 1 {
			qty = 1
		}
		payload["qty"] = qty
		unitPrice := floatArg(payload, "unit_price_baht", 0)
		unitCost := floatArg(payload, "unit_cost_baht", 0)
		shipActual := floatArg(payload, "shipping_actual_baht", 0)
		shipPaid := floatArg(payload, "shipping_paid_baht", 0)
		if !hasKey(payload, "paid_baht") {
			payload["paid_baht"] = unitPrice*float64(qty) + shipPaid
		}
		if stringArg(payload, "sale_date") == "" {
			payload["sale_date"] = time.Now().In(s.sales.loc).Format("2006-01-02")
		}
		if stringArg(payload, "delivery_channel") == "" {
			payload["delivery_channel"] = "parcel"
		}
		if !marginVisible {
			delete(payload, "unit_cost_baht")
		} else {
			payload["estimated_profit_baht"] = (unitPrice*float64(qty) + shipPaid) - (unitCost * float64(qty)) - shipActual
		}
		payload["net_total_baht"] = unitPrice*float64(qty) + shipPaid

		// Sanity checks surfaced directly on the Draft Card before confirm.
		warnings := make([]string, 0, 4)
		if marginVisible {
			if unitCost <= 0 {
				warnings = append(warnings, "ต้นทุนสินค้าเป็น 0 บาท กรุณาตรวจสอบต้นทุนก่อนยืนยัน")
			}
			estProfit := (unitPrice*float64(qty) + shipPaid) - (unitCost * float64(qty)) - shipActual
			if estProfit < 0 {
				warnings = append(warnings, fmt.Sprintf("ออเดอร์นี้ขาดทุนประมาณ %.0f บาท", -estProfit))
			}
		}
		if shipActual > shipPaid && shipActual > 0 {
			warnings = append(warnings, fmt.Sprintf("ค่าส่งจริง (%.0f) สูงกว่าที่เก็บลูกค้า (%.0f) ร้านช่วยออก %.0f บาท", shipActual, shipPaid, shipActual-shipPaid))
		}
		custNameCheck := stringArg(payload, "customer_name")
		saleDateCheck := stringArg(payload, "sale_date")
		if custNameCheck != "" && saleDateCheck != "" {
			var dupCount int
			_ = s.pool.QueryRow(ctx, `
SELECT count(*)::int
FROM orders o
LEFT JOIN customers c ON c.id = o.customer_id
WHERE (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date = $1::date
  AND (COALESCE(c.name, '') ILIKE $2 OR COALESCE(o.chat_name, '') ILIKE $2)`, saleDateCheck, custNameCheck).Scan(&dupCount)
			if dupCount > 0 {
				warnings = append(warnings, fmt.Sprintf("พบออเดอร์ของลูกค้า %s ในวันที่ %s แล้ว %d รายการ (เช็กซ้ำก่อนยืนยัน)", custNameCheck, saleDateCheck, dupCount))
			}
		}
		if len(warnings) > 0 {
			payload["warnings"] = warnings
		}

		draft := &assistantPendingAction{
			Type:    "create_order",
			Title:   "ร่างออเดอร์ใหม่ (รอยืนยัน)",
			Summary: fmt.Sprintf("%s · %s × %d · %.0f บาท", stringArg(payload, "customer_name"), stringArg(payload, "product_name"), qty, unitPrice*float64(qty)+shipPaid),
			Payload: payload,
		}
		return map[string]any{"status": "draft_created", "note": "Draft preview sent to user. Ask user to click ยืนยันบันทึก to save."}, draft, nil

	case "draft_create_product":
		payload := copyMap(args)
		if !marginVisible {
			delete(payload, "cost_baht")
		}
		draft := &assistantPendingAction{
			Type:    "create_product",
			Title:   "ร่างสินค้าใหม่ (รอยืนยัน)",
			Summary: fmt.Sprintf("%s · %.0f บาท", stringArg(payload, "name"), floatArg(payload, "price_baht", 0)),
			Payload: payload,
		}
		return map[string]any{"status": "draft_created", "note": "Draft preview sent to user. Ask user to click ยืนยันบันทึก to save."}, draft, nil

	case "draft_update_order":
		payload := copyMap(args)
		draft := &assistantPendingAction{
			Type:    "update_order",
			Title:   "ร่างแก้ไขออเดอร์ (รอยืนยัน)",
			Summary: fmt.Sprintf("แก้ไขออเดอร์ ID #%d %s", intArg(payload, "order_id", 0), stringArg(payload, "order_no")),
			Payload: payload,
		}
		return map[string]any{"status": "draft_created", "note": "Draft preview sent to user. Ask user to click ยืนยันบันทึก to save."}, draft, nil

	case "draft_missing_tracking":
		now := time.Now().In(s.sales.loc)
		fromStr := stringArg(args, "from")
		toStr := stringArg(args, "to")
		if fromStr == "" {
			fromStr = now.AddDate(0, 0, -1).Format("2006-01-02")
		}
		if toStr == "" {
			toStr = now.Format("2006-01-02")
		}
		rows, err := s.pool.Query(ctx, `
SELECT o.id, o.order_no, COALESCE(c.name, 'ลูกค้า'),
       to_char(o.sale_date AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD'),
       o.status, COALESCE(NULLIF(o.delivery_method, ''), 'parcel')
FROM orders o
LEFT JOIN customers c ON c.id = o.customer_id
WHERE (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date BETWEEN $1::date AND $2::date
  AND o.status NOT IN ('cancelled', 'refunded')
  AND COALESCE(btrim(o.tracking_no), '') = ''
ORDER BY o.sale_date DESC, o.id DESC
LIMIT 30`, fromStr, toStr)
		if err != nil {
			return map[string]any{"error": err.Error()}, nil, nil
		}
		defer rows.Close()
		items := make([]map[string]any, 0, 10)
		for rows.Next() {
			var id int64
			var orderNo, custName, saleDay, status, deliveryMethod string
			if rows.Scan(&id, &orderNo, &custName, &saleDay, &status, &deliveryMethod) == nil {
				items = append(items, map[string]any{
					"order_id":        id,
					"order_no":        orderNo,
					"customer_name":   custName,
					"sale_day":        saleDay,
					"status":          status,
					"delivery_method": deliveryMethod,
					"tracking_no":     "",
				})
			}
		}
		if len(items) == 0 {
			return map[string]any{
				"from":  fromStr,
				"to":    toStr,
				"count": 0,
				"items": items,
				"note":  "ไม่มีออเดอร์ที่ยังไม่ได้กรอกเลขพัสดุในช่วงวันนี้",
			}, nil, nil
		}
		draft := &assistantPendingAction{
			Type:    "update_tracking",
			Title:   fmt.Sprintf("รายการยังไม่กรอกเลข Tracking (%d รายการ)", len(items)),
			Summary: fmt.Sprintf("ช่วงวันที่ %s ถึง %s · กรอกเลขพัสดุแล้วกดยืนยันเพื่อบันทึก", fromStr, toStr),
			Payload: map[string]any{
				"from":  fromStr,
				"to":    toStr,
				"items": items,
			},
		}
		return map[string]any{
			"status": "draft_created",
			"from":   fromStr,
			"to":     toStr,
			"count":  len(items),
			"items":  items,
			"note":   "Interactive tracking input card sent to user. Ask user to type tracking numbers and click ยืนยันบันทึก.",
		}, draft, nil
	}
	return map[string]any{"error": "unknown tool: " + name}, nil, nil
}

func (s *Server) handleAssistantConfirm(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	var req assistantConfirmRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "รูปแบบคำขอไม่ถูกต้อง")
		return
	}

	ctx := r.Context()
	switch req.Type {
	case "create_order":
		p := req.Payload
		customerName := stringArg(p, "customer_name")
		productName := stringArg(p, "product_name")
		if customerName == "" || productName == "" {
			writeError(w, http.StatusBadRequest, "invalid_payload", "ข้อมูลชื่อลูกค้าหรือสินค้าไม่ครบ")
			return
		}
		qty := intArg(p, "qty", 1)
		if qty < 1 {
			qty = 1
		}
		unitPriceSatang := int64(floatArg(p, "unit_price_baht", 0) * 100)
		unitCostSatang := int64(floatArg(p, "unit_cost_baht", 0) * 100)
		if user.Role != "owner" {
			unitCostSatang = 0
		}
		shipActualSatang := int64(floatArg(p, "shipping_actual_baht", 0) * 100)
		shipPaidSatang := int64(floatArg(p, "shipping_paid_baht", 0) * 100)
		linePrice := unitPriceSatang * int64(qty)
		lineCost := unitCostSatang * int64(qty)
		paidSatang := int64(floatArg(p, "paid_baht", float64(linePrice+shipPaidSatang)/100.0) * 100)
		netTotal := linePrice + shipPaidSatang
		paymentStatus := "unpaid"
		orderStatus := "pending"
		if paidSatang >= netTotal && netTotal > 0 {
			paymentStatus = "paid"
			orderStatus = "paid"
		} else if paidSatang > 0 {
			paymentStatus = "partial"
		}

		saleDateStr := stringArg(p, "sale_date")
		if saleDateStr == "" {
			saleDateStr = time.Now().In(s.sales.loc).Format("2006-01-02")
		}
		saleTime, err := time.ParseInLocation("2006-01-02", saleDateStr, s.sales.loc)
		if err != nil {
			saleTime = time.Now().In(s.sales.loc)
		}
		saleTime = saleTime.Add(12 * time.Hour)

		deliveryChannel := stringArg(p, "delivery_channel")
		if deliveryChannel == "" {
			deliveryChannel = "parcel"
		}
		isPersonal := boolArg(p, "is_personal")
		notes := stringArg(p, "notes")
		socialURL := stringArg(p, "social_url")
		priceGrade := strings.ToUpper(stringArg(p, "price_grade"))
		talkGrade := strings.ToUpper(stringArg(p, "talk_grade"))
		urgencyGrade := strings.ToUpper(stringArg(p, "urgency_grade"))

		tx, err := s.pool.Begin(ctx)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถเริ่ม transaction ได้")
			return
		}
		defer func() { _ = tx.Rollback(ctx) }()

		customerID := int64(intArg(p, "customer_id", 0))
		if customerID <= 0 {
			slug := strings.ToLower(strings.ReplaceAll(customerName, " ", "-"))
			if len(slug) > 60 {
				slug = slug[:60]
			}
			slug = fmt.Sprintf("%s-%d", slug, time.Now().Unix()%100000)
			err = tx.QueryRow(ctx, `
INSERT INTO customers (name, slug, social_name, social_url, sales_channel, flag,
                       price_grade_id, talk_grade_id, urgency_grade_id, traits_source, traits_updated_at, created_by_ai)
VALUES ($1, $2, $1, NULLIF($3, ''), 'facebook', '',
        (SELECT id FROM price_grades WHERE code = NULLIF($4, '')),
        (SELECT id FROM talk_grades WHERE code = NULLIF($5, '')),
        (SELECT id FROM urgency_grades WHERE code = NULLIF($6, '')),
        'manual', now(), true)
RETURNING id`, customerName, slug, socialURL, priceGrade, talkGrade, urgencyGrade).Scan(&customerID)
			if err != nil {
				s.log.Error("assistant create customer", "error", err)
				writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถสร้างข้อมูลลูกค้าได้")
				return
			}
		}

		// Generate next sequential order_no for that date.
		dateKey := saleTime.In(s.sales.loc).Format("20060102")
		var seq int
		_ = tx.QueryRow(ctx, `SELECT count(*)::int + 1 FROM orders WHERE order_no LIKE $1`, "ORD-"+dateKey+"-%").Scan(&seq)
		orderNo := fmt.Sprintf("ORD-%s-%04d", dateKey, seq)

		var productID any
		if pid := int64(intArg(p, "product_id", 0)); pid > 0 {
			productID = pid
		}
		var orderID int64
		err = tx.QueryRow(ctx, `
INSERT INTO orders (
  order_no, customer_id, sale_date, status, payment_status,
  delivery_method, delivery_channel_id,
  items_subtotal_satang, bargained_total_satang,
  shipping_paid_satang, shipping_actual_satang,
  cost_total_satang, cost_source, fees_satang, paid_total_satang,
  chat_name, notes, source, created_by, is_personal, created_by_ai,
  price_grade_id, talk_grade_id, urgency_grade_id
) VALUES (
  $1, $2, $3, $4, $5,
  $6, (SELECT id FROM delivery_channels WHERE code = $6),
  $7, $7,
  $8, $9,
  $10, 'manual', 0, $11,
  $12, NULLIF($13, ''), 'manual', $14, $15, true,
  (SELECT id FROM price_grades WHERE code = NULLIF($16, '')),
  (SELECT id FROM talk_grades WHERE code = NULLIF($17, '')),
  (SELECT id FROM urgency_grades WHERE code = NULLIF($18, ''))
) RETURNING id`,
			orderNo, customerID, saleTime, orderStatus, paymentStatus,
			deliveryChannel,
			linePrice,
			shipPaidSatang, shipActualSatang,
			lineCost, paidSatang,
			customerName, notes, user.ID, isPersonal,
			priceGrade, talkGrade, urgencyGrade,
		).Scan(&orderID)
		if err != nil {
			s.log.Error("assistant create order", "error", err)
			writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถบันทึกออเดอร์ได้")
			return
		}

		sku := stringArg(p, "sku")
		_, err = tx.Exec(ctx, `
INSERT INTO order_items (
  order_id, product_id, name_snapshot, sku_snapshot,
  qty, unit_price_satang, unit_cost_satang,
  line_price_satang, line_cost_satang, cost_source
) VALUES ($1, $2, $3, NULLIF($4, ''), $5, $6, $7, $8, $9, 'manual')`,
			orderID, productID, productName, sku, qty, unitPriceSatang, unitCostSatang, linePrice, lineCost)
		if err != nil {
			s.log.Error("assistant create order item", "error", err)
			writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถบันทึกรายการสินค้าได้")
			return
		}

		if paidSatang > 0 {
			_, err = tx.Exec(ctx, `
INSERT INTO payments (order_id, direction, amount_satang, method, paid_at, note, received_by)
VALUES ($1, 'in', $2, 'transfer', $3, 'บันทึกผ่านผู้ช่วย AI', $4)`,
				orderID, paidSatang, saleTime, user.ID)
			if err != nil {
				s.log.Error("assistant create payment", "error", err)
				writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถบันทึกการรับชำระได้")
				return
			}
		}

		if err := tx.Commit(ctx); err != nil {
			writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถยืนยันการบันทึกได้")
			return
		}

		summary := fmt.Sprintf("บันทึกออเดอร์ %s เรียบร้อยแล้ว", orderNo)
		href := "/orders/" + orderNo
		s.markAssistantMessageConfirmed(ctx, user.ID, req.MessageID, href, summary)
		writeData(w, http.StatusCreated, map[string]any{
			"ok":      true,
			"summary": summary,
			"ref_id":  orderNo,
			"href":    href,
		})

	case "create_product":
		p := req.Payload
		name := stringArg(p, "name")
		if name == "" {
			writeError(w, http.StatusBadRequest, "invalid_payload", "กรุณาระบุชื่อสินค้า")
			return
		}
		priceSatang := int64(floatArg(p, "price_baht", 0) * 100)
		costSatang := int64(floatArg(p, "cost_baht", 0) * 100)
		if user.Role != "owner" {
			costSatang = 0
		}
		sku := stringArg(p, "sku")
		brand := stringArg(p, "brand")
		model := stringArg(p, "model")
		category := stringArg(p, "category")
		fields := productFields{
			Name:        optionalText{present: true, value: name},
			PriceSatang: optionalInt{present: true, value: priceSatang},
			CostSatang:  optionalInt{present: true, value: costSatang},
		}
		if sku != "" {
			fields.SKU = optionalText{present: true, value: sku}
		}
		if brand != "" {
			fields.Brand = optionalText{present: true, value: brand}
		}
		if model != "" {
			fields.Model = optionalText{present: true, value: model}
		}
		if category != "" {
			fields.Category = optionalText{present: true, value: category}
		}
		record, err := s.products.CreateProduct(ctx, fields, actorID(ctx))
		if err != nil {
			s.productFailure(w, "assistant create product", err)
			return
		}
		summary := fmt.Sprintf("เพิ่มสินค้า %s เรียบร้อยแล้ว", record.Name)
		href := fmt.Sprintf("/products/%d", record.ID)
		s.markAssistantMessageConfirmed(ctx, user.ID, req.MessageID, href, summary)
		writeData(w, http.StatusCreated, map[string]any{
			"ok":      true,
			"summary": summary,
			"ref_id":  fmt.Sprintf("%d", record.ID),
			"href":    href,
		})

	case "update_order":
		p := req.Payload
		orderID := int64(intArg(p, "order_id", 0))
		if orderID <= 0 {
			writeError(w, http.StatusBadRequest, "invalid_payload", "ไม่พบ order_id")
			return
		}
		if hasKey(p, "is_personal") {
			val := boolArg(p, "is_personal")
			_, _ = s.pool.Exec(ctx, `UPDATE orders SET is_personal = $1, updated_at = now() WHERE id = $2`, val, orderID)
		}
		if sNotes := stringArg(p, "notes"); sNotes != "" {
			_, _ = s.pool.Exec(ctx, `UPDATE orders SET notes = $1, updated_at = now() WHERE id = $2`, sNotes, orderID)
		}
		if sStatus := stringArg(p, "status"); sStatus != "" {
			_, _ = s.pool.Exec(ctx, `UPDATE orders SET status = $1, updated_at = now() WHERE id = $2`, sStatus, orderID)
		}
		orderNo := stringArg(p, "order_no")
		href := "/orders"
		if orderNo != "" {
			href = "/orders/" + orderNo
		}
		summary := fmt.Sprintf("อัปเดตออเดอร์ #%d เรียบร้อยแล้ว", orderID)
		s.markAssistantMessageConfirmed(ctx, user.ID, req.MessageID, href, summary)
		writeData(w, http.StatusOK, map[string]any{
			"ok":      true,
			"summary": summary,
			"ref_id":  fmt.Sprintf("%d", orderID),
			"href":    href,
		})

	case "update_tracking":
		rawUpdates, _ := req.Payload["updates"].([]any)
		if len(rawUpdates) == 0 {
			writeError(w, http.StatusBadRequest, "invalid_payload", "กรุณากรอกเลข Tracking อย่างน้อย 1 รายการ")
			return
		}
		updatedNos := make([]string, 0, len(rawUpdates))
		for _, entry := range rawUpdates {
			m, ok := entry.(map[string]any)
			if !ok {
				continue
			}
			orderID := int64(intArg(m, "order_id", 0))
			orderNo := stringArg(m, "order_no")
			trackingNo := strings.TrimSpace(stringArg(m, "tracking_no"))
			if orderID <= 0 || trackingNo == "" {
				continue
			}
			tag, err := s.pool.Exec(ctx, `
UPDATE orders
SET tracking_no = $1, updated_at = now()
WHERE id = $2`, trackingNo, orderID)
			if err != nil {
				s.log.Error("assistant update tracking", "order_id", orderID, "error", err)
				writeError(w, http.StatusInternalServerError, "db_error", "บันทึกเลข Tracking ไม่สำเร็จ")
				return
			}
			if tag.RowsAffected() > 0 {
				if orderNo != "" {
					updatedNos = append(updatedNos, orderNo)
				} else {
					updatedNos = append(updatedNos, fmt.Sprintf("#%d", orderID))
				}
			}
		}
		if len(updatedNos) == 0 {
			writeError(w, http.StatusBadRequest, "invalid_payload", "ไม่พบรายการที่มีเลข Tracking สำหรับบันทึก")
			return
		}
		href := "/orders"
		if len(updatedNos) == 1 && strings.HasPrefix(updatedNos[0], "ORD-") {
			href = "/orders/" + updatedNos[0]
		}
		summary := fmt.Sprintf("บันทึกเลข Tracking แล้ว %d รายการ (%s)", len(updatedNos), strings.Join(updatedNos, ", "))
		s.markAssistantMessageConfirmed(ctx, user.ID, req.MessageID, href, summary)
		writeData(w, http.StatusOK, map[string]any{
			"ok":      true,
			"summary": summary,
			"ref_id":  strings.Join(updatedNos, ","),
			"href":    href,
		})

	default:
		writeError(w, http.StatusBadRequest, "invalid_action", "ไม่รองรับ action: "+req.Type)
	}
}

// --- Gemini REST client (zero external dependencies) ---

type geminiFunctionCall struct {
	Name string         `json:"name"`
	Args map[string]any `json:"args"`
}

type geminiPart struct {
	Text             string              `json:"text,omitempty"`
	Thought          bool                `json:"thought,omitempty"`
	ThoughtSignature string              `json:"thoughtSignature,omitempty"`
	FunctionCall     *geminiFunctionCall `json:"functionCall,omitempty"`
}

type geminiResponse struct {
	Candidates []struct {
		Content struct {
			Parts []geminiPart `json:"parts"`
		} `json:"content"`
		RawParts []json.RawMessage `json:"-"`
	} `json:"candidates"`
	Error *struct {
		Message string `json:"message"`
	} `json:"error,omitempty"`
}

func callGeminiAPI(ctx context.Context, apiKey, model, systemPrompt string, contents []map[string]any, tools []map[string]any) (*geminiResponse, error) {
	url := fmt.Sprintf("https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s", model, apiKey)
	bodyMap := map[string]any{
		"systemInstruction": map[string]any{
			"parts": []map[string]any{{"text": systemPrompt}},
		},
		"contents": contents,
		"tools":    tools,
		"generationConfig": map[string]any{
			"temperature": 0.2,
		},
	}
	encoded, err := json.Marshal(bodyMap)
	if err != nil {
		return nil, err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(encoded))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 45 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, errors.New("ไม่สามารถเชื่อมต่อ Gemini API ได้")
	}
	defer resp.Body.Close()

	raw, err := io.ReadAll(io.LimitReader(resp.Body, 4*1024*1024))
	if err != nil {
		return nil, err
	}
	var parsed geminiResponse
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return nil, fmt.Errorf("gemini decode error: %w", err)
	}
	var rawEnvelope struct {
		Candidates []struct {
			Content struct {
				Parts []json.RawMessage `json:"parts"`
			} `json:"content"`
		} `json:"candidates"`
	}
	if json.Unmarshal(raw, &rawEnvelope) == nil {
		for i := range parsed.Candidates {
			if i < len(rawEnvelope.Candidates) {
				parsed.Candidates[i].RawParts = rawEnvelope.Candidates[i].Content.Parts
			}
		}
	}
	if parsed.Error != nil && parsed.Error.Message != "" {
		return nil, fmt.Errorf("Gemini API: %s", parsed.Error.Message)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("Gemini API error (%d)", resp.StatusCode)
	}
	return &parsed, nil
}

func stringArg(m map[string]any, key string) string {
	v, ok := m[key]
	if !ok || v == nil {
		return ""
	}
	return strings.TrimSpace(fmt.Sprint(v))
}

func floatArg(m map[string]any, key string, fallback float64) float64 {
	v, ok := m[key]
	if !ok || v == nil {
		return fallback
	}
	switch n := v.(type) {
	case float64:
		return n
	case int:
		return float64(n)
	case int64:
		return float64(n)
	case json.Number:
		f, _ := n.Float64()
		return f
	default:
		return fallback
	}
}

func intArg(m map[string]any, key string, fallback int) int {
	return int(floatArg(m, key, float64(fallback)))
}

func boolArg(m map[string]any, key string) bool {
	v, ok := m[key]
	if !ok || v == nil {
		return false
	}
	b, _ := v.(bool)
	return b
}

func hasKey(m map[string]any, key string) bool {
	_, ok := m[key]
	return ok
}

func copyMap(src map[string]any) map[string]any {
	dst := make(map[string]any, len(src))
	for k, v := range src {
		dst[k] = v
	}
	return dst
}
