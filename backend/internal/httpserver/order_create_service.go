package httpserver

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
)

// productNotFoundError names the product a POS order asked for and did not
// find. The contract wants the offending id in the 404 message.
type productNotFoundError struct {
	id int64
}

func (e *productNotFoundError) Error() string {
	return fmt.Sprintf("product %d not found", e.id)
}

// orderFieldError reports a field the decoder could not check because it needs
// a dimension lookup: an unknown delivery channel or payment rail.
type orderFieldError struct {
	fields map[string]string
}

func (e *orderFieldError) Error() string { return "one or more order fields are invalid" }

// orderCreateSummary carries the facts about the written order the screen
// cannot see in the order itself.
type orderCreateSummary struct {
	BelowCost bool `json:"below_cost"`
}

// orderCreatePayload is the 201 body. Order is the very object GET /orders/{id}
// answers with, so the POS screen and the order screen render the same shape.
type orderCreatePayload struct {
	Order         *orderDetailPayload `json:"order"`
	Summary       orderCreateSummary  `json:"summary"`
	StockDeducted bool                `json:"stock_deducted"`
}

// orderPaymentMethod is the payment rail of the sale resolved to its dimension
// row plus the coarse payments.method value that row implies.
type orderPaymentMethod struct {
	id     *int64
	method string
}

// paymentMethodMechanism maps a payment_methods.kind onto the payments.method
// CHECK value. The rail stays the precise choice; method is only the mechanism.
func paymentMethodMechanism(kind string) string {
	switch kind {
	case "bank":
		return "transfer"
	case "cash":
		return "cash"
	case "deposit":
		return "deposit"
	}
	return "other"
}

// orderCatalog loads the price and cost of every product the request mentions.
// Soft-deleted products count as missing: they cannot be sold any more.
func (s *salesService) orderCatalog(ctx context.Context, db dbHandle, request *orderCreateRequest) (map[int64]orderCatalogProduct, error) {
	ids := make([]int64, 0, len(request.Items))
	for _, item := range request.Items {
		ids = append(ids, item.ProductID.value)
	}

	rows, err := db.Query(ctx, `SELECT id, name, sku, price_satang, cost_satang
		FROM products WHERE id = ANY($1) AND deleted_at IS NULL`, ids)
	if err != nil {
		return nil, fmt.Errorf("load order products: %w", err)
	}
	defer rows.Close()

	catalog := make(map[int64]orderCatalogProduct, len(ids))
	for rows.Next() {
		var product orderCatalogProduct
		if err := rows.Scan(&product.ID, &product.Name, &product.SKU, &product.PriceSatang, &product.CostSatang); err != nil {
			return nil, err
		}
		catalog[product.ID] = product
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return catalog, nil
}

// orderDeliveryChannel resolves a delivery_channels code. An absent code leaves
// the order without a channel.
func (s *salesService) orderDeliveryChannel(ctx context.Context, db dbHandle, field optionalText) (*int64, error) {
	code := field.trimmed()
	if code == nil {
		return nil, nil
	}

	var id int64
	err := db.QueryRow(ctx, `SELECT id FROM delivery_channels WHERE code = $1`, *code).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, &orderFieldError{fields: map[string]string{
			"delivery_channel_code": "is not a known delivery channel code",
		}}
	}
	if err != nil {
		return nil, fmt.Errorf("delivery channel %q: %w", *code, err)
	}
	return &id, nil
}

// orderPaymentRail resolves a payment_methods code. Without a code the sale
// keeps the payments.method default and names no rail.
func (s *salesService) orderPaymentRail(ctx context.Context, db dbHandle, field optionalText) (orderPaymentMethod, error) {
	code := field.trimmed()
	if code == nil {
		return orderPaymentMethod{method: "cash"}, nil
	}

	var id int64
	var kind string
	err := db.QueryRow(ctx, `SELECT id, kind FROM payment_methods WHERE code = $1`, *code).Scan(&id, &kind)
	if errors.Is(err, pgx.ErrNoRows) {
		return orderPaymentMethod{}, &orderFieldError{fields: map[string]string{
			"payment_method_code": "is not a known payment method code",
		}}
	}
	if err != nil {
		return orderPaymentMethod{}, fmt.Errorf("payment method %q: %w", *code, err)
	}
	return orderPaymentMethod{id: &id, method: paymentMethodMechanism(kind)}, nil
}

