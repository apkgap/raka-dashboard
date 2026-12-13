package httpserver

import (
	"context"
	"net/http"
)

// orderStatusPoint is one slice of the status distribution: how many orders
// reached that status in the window, and what they were worth.
type orderStatusPoint struct {
	Status        string `json:"status"`
	OrdersCount   int64  `json:"orders_count"`
	RevenueSatang int64  `json:"revenue_satang"`
}

type orderStatusPayload struct {
	Total int64              `json:"total"`
	Items []orderStatusPoint `json:"items"`
}

// ReportOrderStatus counts orders per status. Unlike the revenue reports this
// deliberately includes cancelled and refunded orders: the point of the slice is
// to show how many sales did not close.
func (s *salesService) ReportOrderStatus(ctx context.Context, window dateRange) (*orderStatusPayload, error) {
	from, to := window.bounds()

	rows, err := s.pool.Query(ctx, `SELECT status,
       count(*)::bigint AS orders_count,
       COALESCE(SUM(bargained_total_satang), 0)::bigint AS revenue_satang
FROM v_order_360
WHERE ($1::date IS NULL OR sale_day >= $1::date)
  AND ($2::date IS NULL OR sale_day <= $2::date)
GROUP BY status
ORDER BY orders_count DESC, status`, from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	payload := &orderStatusPayload{Items: make([]orderStatusPoint, 0, 4)}
	for rows.Next() {
		var item orderStatusPoint
		if err := rows.Scan(&item.Status, &item.OrdersCount, &item.RevenueSatang); err != nil {
			return nil, err
		}
		payload.Total += item.OrdersCount
		payload.Items = append(payload.Items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return payload, nil
}

func (s *Server) handleReportOrderStatus(w http.ResponseWriter, r *http.Request) {
	window, ok, paramErr := s.reportWindow(r)
	if !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	payload, err := s.sales.ReportOrderStatus(r.Context(), window)
	if err != nil {
		s.salesFailure(w, "report order status", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}
