package httpserver

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type OrderItemUpdateInput struct {
	ID              int64 `json:"id"`
	Qty             int   `json:"qty"`
	UnitPriceSatang int64 `json:"unit_price_satang"`
	UnitCostSatang  int64 `json:"unit_cost_satang"`
}

type OrderUpdateRequest struct {
	CustomerID           *int64                 `json:"customer_id"`
	SaleDate             *string                `json:"sale_date"`
	DeliveryChannelCode  *string                `json:"delivery_channel_code"`
	PaymentMethodCode    *string                `json:"payment_method_code"`
	ShippingAddress          *string                `json:"shipping_address"`
	IsPersonal               *bool                  `json:"is_personal"`
	IsInstallment            *bool                  `json:"is_installment"`
	InstallmentIntervalValue *int32                 `json:"installment_interval_value"`
	InstallmentIntervalUnit  *string                `json:"installment_interval_unit"`
	InstallmentCount         *int32                 `json:"installment_count"`
	InstallmentDueDate       *string                `json:"installment_due_date"`
	Status                   *string                `json:"status"`
	PaymentStatus        *string                `json:"payment_status"`
	PaidTotalSatang      *int64                 `json:"paid_total_satang"`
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

	if req.CustomerID != nil && *req.CustomerID <= 0 {
		return req, &requestError{code: apiCodeInvalidField, message: "customer_id must be positive"}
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

	if req.InstallmentIntervalValue != nil && *req.InstallmentIntervalValue < 1 {
		return req, &requestError{code: apiCodeInvalidField, message: "installment_interval_value must be >= 1"}
	}
	if req.InstallmentIntervalUnit != nil {
		u := strings.TrimSpace(*req.InstallmentIntervalUnit)
		if u != "" && u != "day" && u != "week" && u != "month" {
			return req, &requestError{code: apiCodeInvalidField, message: "installment_interval_unit must be day, week, or month"}
		}
		req.InstallmentIntervalUnit = &u
	}
	if req.InstallmentCount != nil && *req.InstallmentCount < 1 {
		return req, &requestError{code: apiCodeInvalidField, message: "installment_count must be >= 1"}
	}
	if req.PaymentStatus != nil {
		ps := strings.TrimSpace(*req.PaymentStatus)
		switch ps {
		case "unpaid", "partial", "paid", "refunded":
			req.PaymentStatus = &ps
		default:
			return req, &requestError{
				code:    apiCodeInvalidField,
				message: "invalid payment_status",
			}
		}
	}
	if req.PaidTotalSatang != nil && *req.PaidTotalSatang < 0 {
		return req, &requestError{code: apiCodeInvalidField, message: "paid_total_satang must be >= 0"}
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
		currentStatus     string
		paymentStatus     string
		paidTotal         int64
		customerID        int64
		saleDate          time.Time
		deliveryChannelID *int16
		deliveryMethod    *string
		paymentMethodID   *int16
		shippingAddress          *string
		isPersonal               bool
		isInstallment            bool
		installmentIntervalValue *int32
		installmentIntervalUnit  *string
		installmentCount         *int32
		installmentDueDate       *string
		bargained                int64
		shippingPaid             int64
		shippingActual           int64
		fees                     int64
		trackingNo               *string
		notes                    *string
	)
	err = tx.QueryRow(ctx, `
		SELECT status, payment_status, paid_total_satang,
		       customer_id, sale_date, delivery_channel_id, delivery_method,
		       payment_method_id, shipping_address, is_personal,
		       is_installment, installment_interval_value, installment_interval_unit, installment_count, to_char(installment_due_date, 'YYYY-MM-DD'),
		       bargained_total_satang, shipping_paid_satang, shipping_actual_satang,
		       fees_satang, tracking_no, notes
		FROM orders
		WHERE id = $1
		FOR UPDATE
	`, orderID).Scan(
		&currentStatus, &paymentStatus, &paidTotal,
		&customerID, &saleDate, &deliveryChannelID, &deliveryMethod,
		&paymentMethodID, &shippingAddress, &isPersonal,
		&isInstallment, &installmentIntervalValue, &installmentIntervalUnit, &installmentCount, &installmentDueDate,
		&bargained, &shippingPaid, &shippingActual, &fees, &trackingNo, &notes,
	)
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
	if req.CustomerID != nil {
		var exists bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM customers WHERE id = $1 AND deleted_at IS NULL)`, *req.CustomerID).Scan(&exists); err != nil {
			return nil, fmt.Errorf("check customer %d: %w", *req.CustomerID, err)
		}
		if !exists {
			return nil, &requestError{code: apiCodeInvalidField, message: "customer not found"}
		}
		customerID = *req.CustomerID
	}

	if req.SaleDate != nil {
		raw := strings.TrimSpace(*req.SaleDate)
		if raw != "" {
			bkk := time.FixedZone("Asia/Bangkok", 7*3600)
			parsed, parseErr := time.ParseInLocation("2006-01-02T15:04", raw, bkk)
			if parseErr != nil {
				parsed, parseErr = time.Parse(time.RFC3339, raw)
			}
			if parseErr != nil {
				parsed, parseErr = time.ParseInLocation("2006-01-02", raw, bkk)
			}
			if parseErr != nil {
				return nil, &requestError{code: apiCodeInvalidField, message: "invalid sale_date format"}
			}
			saleDate = parsed
		}
	}

	if req.DeliveryChannelCode != nil {
		code := strings.TrimSpace(*req.DeliveryChannelCode)
		if code == "" {
			deliveryChannelID = nil
			deliveryMethod = nil
		} else {
			var id int16
			err := tx.QueryRow(ctx, `SELECT id FROM delivery_channels WHERE code = $1`, code).Scan(&id)
			if errors.Is(err, pgx.ErrNoRows) {
				return nil, &requestError{code: apiCodeInvalidField, message: "invalid delivery_channel_code"}
			}
			if err != nil {
				return nil, fmt.Errorf("lookup delivery channel %s: %w", code, err)
			}
			deliveryChannelID = &id
			deliveryMethod = &code
		}
	}

	if req.PaymentMethodCode != nil {
		code := strings.TrimSpace(*req.PaymentMethodCode)
		if code == "" {
			paymentMethodID = nil
		} else {
			var id int16
			err := tx.QueryRow(ctx, `SELECT id FROM payment_methods WHERE code = $1`, code).Scan(&id)
			if errors.Is(err, pgx.ErrNoRows) {
				return nil, &requestError{code: apiCodeInvalidField, message: "invalid payment_method_code"}
			}
			if err != nil {
				return nil, fmt.Errorf("lookup payment method %s: %w", code, err)
			}
			paymentMethodID = &id
		}
	}

	if req.ShippingAddress != nil {
		trimmed := strings.TrimSpace(*req.ShippingAddress)
		if trimmed == "" {
			shippingAddress = nil
		} else {
			shippingAddress = &trimmed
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

	if req.PaymentStatus != nil {
		paymentStatus = *req.PaymentStatus
	}
	if req.PaidTotalSatang != nil {
		paidTotal = *req.PaidTotalSatang
	}

	if req.IsPersonal != nil {
		isPersonal = *req.IsPersonal
	}
	if req.IsInstallment != nil {
		isInstallment = *req.IsInstallment
	}
	if !isInstallment {
		installmentIntervalValue = nil
		installmentIntervalUnit = nil
		installmentCount = nil
		installmentDueDate = nil
	} else {
		if req.InstallmentIntervalValue != nil {
			installmentIntervalValue = req.InstallmentIntervalValue
		}
		if req.InstallmentIntervalUnit != nil {
			u := strings.TrimSpace(*req.InstallmentIntervalUnit)
			if u == "" {
				installmentIntervalUnit = nil
			} else {
				installmentIntervalUnit = &u
			}
		}
		if req.InstallmentCount != nil {
			installmentCount = req.InstallmentCount
		}
		if req.InstallmentDueDate != nil {
			d := strings.TrimSpace(*req.InstallmentDueDate)
			if d == "" {
				installmentDueDate = nil
			} else {
				if _, parseErr := time.Parse("2006-01-02", d); parseErr != nil {
					return nil, &requestError{code: apiCodeInvalidField, message: "invalid installment_due_date format"}
				}
				installmentDueDate = &d
			}
		}
	}

	if _, err := tx.Exec(ctx, `
		UPDATE orders
		SET status = $1,
		    payment_status = $2,
		    paid_total_satang = $3,
		    customer_id = $4,
		    sale_date = $5,
		    delivery_channel_id = $6,
		    delivery_method = $7,
		    payment_method_id = $8,
		    shipping_address = $9,
		    is_personal = $10,
		    is_installment = $11,
		    installment_interval_value = $12,
		    installment_interval_unit = $13,
		    installment_count = $14,
		    installment_due_date = $15::date,
		    items_subtotal_satang = $16,
		    bargained_total_satang = $17,
		    shipping_paid_satang = $18,
		    shipping_actual_satang = $19,
		    fees_satang = $20,
		    cost_total_satang = $21,
		    cost_source = 'items',
		    tracking_no = $22,
		    notes = $23
		WHERE id = $24
	`, nextStatus, paymentStatus, paidTotal, customerID, saleDate, deliveryChannelID, deliveryMethod, paymentMethodID, shippingAddress, isPersonal, isInstallment, installmentIntervalValue, installmentIntervalUnit, installmentCount, installmentDueDate, itemsSubtotal, bargained, shippingPaid, shippingActual, fees, itemsCost, trackingNo, notes, orderID); err != nil {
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
