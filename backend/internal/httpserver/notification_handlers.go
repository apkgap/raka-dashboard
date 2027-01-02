package httpserver

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
	"github.com/raka-gadget/raka-dashboard/backend/internal/notify"
)

/*
Notification Center integration contract (for Calendar & other modules):

Any backend feature (including the upcoming Calendar system) can emit an
in-app notification by calling:

	s.createNotification(ctx, notificationInput{
		UserID:    nil, // nil = broadcast to all owner/admin users; or &userID for one user
		Type:      "calendar", // "calendar" | "order" | "payment" | "system"
		Severity:  "info",     // "info" | "warn" | "danger"
		Title:     "วันหยุดร้าน / นัดส่งของวันนี้",
		Body:      "รายละเอียดสั้นๆ",
		Href:      "/calendar",
		DedupeKey: "calendar:holiday:2027-01-05", // optional unique key for idempotency
	})

Duplicates with the same DedupeKey are safely ignored (ON CONFLICT DO NOTHING).
NOTE: Stock alerts are intentionally excluded per shop owner preference.
*/

type notificationInput struct {
	UserID    *int64
	Type      string // "calendar" | "order" | "payment" | "system"
	Severity  string // "info" | "warn" | "danger"
	Title     string
	Body      string
	Href      string
	DedupeKey string
}

type notificationItem struct {
	ID        int64      `json:"id"`
	UserID    *int64     `json:"user_id,omitempty"`
	Type      string     `json:"type"`
	Severity  string     `json:"severity"`
	Title     string     `json:"title"`
	Body      string     `json:"body"`
	Href      string     `json:"href"`
	ReadAt    *time.Time `json:"read_at,omitempty"`
	CreatedAt time.Time  `json:"created_at"`
}

var allowedNotificationTypes = map[string]struct{}{
	"calendar": {},
	"order":    {},
	"payment":  {},
	"system":   {},
}

var allowedNotificationSeverities = map[string]struct{}{
	"info":   {},
	"warn":   {},
	"danger": {},
}

func (s *Server) createNotification(ctx context.Context, in notificationInput) error {
	title := strings.TrimSpace(in.Title)
	if title == "" {
		return nil
	}
	nType := strings.ToLower(strings.TrimSpace(in.Type))
	if _, ok := allowedNotificationTypes[nType]; !ok {
		nType = "system"
	}
	sev := strings.ToLower(strings.TrimSpace(in.Severity))
	if _, ok := allowedNotificationSeverities[sev]; !ok {
		sev = "info"
	}
	var dedupe any
	if d := strings.TrimSpace(in.DedupeKey); d != "" {
		dedupe = d
	}

	tag, err := s.pool.Exec(ctx, `
INSERT INTO notifications (user_id, type, severity, title, body, href, dedupe_key)
VALUES ($1, $2, $3, $4, $5, $6, $7)
ON CONFLICT (dedupe_key) DO NOTHING`,
		in.UserID, nType, sev, title, strings.TrimSpace(in.Body), strings.TrimSpace(in.Href), dedupe)
	if err == nil && tag.RowsAffected() > 0 {
		s.forwardNotificationToTelegram(nType, sev, title, strings.TrimSpace(in.Body))
		s.forwardNotificationToLine(nType, sev, title, strings.TrimSpace(in.Body))
	}
	return err
}

func (s *Server) forwardNotificationToTelegram(nType, sev, title, body string) {
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()

		notifier, cfg := s.loadTelegramNotifier(ctx)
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

		msg := fmt.Sprintf("%s %s", prefix, notify.EscapeHTML(title))
		if body != "" {
			msg += "\n" + notify.EscapeHTML(body)
		}
		if err := notifier.Send(ctx, msg); err != nil {
			s.log.Warn("telegram notification forward failed", "type", nType, "error", err)
		}
	}()
}

