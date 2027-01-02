package httpserver

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/raka-gadget/raka-dashboard/backend/internal/notify"
)

// buildCalendarSummaryLines collects holidays, recurring reminders (with custom
// notes), personal calendar notes, and installment due dates over [startDay, startDay+days-1].
func (s *Server) buildCalendarSummaryLines(ctx context.Context, startDay time.Time, days int) []string {
	if days < 1 {
		days = 1
	}
	startStr := startDay.Format("2006-01-02")
	endDay := startDay.AddDate(0, 0, days-1)
	endStr := endDay.Format("2006-01-02")

	lines := make([]string, 0, 12)

	// 1) Holidays (thai / business / china).
	hRows, err := s.pool.Query(ctx, `
SELECT category, title, status, to_char(start_date,'YYYY-MM-DD'), to_char(end_date,'YYYY-MM-DD')
FROM calendar_holidays
WHERE end_date >= $1::date AND start_date <= $2::date
  AND status <> 'วันทำงาน'
ORDER BY start_date ASC, id ASC
LIMIT 12`, startStr, endStr)
	if err == nil {
		defer hRows.Close()
		for hRows.Next() {
			var cat, title, status, sd, ed string
			if hRows.Scan(&cat, &title, &status, &sd, &ed) == nil {
				tag := "วันหยุด"
				if cat == "china" {
					tag = "จีน"
				} else if cat == "thai" {
					tag = "ราชการ"
				} else if cat == "business" {
					tag = "เอกชน"
				}
				span := sd
				if ed != sd {
					span = sd + "–" + ed
				}
				lines = append(lines, fmt.Sprintf("- [%s] %s (%s · %s)",
					tag, notify.EscapeHTML(title), span, notify.EscapeHTML(status)))
			}
		}
	}

	// 2) Recurring reminders (all enabled user reminders).
	rRows, err := s.pool.Query(ctx, `
SELECT id, user_id, title, recurrence, interval_days, day_of_month,
       to_char(start_date, 'YYYY-MM-DD'), lead_days, COALESCE(note, ''), enabled
FROM calendar_reminders
WHERE enabled = true
ORDER BY id DESC`)
	if err == nil {
		defer rRows.Close()
		var rems []calendarReminder
		for rRows.Next() {
			var rem calendarReminder
			if rRows.Scan(&rem.ID, &rem.UserID, &rem.Title, &rem.Recurrence, &rem.IntervalDays,
				&rem.DayOfMonth, &rem.StartDate, &rem.LeadDays, &rem.Note, &rem.Enabled) == nil {
				rems = append(rems, rem)
			}
		}
		years := map[int]bool{startDay.Year(): true, endDay.Year(): true}
		for _, rem := range rems {
			for y := range years {
				for _, ev := range expandReminderForYear(rem, y) {
					if ev.Start <= endStr && ev.End >= startStr {
						span := ev.Start
						if ev.End != ev.Start {
							span = ev.Start + "–" + ev.End
						}
						notePart := ""
						if strings.TrimSpace(rem.Note) != "" {
							notePart = " — " + notify.EscapeHTML(strings.TrimSpace(rem.Note))
						}
						lines = append(lines, fmt.Sprintf("- [เตือนซ้ำ] %s (%s)%s",
							notify.EscapeHTML(rem.Title), span, notePart))
					}
				}
			}
		}
	}

	// 3) Installments due within the window.
	iRows, err := s.pool.Query(ctx, `
SELECT o.order_no, COALESCE(c.name, 'ลูกค้า'), to_char(o.installment_due_date,'YYYY-MM-DD'), o.due_total_satang
FROM orders o
LEFT JOIN customers c ON c.id = o.customer_id
WHERE o.is_installment = true
  AND o.installment_due_date IS NOT NULL
  AND o.due_total_satang > 0
  AND o.status NOT IN ('cancelled', 'refunded')
  AND o.installment_due_date BETWEEN $1::date AND $2::date
ORDER BY o.installment_due_date ASC
LIMIT 10`, startStr, endStr)
	if err == nil {
		defer iRows.Close()
		for iRows.Next() {
			var orderNo, custName, due string
			var dueSatang int64
			if iRows.Scan(&orderNo, &custName, &due, &dueSatang) == nil {
				lines = append(lines, fmt.Sprintf("- [ผ่อนชำระ] %s · %s (%s · ค้าง %s)",
					notify.EscapeHTML(orderNo), notify.EscapeHTML(custName), due, notify.FormatBaht(dueSatang)))
			}
		}
	}

	// 4) Personal calendar notes.
	nRows, err := s.pool.Query(ctx, `
SELECT to_char(note_date,'YYYY-MM-DD'), COALESCE(to_char(note_time,'HH24:MI'),''), body
FROM calendar_notes
WHERE note_date BETWEEN $1::date AND $2::date
ORDER BY note_date ASC, note_time ASC NULLS LAST
LIMIT 10`, startStr, endStr)
	if err == nil {
		defer nRows.Close()
		for nRows.Next() {
			var d, clk, body string
			if nRows.Scan(&d, &clk, &body) == nil {
				if clk != "" {
					d = d + " " + clk
				}
				lines = append(lines, fmt.Sprintf("- [โน้ต] %s (%s)", notify.EscapeHTML(body), d))
			}
		}
	}

	return lines
}

