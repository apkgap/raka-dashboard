package httpserver

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/raka-gadget/raka-dashboard/backend/internal/notify"
)

// telegramCommands is the fixed set advertised by the status route and /help.
var telegramCommands = []string{"/today", "/calendar", "/pending", "/order <order_no>", "/help"}

type telegramStatusPayload struct {
	Configured bool     `json:"configured"`
	ChatIDSet  bool     `json:"chat_id_set"`
	Commands   []string `json:"commands"`
}

// handleTelegramStatus answers with the bot's configuration state. The token is
// never part of the response.
func (s *Server) handleTelegramStatus(w http.ResponseWriter, r *http.Request) {
	notifier, cfg := s.loadTelegramNotifier(r.Context())
	writeData(w, http.StatusOK, telegramStatusPayload{
		Configured: notifier.Configured(),
		ChatIDSet:  cfg.ChatID != "",
		Commands:   telegramCommands,
	})
}

// handleTelegramTest sends one fixed message so the operator can prove the bot
// works. An unconfigured bot is a client error; a rejected send is a 502 that
// carries the Bot API reason.
func (s *Server) handleTelegramTest(w http.ResponseWriter, r *http.Request) {
	notifier, _ := s.loadTelegramNotifier(r.Context())
	if !notifier.Configured() {
		writeError(w, http.StatusBadRequest, "telegram_not_configured",
			"กรุณาตั้งค่า Bot Token และ Chat ID ที่หน้า ตั้งค่า → Telegram ก่อน")
		return
	}

	if err := notifier.Send(r.Context(), "ทดสอบการเชื่อมต่อ RAKA"); err != nil {
		s.log.Error("telegram test send", "error", err)
		writeError(w, http.StatusBadGateway, "telegram_error", err.Error())
		return
	}

	writeData(w, http.StatusOK, map[string]bool{"sent": true})
}

// telegramUpdate is the subset of a Bot API update this bot understands. Every
// other field is ignored, so the decoder must not reject unknown keys.
type telegramUpdate struct {
	Message *telegramMessage `json:"message"`
}

type telegramMessage struct {
	Chat telegramChat `json:"chat"`
	Text string       `json:"text"`
}

type telegramChat struct {
	ID int64 `json:"id"`
}