// syncAutoNotifications generates idempotent alerts for:
// 1. Orders paid but not shipped for > 24 hours
// 2. Unpaid/partial orders with balance due (due_total_satang > 0)
// 3. Installment due dates within 3 days or overdue
// Stock alerts are intentionally omitted.
func (s *Server) syncAutoNotifications(ctx context.Context) {
	now := time.Now().In(s.sales.loc)
	todayKey := now.Format("2006-01-02")

	// 1) Paid orders pending shipment > 24h.
	rows, err := s.pool.Query(ctx, `
SELECT o.order_no, COALESCE(c.name, ''), to_char(o.sale_date AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD')
FROM orders o
LEFT JOIN customers c ON c.id = o.customer_id
WHERE o.status IN ('paid', 'packing')
  AND o.sale_date < now() - interval '24 hours'
ORDER BY o.sale_date ASC
LIMIT 15`)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var orderNo, custName, saleDay string
			if rows.Scan(&orderNo, &custName, &saleDay) == nil {
				_ = s.createNotification(ctx, notificationInput{
					Type:      "order",
					Severity:  "warn",
					Title:     fmt.Sprintf("ออเดอร์ %s รอจัดส่งเกิน 24 ชม.", orderNo),
					Body:      fmt.Sprintf("ลูกค้า %s · วันที่ขาย %s", custName, saleDay),
					Href:      "/orders/" + orderNo,
					DedupeKey: fmt.Sprintf("order:pending_ship:%s:%s", orderNo, todayKey),
				})
			}
		}
	}

	// 2) Orders with remaining unpaid balance.
	pRows, err := s.pool.Query(ctx, `
SELECT o.order_no, COALESCE(c.name, ''), o.due_total_satang
FROM orders o
LEFT JOIN customers c ON c.id = o.customer_id
WHERE o.status NOT IN ('cancelled', 'refunded')
  AND o.due_total_satang > 0
ORDER BY o.sale_date DESC
LIMIT 15`)
	if err == nil {
		defer pRows.Close()
		for pRows.Next() {
			var orderNo, custName string
			var dueSatang int64
			if pRows.Scan(&orderNo, &custName, &dueSatang) == nil {
				_ = s.createNotification(ctx, notificationInput{
					Type:      "payment",
					Severity:  "warn",
					Title:     fmt.Sprintf("ออเดอร์ %s มียอดค้างชำระ %.0f บาท", orderNo, float64(dueSatang)/100.0),
					Body:      fmt.Sprintf("ลูกค้า %s", custName),
					Href:      "/orders/" + orderNo,
					DedupeKey: fmt.Sprintf("payment:due:%s:%s", orderNo, todayKey),
				})
			}
		}
	}

	// 3) Installment due within 3 days or overdue.
	iRows, err := s.pool.Query(ctx, `
SELECT o.order_no, COALESCE(c.name, ''), to_char(o.installment_due_date, 'YYYY-MM-DD'),
       (o.installment_due_date - $1::date)::int
FROM orders o
LEFT JOIN customers c ON c.id = o.customer_id
WHERE o.is_installment = true
  AND o.installment_due_date IS NOT NULL
  AND o.due_total_satang > 0
  AND o.status NOT IN ('cancelled', 'refunded')
  AND o.installment_due_date <= $1::date + interval '3 days'
ORDER BY o.installment_due_date ASC
LIMIT 15`, todayKey)
	if err == nil {
		defer iRows.Close()
		for iRows.Next() {
			var orderNo, custName, dueDate string
			var daysLeft int
			if iRows.Scan(&orderNo, &custName, &dueDate, &daysLeft) == nil {
				sev := "info"
				title := fmt.Sprintf("ผ่อนชำระ %s ครบกำหนดใน %d วัน", orderNo, daysLeft)
				if daysLeft < 0 {
					sev = "danger"
					title = fmt.Sprintf("ผ่อนชำระ %s เลยกำหนด %d วัน", orderNo, -daysLeft)
				} else if daysLeft == 0 {
					sev = "warn"
					title = fmt.Sprintf("ผ่อนชำระ %s ครบกำหนดวันนี้", orderNo)
				}
				_ = s.createNotification(ctx, notificationInput{
					Type:      "payment",
					Severity:  sev,
					Title:     title,
					Body:      fmt.Sprintf("ลูกค้า %s · กำหนดชำระ %s", custName, dueDate),
					Href:      "/orders/" + orderNo,
					DedupeKey: fmt.Sprintf("payment:installment:%s:%s", orderNo, todayKey),
				})
			}
		}
	}
	// 4) Calendar holidays (today and tomorrow) when calendar_holidays table exists.
	hRows, err := s.pool.Query(ctx, `
SELECT id, category, title, status, COALESCE(detail, ''),
       to_char(start_date, 'YYYY-MM-DD'), to_char(end_date, 'YYYY-MM-DD'),
       (start_date <= $1::date AND end_date >= $1::date) AS is_today
FROM calendar_holidays
WHERE end_date >= $1::date
  AND start_date <= ($1::date + interval '1 day')
  AND status <> 'วันทำงาน'
ORDER BY start_date ASC, id ASC
LIMIT 15`, todayKey)
	if err == nil {
		defer hRows.Close()
		for hRows.Next() {
			var hid int64
			var cat, title, status, detail, sDate, eDate string
			var isToday bool
			if hRows.Scan(&hid, &cat, &title, &status, &detail, &sDate, &eDate, &isToday) == nil {
				prefix := "พรุ่งนี้"
				if isToday {
					prefix = "วันนี้"
				}
				catLabel := "วันหยุด"
				if cat == "china" {
					catLabel = "วันหยุดจีน"
				} else if cat == "thai" {
					catLabel = "วันหยุดราชการไทย"
				} else if cat == "business" {
					catLabel = "วันหยุดเอกชน"
				}
				body := fmt.Sprintf("%s – %s · %s", sDate, eDate, status)
				if strings.TrimSpace(detail) != "" {
					body += "\n" + strings.TrimSpace(detail)
				}
				_ = s.createNotification(ctx, notificationInput{
					Type:      "calendar",
					Severity:  "info",
					Title:     fmt.Sprintf("%s: %s (%s)", prefix, title, catLabel),
					Body:      body,
					Href:      "/calendar",
					DedupeKey: fmt.Sprintf("calendar:holiday:%d:%s", hid, todayKey),
				})
			}
		}
	}

	// 5) Personal calendar notes (today and tomorrow).
	nRows, err := s.pool.Query(ctx, `
SELECT id, user_id, body, to_char(note_date, 'YYYY-MM-DD'), COALESCE(to_char(note_time, 'HH24:MI'), ''),
       (note_date = $1::date) AS is_today
FROM calendar_notes
WHERE note_date BETWEEN $1::date AND ($1::date + interval '1 day')
ORDER BY note_date ASC, note_time ASC NULLS LAST, id ASC
LIMIT 15`, todayKey)
	if err == nil {
		defer nRows.Close()
		for nRows.Next() {
			var nid, uid int64
			var noteBody, nDate, nTime string
			var isToday bool
			if nRows.Scan(&nid, &uid, &noteBody, &nDate, &nTime, &isToday) == nil {
				prefix := "พรุ่งนี้"
				if isToday {
					prefix = "วันนี้"
				}
				timePart := nDate
				if nTime != "" {
					timePart = nDate + " " + nTime
				}
				userID := uid
				_ = s.createNotification(ctx, notificationInput{
					UserID:    &userID,
					Type:      "calendar",
					Severity:  "info",
					Title:     fmt.Sprintf("โน้ต%s: %s", prefix, strings.TrimSpace(noteBody)),
					Body:      timePart,
					Href:      "/calendar",
					DedupeKey: fmt.Sprintf("calendar:note:%d:%s", nid, todayKey),
				})
			}
		}
	}
}

