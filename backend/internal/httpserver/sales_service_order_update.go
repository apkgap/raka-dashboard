package httpserver

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"

	"github.com/jackc/pgx/v5"
)

type OrderItemUpdateInput struct {
	ID              int64 `json:"id"`
	Qty             int   `json:"qty"`
	UnitPriceSatang int64 `json:"unit_price_satang"`
	UnitCostSatang  int64 `json:"unit_cost_satang"`
}

type OrderUpdateRequest struct {
	Status               *string                `json:"status"`
	BargainedTotalSatang *int64                 `json:"bargained_total_satang"`
	ShippingPaidSatang   *int64                 `json:"shipping_paid_satang"`
	ShippingActualSatang *int64                 `json:"shipping_actual_satang"`
	FeesSatang           *int64                 `json:"fees_satang"`
	TrackingNo           *string                `json:"tracking_no"`
	Notes                *string                `json:"notes"`
	Items                []OrderItemUpdateInput `json:"items"`
}

func parseOrderUpdateRequest(w http.ResponseWriter, r *http.Request) (OrderUpdateRequest, *requestError) {
	var req OrderUpdateRequest
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20))
	if err := dec.Decode(&req); err != nil {
		if errors.Is(err, io.EOF) {
			return req, &requestError{
				code:    apiCodeInvalidField,
				message: "request body is required",
			}
		}
		return req, &requestError{
			code:    apiCodeInvalidField,
			message: "invalid JSON body",
		}
	}

	if req.Status != nil {
		s := strings.TrimSpace(*req.Status)
		switch s {
		case "pending", "paid", "shipped", "refunded", "cancelled":
			req.Status = &s
		default:
			return req, &requestError{
				code:    apiCodeInvalidField,
				message: "invalid order status",
			}
		}
	}

	if req.BargainedTotalSatang != nil && *req.BargainedTotalSatang < 0 {
		return req, &requestError{code: apiCodeInvalidField, message: "bargained_total_satang must be >= 0"}
	}
	if req.ShippingPaidSatang != nil && *req.ShippingPaidSatang < 0 {
		return req, &requestError{code: apiCodeInvalidField, message: "shipping_paid_satang must be >= 0"}
	}
	if req.ShippingActualSatang != nil && *req.ShippingActualSatang < 0 {
		return req, &requestError{code: apiCodeInvalidField, message: "shipping_actual_satang must be >= 0"}
	}
	if req.FeesSatang != nil && *req.FeesSatang < 0 {
		return req, &requestError{code: apiCodeInvalidField, message: "fees_satang must be >= 0"}
	}

	for _, item := range req.Items {
		if item.ID <= 0 {
			return req, &requestError{code: apiCodeInvalidField, message: "item id must be positive"}
		}
		if item.Qty <= 0 {
			return req, &requestError{code: apiCodeInvalidField, message: "item qty must be > 0"}
		}
		if item.UnitPriceSatang < 0 || item.UnitCostSatang < 0 {
			return req, &requestError{code: apiCodeInvalidField, message: "item price and cost must be >= 0"}
		}
	}

	return req, nil
}

func (s *salesService) UpdateOrder(ctx context.Context, orderID int64, req OrderUpdateRequest, actor *int64) (*orderDetailPayload, error) {
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return nil, fmt.Errorf("begin order update tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var (
		currentStatus  string
		bargained      int64
		shippingPaid   int64
		shippingActual int64
		fees           int64
		trackingNo     *string
		notes          *string
	)
	err = tx.QueryRow(ctx, `
		SELECT status, bargained_total_satang, shipping_paid_satang, shipping_actual_satang,
		       fees_satang, tracking_no, notes
		FROM orders
		WHERE id = $1
		FOR UPDATE
	`, orderID).Scan(&currentStatus, &bargained, &shippingPaid, &shippingActual, &fees, &trackingNo, &notes)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errOrderNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("lock order %d: %w", orderID, err)
	}

	for _, item := range req.Items {
		linePrice := int64(item.Qty) * item.UnitPriceSatang
		lineCost := int64(item.Qty) * item.UnitCostSatang
		tag, err := tx.Exec(ctx, `
			UPDATE order_items
			SET qty = $1,
			    unit_price_satang = $2,
			    line_price_satang = $3,
			    unit_cost_satang = $4,
			    line_cost_satang = $5,
			    cost_source = CASE WHEN unit_cost_satang <> $4 THEN 'manual' ELSE cost_source END
			WHERE id = $6 AND order_id = $7
		`, item.Qty, item.UnitPriceSatang, linePrice, item.UnitCostSatang, lineCost, item.ID, orderID)
		if err != nil {
			return nil, fmt.Errorf("update order item %d: %w", item.ID, err)
		}
		if tag.RowsAffected() == 0 {
			return nil, &requestError{
				code:    apiCodeInvalidField,
				message: fmt.Sprintf("order item %d not found in order %d", item.ID, orderID),
			}
		}
	}

	var itemsSubtotal, itemsCost int64
	if err := tx.QueryRow(ctx, `
		SELECT COALESCE(SUM(line_price_satang), 0), COALESCE(SUM(line_cost_satang), 0)
		FROM order_items
		WHERE order_id = $1
	`, orderID).Scan(&itemsSubtotal, &itemsCost); err != nil {
		return nil, fmt.Errorf("sum order items %d: %w", orderID, err)
	}

	nextStatus := currentStatus
	if req.Status != nil {
		nextStatus = *req.Status
	}
	if req.BargainedTotalSatang != nil {
		bargained = *req.BargainedTotalSatang
	}
	if req.ShippingPaidSatang != nil {
		shippingPaid = *req.ShippingPaidSatang
	}
	if req.ShippingActualSatang != nil {
		shippingActual = *req.ShippingActualSatang
	}
	if req.FeesSatang != nil {
		fees = *req.FeesSatang
	}
	if req.TrackingNo != nil {
		trimmed := strings.TrimSpace(*req.TrackingNo)
		if trimmed == "" {
			trackingNo = nil
		} else {
			trackingNo = &trimmed
		}
	}
	if req.Notes != nil {
		trimmed := strings.TrimSpace(*req.Notes)
		if trimmed == "" {
			notes = nil
		} else {
			notes = &trimmed
		}
	}

	if _, err := tx.Exec(ctx, `
		UPDATE orders
		SET status = $1,
		    items_subtotal_satang = $2,
		    bargained_total_satang = $3,
		    shipping_paid_satang = $4,
		    shipping_actual_satang = $5,
		    fees_satang = $6,
		    cost_total_satang = $7,
		    cost_source = 'items',
		    tracking_no = $8,
		    notes = $9
		WHERE id = $10
	`, nextStatus, itemsSubtotal, bargained, shippingPaid, shippingActual, fees, itemsCost, trackingNo, notes, orderID); err != nil {
		return nil, fmt.Errorf("update order %d: %w", orderID, err)
	}

	if nextStatus != currentStatus {
		var changedBy any
		if actor != nil && *actor > 0 {
			changedBy = *actor
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, note)
			VALUES ($1, $2, $3, $4, 'แก้ไขจากหน้ารายละเอียดออเดอร์')
		`, orderID, currentStatus, nextStatus, changedBy); err != nil {
			return nil, fmt.Errorf("insert status history %d: %w", orderID, err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit order update %d: %w", orderID, err)
	}

	return s.Order(ctx, orderID)
}