// handleTelegramWebhook verifies the webhook secret and the operator chat, then
// answers the read-only commands. It deliberately sits outside /api/v1: Telegram
// cannot send a session cookie or a CSRF token.
func (s *Server) handleTelegramWebhook(w http.ResponseWriter, r *http.Request) {
	secret := strings.TrimSpace(s.cfg.TelegramWebhookSecret)
	provided := r.Header.Get("X-Telegram-Bot-Api-Secret-Token")
	if secret == "" || !secretsEqual(provided, secret) {
		writeError(w, http.StatusUnauthorized, "telegram_unauthorized", "invalid telegram webhook secret")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	var update telegramUpdate
	if err := json.NewDecoder(r.Body).Decode(&update); err != nil {
		writeError(w, http.StatusBadRequest, apiCodeInvalidJSON, "request body must be a Telegram update")
		return
	}

	// Updates without a message (edits, channel posts, ...) have nothing to
	// answer; acknowledge so Telegram does not retry them.
	if update.Message == nil {
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
		return
	}

	notifier, cfg := s.loadTelegramNotifier(r.Context())
	chatID, ok := parseChatID(cfg.ChatID)
	if !ok || update.Message.Chat.ID != chatID {
		writeError(w, http.StatusUnauthorized, "telegram_unauthorized", "message came from an unexpected chat")
		return
	}

	command, argument := parseTelegramCommand(update.Message.Text)
	var reply string
	switch command {
	case "/today":
		reply = s.telegramTodayReply(r.Context())
	case "/calendar":
		reply = s.telegramCalendarReply(r.Context())
	case "/pending":
		reply = s.telegramPendingReply(r.Context())
	case "/order":
		reply = s.telegramOrderReply(r.Context(), argument)
	case "/help":
		reply = telegramHelpText()
	default:
		// Unknown text and unknown commands are acknowledged silently so the
		// Bot API does not keep retrying the update.
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
		return
	}

	if reply != "" {
		if err := notifier.Send(r.Context(), reply); err != nil {
			// The update was authenticated and handled; a failed reply must
			// not turn into a retry loop. Log it and acknowledge.
			s.log.Error("telegram webhook reply", "command", command, "error", err)
		}
	}

	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

// telegramHelpText is static, so /help works even before the bot reaches the DB.
func telegramHelpText() string {
	return "🤖 RAKA bot\n" +
		"/today — ออเดอร์และยอดขายวันนี้\n" +
		"/calendar — ปฏิทิน 7 วัน (วันหยุด เตือนซ้ำ โน้ต ผ่อนชำระ)\n" +
		"/pending — ออเดอร์รอจัดส่งและยอดค้างชำระ\n" +
		"/order <order_no> — ดูสถานะออเดอร์\n" +
		"/help — คำสั่งทั้งหมด"
}

// telegramTodayReply reports today's orders and revenue using the Bangkok day
// and the same closed-order rule as the reports.
func (s *Server) telegramTodayReply(ctx context.Context) string {
	day := time.Now().In(s.sales.loc).Format("2006-01-02")

	var ordersCount int64
	var revenueSatang int64
	err := s.pool.QueryRow(ctx, `SELECT count(*)::bigint, COALESCE(SUM(bargained_total_satang), 0)::bigint
FROM v_order_360
WHERE `+closedStatuses+`
  AND sale_day = $1::date`, day).Scan(&ordersCount, &revenueSatang)
	if err != nil {
		s.log.Error("telegram today query", "error", err)
		return "⚠️ อ่านยอดขายวันนี้ไม่ได้ กรุณาลองใหม่"
	}

	return fmt.Sprintf("📊 วันนี้ (%s)\nออเดอร์: %d · ยอด: %s",
		day, ordersCount, notify.FormatBaht(revenueSatang))
}

// telegramOrderReply looks one order up by its human order number. The argument
// is user input, so it is escaped before it goes back into a message.
func (s *Server) telegramOrderReply(ctx context.Context, argument string) string {
	argument = strings.TrimSpace(argument)
	if argument == "" {
		return "ใช้: /order <order_no>"
	}

	var (
		orderNo      string
		customerName string
		status       string
		paymentState string
		totalSatang  int64
		paidSatang   int64
		trackingNo   *string
	)
	err := s.pool.QueryRow(ctx, `SELECT order_no, customer_name, status, payment_status,
       bargained_total_satang, paid_total_satang, tracking_no
FROM v_order_360
WHERE order_no = $1`, argument).Scan(
		&orderNo, &customerName, &status, &paymentState,
		&totalSatang, &paidSatang, &trackingNo)
	if errors.Is(err, pgx.ErrNoRows) {
		return "ไม่พบออเดอร์ " + notify.EscapeHTML(argument)
	}
	if err != nil {
		s.log.Error("telegram order query", "order_no", argument, "error", err)
		return "⚠️ อ่านออเดอร์ไม่ได้ กรุณาลองใหม่"
	}

	tracking := "—"
	if trackingNo != nil && strings.TrimSpace(*trackingNo) != "" {
		tracking = notify.EscapeHTML(*trackingNo)
	}

	return fmt.Sprintf("📦 %s\nสถานะ: %s · ชำระ: %s\nลูกค้า: %s\nยอด: %s · ชำระแล้ว %s\nติดตาม: %s",
		notify.EscapeHTML(orderNo),
		notify.EscapeHTML(status),
		notify.EscapeHTML(paymentState),
		notify.EscapeHTML(customerName),
		notify.FormatBaht(totalSatang),
		notify.FormatBaht(paidSatang),
		tracking)
}

// parseTelegramCommand splits "/order@RakaBot ORD-1" into ("/order", "ORD-1").
// The bot username suffix Telegram appends in groups is stripped.
func parseTelegramCommand(text string) (command, argument string) {
	fields := strings.Fields(strings.TrimSpace(text))
	if len(fields) == 0 {
		return "", ""
	}

	command = strings.ToLower(fields[0])
	if at := strings.IndexByte(command, '@'); at >= 0 {
		command = command[:at]
	}
	if len(fields) > 1 {
		argument = fields[1]
	}
	return command, argument
}

// parseChatID reads TELEGRAM_CHAT_ID as the numeric id the Bot API reports.
func parseChatID(raw string) (int64, bool) {
	id, err := strconv.ParseInt(strings.TrimSpace(raw), 10, 64)
	if err != nil {
		return 0, false
	}
	return id, true
}

// secretsEqual compares two secrets in constant time. An empty expectation can
// never match, so a missing TELEGRAM_WEBHOOK_SECRET closes the webhook.
func secretsEqual(provided, expected string) bool {
	if expected == "" {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(provided), []byte(expected)) == 1
}

// orderNoticeFromDetail maps the committed order onto the message fields.
func orderNoticeFromDetail(order *orderDetail, phone *string) notify.OrderNotice {
	notice := notify.OrderNotice{
		OrderID:      order.ID,
		OrderNo:      order.OrderNo,
		CustomerName: order.CustomerName,
		TotalSatang:  order.RevenueSatang,
		PaidSatang:   order.PaidSatang,
		Qty:          order.QtyTotal,
	}
	if order.PaymentMethodLabel != nil {
		notice.PaymentLabel = *order.PaymentMethodLabel
	}
	if order.DeliveryChannelLabel != nil {
		notice.DeliveryLabel = *order.DeliveryChannelLabel
	}
	if phone != nil {
		notice.Phone = *phone
	}
	return notice
}

// notifyNewOrder sends the new-order message after the transaction has
// committed. It runs in its own goroutine with its own context, so a slow or
// unreachable Telegram never delays the POS response. A failure is recorded in
// audit_log instead of failing the order.
func (s *Server) notifyNewOrder(order *orderDetail, actor *int64) {
	if order == nil {
		return
	}

	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()

		notifier, cfg := s.loadTelegramNotifier(ctx)
		if !cfg.Enabled || !notifier.Configured() {
			return
		}

		var phone *string
		if err := s.pool.QueryRow(ctx, `SELECT phone FROM customers WHERE id = $1`,
			order.CustomerID).Scan(&phone); err != nil {
			s.log.Warn("telegram order notification: load phone", "order_id", order.ID, "error", err)
		}

		message := notify.FormatOrderNotice(orderNoticeFromDetail(order, phone))
		if err := notifier.Send(ctx, message); err != nil {
			s.log.Warn("telegram order notification failed", "order_id", order.ID, "error", err)
			s.auditTelegramFailure(order, actor, err)
		}
	}()
}

// auditTelegramFailure records the send failure. It gets a fresh context because
// the notification context may already have expired by the time the send fails.
func (s *Server) auditTelegramFailure(order *orderDetail, actor *int64, cause error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	after, err := json.Marshal(map[string]string{
		"order_no": order.OrderNo,
		"error":    cause.Error(),
	})
	if err != nil {
		s.log.Error("encode telegram failure audit", "order_id", order.ID, "error", err)
		return
	}

	if _, err := s.pool.Exec(ctx, `INSERT INTO audit_log (actor_id, action, entity, entity_id, after)
		VALUES ($1, 'notification.telegram_failed', 'order', $2, $3::jsonb)`,
		actor, strconv.FormatInt(order.ID, 10), string(after)); err != nil {
		s.log.Error("audit telegram failure", "order_id", order.ID, "error", err)
	}
}