func (s *Server) handleListNotifications(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}

	// Refresh auto-generated alerts idempotently on load.
	s.syncAutoNotifications(r.Context())
	s.syncReminderNotifications(r.Context(), user.ID)

	var unreadCount int64
	_ = s.pool.QueryRow(r.Context(), `
SELECT count(*)::bigint
FROM notifications
WHERE read_at IS NULL
  AND (user_id IS NULL OR user_id = $1)`, user.ID).Scan(&unreadCount)

	rows, err := s.pool.Query(r.Context(), `
SELECT id, user_id, type, severity, title, body, href, read_at, created_at
FROM notifications
WHERE user_id IS NULL OR user_id = $1
ORDER BY (read_at IS NULL) DESC, created_at DESC, id DESC
LIMIT 40`, user.ID)
	if err != nil {
		s.log.Error("list notifications", "error", err)
		writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถโหลดรายการแจ้งเตือนได้")
		return
	}
	defer rows.Close()

	items := make([]notificationItem, 0, 16)
	for rows.Next() {
		var it notificationItem
		if err := rows.Scan(&it.ID, &it.UserID, &it.Type, &it.Severity, &it.Title, &it.Body, &it.Href, &it.ReadAt, &it.CreatedAt); err == nil {
			items = append(items, it)
		}
	}
	writeData(w, http.StatusOK, map[string]any{
		"items":        items,
		"unread_count": unreadCount,
	})
}

func (s *Server) handleMarkNotificationRead(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil || id <= 0 {
		writeError(w, http.StatusBadRequest, "invalid_id", "รหัสแจ้งเตือนไม่ถูกต้อง")
		return
	}
	_, err = s.pool.Exec(r.Context(), `
UPDATE notifications
SET read_at = COALESCE(read_at, now())
WHERE id = $1 AND (user_id IS NULL OR user_id = $2)`, id, user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถอัปเดตสถานะได้")
		return
	}
	writeData(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleMarkAllNotificationsRead(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "authentication required")
		return
	}
	_, err := s.pool.Exec(r.Context(), `
UPDATE notifications
SET read_at = now()
WHERE read_at IS NULL AND (user_id IS NULL OR user_id = $1)`, user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถอัปเดตสถานะได้")
		return
	}
	writeData(w, http.StatusOK, map[string]any{"ok": true})
}
