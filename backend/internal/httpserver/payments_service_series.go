package httpserver

import (
	"context"
	"fmt"
	"net/http"

	"github.com/jackc/pgx/v5"
)

// Payment series: the money that actually moved, month by month. It reads the
// payments ledger and nothing else, so a payment on an order that was later
// cancelled still shows up here - this is a cash-flow chart, not a sales chart.
// The sales side of the same window is /reports/summary and /reports/monthly,
// which do exclude cancelled and refunded orders.

// paymentSeriesPoint is one month of the ledger: money in, money out, and how
// many payment rows produced them.
type paymentSeriesPoint struct {
	Month     string `json:"month"`
	InSatang  int64  `json:"in_satang"`
	OutSatang int64  `json:"out_satang"`
	Count     int64  `json:"count"`
}

// PaymentSeries groups the ledger by the Bangkok calendar month of paid_at,
// ascending. A month with no payment is absent rather than a zero row: the
// chart draws the months it has, and the caller can fill the gap from its own
// axis. count(*) is the number of payment rows, so a month with two payments
// on one order counts two.
func (s *salesService) PaymentSeries(ctx context.Context, window dateRange) ([]paymentSeriesPoint, error) {
	from, to := window.bounds()

	items, err := collectRows(ctx, s.pool, `SELECT
       to_char(p.paid_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM'),
       COALESCE(SUM(CASE WHEN p.direction = 'in' THEN p.amount_satang ELSE 0 END), 0)::bigint,
       COALESCE(SUM(CASE WHEN p.direction = 'out' THEN p.amount_satang ELSE 0 END), 0)::bigint,
       count(*)::bigint
FROM payments p
WHERE ($1::date IS NULL OR (p.paid_at AT TIME ZONE 'Asia/Bangkok')::date >= $1::date)
  AND ($2::date IS NULL OR (p.paid_at AT TIME ZONE 'Asia/Bangkok')::date <= $2::date)
GROUP BY 1
ORDER BY 1`, []any{from, to},
		func(row pgx.Rows) (paymentSeriesPoint, error) {
			var point paymentSeriesPoint
			err := row.Scan(&point.Month, &point.InSatang, &point.OutSatang, &point.Count)
			return point, err
		})
	if err != nil {
		return nil, fmt.Errorf("payment series: %w", err)
	}
	return items, nil
}

func (s *Server) handlePaymentSeries(w http.ResponseWriter, r *http.Request) {
	window, ok, paramErr := s.reportWindow(r)
	if !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	items, err := s.sales.PaymentSeries(r.Context(), window)
	if err != nil {
		s.salesFailure(w, "payment series", err)
		return
	}
	writeData(w, http.StatusOK, itemsPayload[paymentSeriesPoint]{Items: items})
}
