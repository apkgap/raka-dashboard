package httpserver

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// ---------------------------------------------------------------------------
// Payloads
// ---------------------------------------------------------------------------

// paymentLedgerItem is one money movement of GET /payments. method is the
// coarse mechanism stored on the row; payment_method_code/label name the rail
// the money arrived on.
type paymentLedgerItem struct {
	ID                 int64   `json:"id"`
	OrderID            int64   `json:"order_id"`
	OrderNo            string  `json:"order_no"`
	CustomerID         int64   `json:"customer_id"`
	CustomerSlug       string  `json:"customer_slug"`
	CustomerName       string  `json:"customer_name"`
	Direction          string  `json:"direction"`
	AmountSatang       int64   `json:"amount_satang"`
	Method             string  `json:"method"`
	PaymentMethodCode  *string `json:"payment_method_code"`
	PaymentMethodLabel *string `json:"payment_method_label"`
	PaidAt             *string `json:"paid_at"`
	Reference          *string `json:"reference"`
	Note               *string `json:"note"`
}

type paymentMethodTotal struct {
	Code         string `json:"code"`
	Label        string `json:"label"`
	Count        int64  `json:"count"`
	AmountSatang int64  `json:"amount_satang"`
}

type paymentsSummaryPayload struct {
	InSatang  int64                `json:"in_satang"`
	OutSatang int64                `json:"out_satang"`
	NetSatang int64                `json:"net_satang"`
	ByMethod  []paymentMethodTotal `json:"by_method"`
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

const paymentSelect = `SELECT p.id, p.order_id, o.order_no, o.customer_id, c.slug, c.name,
       p.direction, p.amount_satang, p.method, pm.code, pm.label_th,
       p.paid_at, p.reference, p.note
FROM payments p
JOIN orders o ON o.id = p.order_id
JOIN customers c ON c.id = o.customer_id
LEFT JOIN payment_methods pm ON pm.id = p.payment_method_id`

// paymentWhere builds the shared WHERE of the list and the summary. from is
// Bangkok midnight of the first included day; to is Bangkok midnight of the day
// after the last one, so both endpoints are inclusive without a timezone guess.
func (s *salesService) paymentWhere(filter paymentFilter) (string, []any) {
	clauses := make([]string, 0, 4)
	args := make([]any, 0, 4)

	add := func(clause string, value any) {
		args = append(args, value)
		clauses = append(clauses, fmt.Sprintf(clause, len(args)))
	}

	if filter.window.from != nil {
		add(`p.paid_at >= $%d`, *filter.window.from)
	}
	if filter.window.to != nil {
		add(`p.paid_at < $%d`, filter.window.to.AddDate(0, 0, 1))
	}
	if filter.method != "" {
		add(`p.method = $%d`, filter.method)
	}
	if filter.direction != "" {
		add(`p.direction = $%d`, filter.direction)
	}

	if len(clauses) == 0 {
		return "", args
	}
	return " WHERE " + strings.Join(clauses, " AND "), args
}

func (s *salesService) Payments(ctx context.Context, params paymentListParams) (*pagePayload[paymentLedgerItem], error) {
	where, args := s.paymentWhere(params.paymentFilter)

	var total int64
	if err := s.pool.QueryRow(ctx, `SELECT count(*) FROM payments p`+where, args...).Scan(&total); err != nil {
		return nil, fmt.Errorf("count payments: %w", err)
	}

	orderBy := "p.paid_at " + sqlDir(params.dir, "DESC") + ", p.id DESC"
	switch params.sort {
	case "order_no":
		orderBy = "o.order_no " + sqlDir(params.dir, "DESC") + ", p.id DESC"
	case "customer":
		orderBy = "c.name " + sqlDir(params.dir, "ASC") + ", p.paid_at DESC, p.id DESC"
	case "direction":
		orderBy = "p.direction " + sqlDir(params.dir, "ASC") + ", p.paid_at DESC, p.id DESC"
	case "method":
		orderBy = "COALESCE(pm.label_th, p.method) " + sqlDir(params.dir, "ASC") + ", p.paid_at DESC, p.id DESC"
	case "amount":
		orderBy = "p.amount_satang " + sqlDir(params.dir, "DESC") + ", p.paid_at DESC, p.id DESC"
	}

	query := paymentSelect + where +
		fmt.Sprintf(" ORDER BY %s LIMIT $%d OFFSET $%d", orderBy, len(args)+1, len(args)+2)
	pageArgs := append(append([]any{}, args...), params.limit, (params.page-1)*params.limit)

	items, err := collectRows(ctx, s.pool, query, pageArgs, func(row pgx.Rows) (paymentLedgerItem, error) {
		var item paymentLedgerItem
		var paidAt time.Time
		err := row.Scan(&item.ID, &item.OrderID, &item.OrderNo, &item.CustomerID, &item.CustomerSlug, &item.CustomerName,
			&item.Direction, &item.AmountSatang, &item.Method, &item.PaymentMethodCode,
			&item.PaymentMethodLabel, &paidAt, &item.Reference, &item.Note)
		if err != nil {
			return item, err
		}
		item.PaidAt = s.formatTimestamp(&paidAt)
		return item, nil
	})
	if err != nil {
		return nil, fmt.Errorf("list payments: %w", err)
	}

	return &pagePayload[paymentLedgerItem]{
		Items: items,
		Page:  params.page,
		Limit: params.limit,
		Total: total,
	}, nil
}

// PaymentSummary is GET /payments/summary: the in/out totals of the window and
// the same money broken down by payment rail, largest first. A payment without
// a rail falls back to its coarse method so no money disappears from the list.
func (s *salesService) PaymentSummary(ctx context.Context, filter paymentFilter) (*paymentsSummaryPayload, error) {
	where, args := s.paymentWhere(filter)
	payload := &paymentsSummaryPayload{ByMethod: make([]paymentMethodTotal, 0)}

	if err := s.pool.QueryRow(ctx,
		`SELECT COALESCE(SUM(CASE WHEN p.direction = 'in' THEN p.amount_satang ELSE 0 END), 0)::bigint,
		        COALESCE(SUM(CASE WHEN p.direction = 'out' THEN p.amount_satang ELSE 0 END), 0)::bigint
		 FROM payments p`+where, args...).Scan(&payload.InSatang, &payload.OutSatang); err != nil {
		return nil, fmt.Errorf("payment summary totals: %w", err)
	}
	payload.NetSatang = payload.InSatang - payload.OutSatang

	byMethod, err := collectRows(ctx, s.pool,
		`SELECT COALESCE(pm.code, p.method), COALESCE(pm.label_th, p.method),
		        count(*), SUM(p.amount_satang)::bigint
		 FROM payments p
		 LEFT JOIN payment_methods pm ON pm.id = p.payment_method_id`+where+`
		 GROUP BY 1, 2
		 ORDER BY 4 DESC, 1`, args,
		func(row pgx.Rows) (paymentMethodTotal, error) {
			var item paymentMethodTotal
			err := row.Scan(&item.Code, &item.Label, &item.Count, &item.AmountSatang)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("payment summary by method: %w", err)
	}
	payload.ByMethod = byMethod

	return payload, nil
}