// telegramCalendarReply handles /calendar: shows today + next 7 days.
func (s *Server) telegramCalendarReply(ctx context.Context) string {
	today := time.Now().In(s.sales.loc)
	lines := s.buildCalendarSummaryLines(ctx, today, 7)
	if len(lines) == 0 {
		return fmt.Sprintf("📅 ปฏิทิน 7 วันข้างหน้า (%s – %s)\nไม่มีรายการ",
			today.Format("2006-01-02"), today.AddDate(0, 0, 6).Format("2006-01-02"))
	}
	return fmt.Sprintf("📅 ปฏิทิน 7 วันข้างหน้า (%s – %s)\n%s",
		today.Format("2006-01-02"), today.AddDate(0, 0, 6).Format("2006-01-02"), strings.Join(lines, "\n"))
}

// telegramPendingReply handles /pending: shows orders pending shipment and unpaid balances.
func (s *Server) telegramPendingReply(ctx context.Context) string {
	var shipLines, dueLines []string

	sRows, err := s.pool.Query(ctx, `
SELECT o.order_no, COALESCE(c.name, 'ลูกค้า'), o.status
FROM orders o
LEFT JOIN customers c ON c.id = o.customer_id
WHERE o.status IN ('paid', 'packing')
ORDER BY o.sale_date ASC
LIMIT 10`)
	if err == nil {
		defer sRows.Close()
		for sRows.Next() {
			var no, name, st string
			if sRows.Scan(&no, &name, &st) == nil {
				shipLines = append(shipLines, fmt.Sprintf("- %s · %s (%s)",
					notify.EscapeHTML(no), notify.EscapeHTML(name), notify.EscapeHTML(st)))
			}
		}
	}

	dRows, err := s.pool.Query(ctx, `
SELECT o.order_no, COALESCE(c.name, 'ลูกค้า'), o.due_total_satang
FROM orders o
LEFT JOIN customers c ON c.id = o.customer_id
WHERE o.status NOT IN ('cancelled', 'refunded')
  AND o.due_total_satang > 0
ORDER BY o.sale_date DESC
LIMIT 10`)
	if err == nil {
		defer dRows.Close()
		for dRows.Next() {
			var no, name string
			var due int64
			if dRows.Scan(&no, &name, &due) == nil {
				dueLines = append(dueLines, fmt.Sprintf("- %s · %s (ค้าง %s)",
					notify.EscapeHTML(no), notify.EscapeHTML(name), notify.FormatBaht(due)))
			}
		}
	}

	var sb strings.Builder
	sb.WriteString("📦 รายการค้างดำเนินการ\n")
	if len(shipLines) > 0 {
		sb.WriteString("\nรอจัดส่ง:\n")
		sb.WriteString(strings.Join(shipLines, "\n"))
	} else {
		sb.WriteString("\nรอจัดส่ง: ไม่มี")
	}
	if len(dueLines) > 0 {
		sb.WriteString("\n\nค้างชำระ:\n")
		sb.WriteString(strings.Join(dueLines, "\n"))
	} else {
		sb.WriteString("\n\nค้างชำระ: ไม่มี")
	}
	return sb.String()
}

func (s *Server) buildDailyDigestMessage(ctx context.Context, day time.Time) (string, error) {
	dateStr := day.Format("2006-01-02")

	var ordersToday, revSatang, profitSatang int64
	if err := s.pool.QueryRow(ctx, `
SELECT count(*)::bigint,
       COALESCE(SUM(bargained_total_satang), 0)::bigint,
       COALESCE(SUM(profit_satang), 0)::bigint
FROM v_order_360
WHERE `+closedStatuses+`
  AND sale_day = $1::date`, dateStr).Scan(&ordersToday, &revSatang, &profitSatang); err != nil {
		return "", err
	}

	var pendingShip int64
	_ = s.pool.QueryRow(ctx, `
SELECT count(*)::bigint
FROM orders
WHERE status IN ('pending', 'paid', 'packing')`).Scan(&pendingShip)

	rows, err := s.pool.Query(ctx, `
SELECT name, stock_qty
FROM products
WHERE deleted_at IS NULL
  AND status = 'active'
  AND stock_qty <= 2
ORDER BY stock_qty ASC, name ASC
LIMIT 5`)
	lowStock := make([]string, 0, 5)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var name string
			var qty int
			if rows.Scan(&name, &qty) == nil {
				lowStock = append(lowStock, fmt.Sprintf("- %s (เหลือ %d)", name, qty))
			}
		}
	}

	var sb strings.Builder
	sb.WriteString(fmt.Sprintf("สรุปประจำวัน RAKA GADGET (%s)\n", dateStr))
	sb.WriteString(fmt.Sprintf("ออเดอร์วันนี้: %d รายการ\n", ordersToday))
	sb.WriteString(fmt.Sprintf("ยอดขายวันนี้: %.0f บาท\n", float64(revSatang)/100.0))
	sb.WriteString(fmt.Sprintf("กำไรสุทธิวันนี้: %.0f บาท\n", float64(profitSatang)/100.0))
	sb.WriteString(fmt.Sprintf("ออเดอร์รอจัดส่ง: %d รายการ\n", pendingShip))

	calLines := s.buildCalendarSummaryLines(ctx, day, 2)
	if len(calLines) > 0 {
		sb.WriteString("\nปฏิทินวันนี้–พรุ่งนี้:\n")
		sb.WriteString(strings.Join(calLines, "\n"))
	} else {
		sb.WriteString("\nปฏิทินวันนี้–พรุ่งนี้: ไม่มีรายการ")
	}

	if len(lowStock) > 0 {
		sb.WriteString("\n\nสินค้าสต็อกใกล้หมด:\n")
		sb.WriteString(strings.Join(lowStock, "\n"))
	} else {
		sb.WriteString("\n\nสินค้าสต็อกใกล้หมด: ไม่มี")
	}
	return sb.String(), nil
}