// CreateOrder writes one POS sale: the order, its lines and at most one
// payment, in a single transaction. Nothing about stock is written; the
// response says so with stock_deducted: false.
func (s *salesService) CreateOrder(ctx context.Context, request *orderCreateRequest, actor *int64) (*orderCreatePayload, error) {
	if actor == nil {
		return nil, errors.New("create order: no acting user")
	}

	saleDate, paramErr := parseOrderSaleDate(request.SaleDate, s.loc)
	if paramErr != nil {
		return nil, paramErr
	}

	var chatThreadID *int64
	if request.ChatThreadID.present && !request.ChatThreadID.null {
		id := request.ChatThreadID.value
		if id <= 0 {
			return nil, &orderFieldError{fields: map[string]string{
				"chat_thread_id": "must be a positive chat thread id",
			}}
		}
		// A stale id would otherwise reach the foreign key and surface as a 500.
		var exists bool
		if err := s.pool.QueryRow(ctx,
			`SELECT EXISTS (SELECT 1 FROM chat_threads WHERE id = $1)`, id).Scan(&exists); err != nil {
			return nil, fmt.Errorf("check chat thread %d: %w", id, err)
		}
		if !exists {
			return nil, &orderFieldError{fields: map[string]string{
				"chat_thread_id": "is not a known chat thread",
			}}
		}
		chatThreadID = &id
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin order create: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var customerExists bool
	err = tx.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM customers WHERE id = $1 AND deleted_at IS NULL)`,
		request.CustomerID.value).Scan(&customerExists)
	if err != nil {
		return nil, fmt.Errorf("check customer %d: %w", request.CustomerID.value, err)
	}
	if !customerExists {
		return nil, errCustomerNotFound
	}

	catalog, err := s.orderCatalog(ctx, tx, request)
	if err != nil {
		return nil, err
	}

	plan, missingProductID, planErr := buildOrderPlan(request, catalog)
	if planErr != nil {
		return nil, planErr
	}
	if missingProductID != 0 {
		return nil, &productNotFoundError{id: missingProductID}
	}

	deliveryChannelID, err := s.orderDeliveryChannel(ctx, tx, request.DeliveryChannelCode)
	if err != nil {
		return nil, err
	}
	paymentRail, err := s.orderPaymentRail(ctx, tx, request.PaymentMethodCode)
	if err != nil {
		return nil, err
	}

	// order_no is the per-Bangkok-day counter of the day the sale belongs to.
	var orderNo string
	if err := tx.QueryRow(ctx, `SELECT next_order_no($1::date)`,
		saleDate.In(s.loc).Format("2006-01-02")).Scan(&orderNo); err != nil {
		return nil, fmt.Errorf("next order number: %w", err)
	}

	// Payments settle the bargained total plus the shipping the customer paid;
	// fees are RAKA's own cost, not part of what the customer owes.
	dueTotal := plan.bargainedTotalSatang + plan.shippingPaidSatang
	status := "pending"
	if request.Payment != nil && request.Payment.AmountSatang.value >= dueTotal {
		status = "paid"
	}

	var orderID int64
	// The customer's grades ride along with the sale: the order keeps the
	// condition it was sold under, even after the customer is re-graded.
	err = tx.QueryRow(ctx, `INSERT INTO orders (
        order_no, customer_id, sale_date, status, items_subtotal_satang,
        bargained_total_satang, shipping_paid_satang, shipping_actual_satang,
        cost_total_satang, cost_source, fees_satang, notes, chat_thread_id,
        delivery_channel_id, payment_method_id, source, created_by,
        price_grade_id, talk_grade_id, urgency_grade_id
    )
    SELECT $1, c.id, $3, $4, $5, $6, $7, $8, $9, 'items', $10, $11, $12, $13, $14, 'pos', $15,
           c.price_grade_id, c.talk_grade_id, c.urgency_grade_id
    FROM customers c
    WHERE c.id = $2
    RETURNING id`,
		orderNo, request.CustomerID.value, saleDate, status, plan.itemsSubtotalSatang,
		plan.bargainedTotalSatang, plan.shippingPaidSatang, plan.shippingActualSatang,
		plan.costTotalSatang, plan.feesSatang, request.Notes.trimmed(), chatThreadID,
		deliveryChannelID, paymentRail.id, actor).Scan(&orderID)
	if err != nil {
		return nil, fmt.Errorf("insert order: %w", err)
	}

	for _, line := range plan.lines {
		// unit_cost_satang is the cost frozen at sale time, and cost_source
		// says where it came from: the catalogue snapshot or a POS override.
		if _, err := tx.Exec(ctx, `INSERT INTO order_items (
            order_id, product_id, name_snapshot, sku_snapshot, qty,
            unit_price_satang, unit_cost_satang, line_price_satang, line_cost_satang,
            cost_source, notes
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
			orderID, line.ProductID, line.Name, line.SKU, line.Qty,
			line.UnitPriceSatang, line.UnitCostSatang, line.LinePriceSatang, line.LineCostSatang,
			line.CostSource, line.Notes); err != nil {
			return nil, fmt.Errorf("insert order %d line: %w", orderID, err)
		}
	}

	if request.Payment != nil {
		// paid_at is the sale moment: the money came with the sale, and the
		// ledger groups by Bangkok day.
		if _, err := tx.Exec(ctx, `INSERT INTO payments (
            order_id, direction, amount_satang, method, payment_method_id, paid_at, reference, received_by
        ) VALUES ($1, 'in', $2, $3, $4, $5, $6, $7)`,
			orderID, request.Payment.AmountSatang.value, paymentRail.method, paymentRail.id,
			saleDate, request.Payment.Reference.trimmed(), actor); err != nil {
			return nil, fmt.Errorf("insert order %d payment: %w", orderID, err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit order create: %w", err)
	}

	// The payment trigger has already set paid_total_satang and payment_status,
	// so the order is read back instead of computed here.
	detail, err := s.Order(ctx, orderID)
	if err != nil {
		return nil, err
	}

	return &orderCreatePayload{
		Order:         detail,
		Summary:       orderCreateSummary{BelowCost: plan.belowCost},
		StockDeducted: false,
	}, nil
}
