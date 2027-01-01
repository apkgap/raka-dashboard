package httpserver

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"
)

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
	if len(lowStock) > 0 {
		sb.WriteString("\nสินค้าสต็อกใกล้หมด:\n")
		sb.WriteString(strings.Join(lowStock, "\n"))
	} else {
		sb.WriteString("\nสินค้าสต็อกใกล้หมด: ไม่มี")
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
		for now := range ticker.C {
			loadCtx, loadCancel := context.WithTimeout(context.Background(), 5*time.Second)
			notifier, cfg := s.loadTelegramNotifier(loadCtx)
			loadCancel()
			if !cfg.Enabled || !notifier.Configured() {
				continue
			}
			local := now.In(s.sales.loc)
			if local.Hour() != cfg.DigestHour || local.Minute() != cfg.DigestMinute {
				continue
			}
			dayKey := local.Format("2006-01-02")
			if lastSentDay == dayKey {
				continue
			}
			lastSentDay = dayKey

			ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
			msg, err := s.buildDailyDigestMessage(ctx, local)
			if err != nil {
				s.log.Error("nightly telegram digest query", "error", err)
				cancel()
				continue
			}
			if err := notifier.Send(ctx, msg); err != nil {
				s.log.Warn("nightly telegram digest send failed", "error", err)
			} else {
				s.log.Info("nightly telegram digest sent", "day", dayKey)
			}
			cancel()
		}
	}()
}