// handleTelegramDigest lets owner/admin manually trigger the nightly summary.
func (s *Server) handleTelegramDigest(w http.ResponseWriter, r *http.Request) {
	notifier, _ := s.loadTelegramNotifier(r.Context())
	if !notifier.Configured() {
		writeError(w, http.StatusBadRequest, "telegram_not_configured",
			"กรุณาตั้งค่า Bot Token และ Chat ID ที่หน้า ตั้งค่า → Telegram ก่อน")
		return
	}
	msg, err := s.buildDailyDigestMessage(r.Context(), time.Now().In(s.sales.loc))
	if err != nil {
		s.log.Error("telegram digest query", "error", err)
		writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถสรุปยอดประจำวันได้")
		return
	}
	if err := notifier.Send(r.Context(), msg); err != nil {
		s.log.Error("telegram digest send", "error", err)
		writeError(w, http.StatusBadGateway, "telegram_error", err.Error())
		return
	}
	writeData(w, http.StatusOK, map[string]any{"sent": true, "message": msg})
}

// startTelegramDigestScheduler sends one nightly summary at the configured Asia/Bangkok time.
func (s *Server) startTelegramDigestScheduler() {
	go func() {
		ticker := time.NewTicker(1 * time.Minute)
		defer ticker.Stop()

		var lastSentDay string
		var lastLineSentDay string
		var lastSyncHour string
		for now := range ticker.C {
			loadCtx, loadCancel := context.WithTimeout(context.Background(), 5*time.Second)
			notifier, cfg := s.loadTelegramNotifier(loadCtx)
			lineNotifier, lineCfg := s.loadLineNotifier(loadCtx)
			loadCancel()
			tgActive := cfg.Enabled && notifier.Configured()
			lineActive := lineCfg.Enabled && lineNotifier.Configured()
			if !tgActive && !lineActive {
				continue
			}
			local := now.In(s.sales.loc)

			// Periodically sync auto + recurring calendar notifications so
			// reminders (e.g. credit card) push to Telegram/LINE even when no one
			// opens the web dashboard. DedupeKey keeps this strictly 1x/day.
			hourKey := local.Format("2006-01-02-15")
			if lastSyncHour != hourKey && local.Minute() == 0 {
				lastSyncHour = hourKey
				go func() {
					syncCtx, syncCancel := context.WithTimeout(context.Background(), 20*time.Second)
					defer syncCancel()
					s.syncAutoNotifications(syncCtx)
					uRows, err := s.pool.Query(syncCtx, `SELECT DISTINCT user_id FROM calendar_reminders WHERE enabled = true`)
					if err == nil {
						defer uRows.Close()
						for uRows.Next() {
							var uid int64
							if uRows.Scan(&uid) == nil {
								s.syncReminderNotifications(syncCtx, uid)
							}
						}
					}
				}()
			}

			dayKey := local.Format("2006-01-02")
			sendTg := tgActive && local.Hour() == cfg.DigestHour && local.Minute() == cfg.DigestMinute && lastSentDay != dayKey
			sendLine := lineActive && local.Hour() == lineCfg.DigestHour && local.Minute() == lineCfg.DigestMinute && lastLineSentDay != dayKey
			if !sendTg && !sendLine {
				continue
			}
			if sendTg {
				lastSentDay = dayKey
			}
			if sendLine {
				lastLineSentDay = dayKey
			}

			ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
			msg, err := s.buildDailyDigestMessage(ctx, local)
			if err != nil {
				s.log.Error("nightly digest query", "error", err)
				cancel()
				continue
			}
			if sendTg {
				if err := notifier.Send(ctx, msg); err != nil {
					s.log.Warn("nightly telegram digest send failed", "error", err)
				} else {
					s.log.Info("nightly telegram digest sent", "day", dayKey)
				}
			}
			if sendLine {
				if err := lineNotifier.Send(ctx, msg); err != nil {
					s.log.Warn("nightly line digest send failed", "error", err)
				} else {
					s.log.Info("nightly line digest sent", "day", dayKey)
				}
			}
			cancel()
		}
	}()
}
