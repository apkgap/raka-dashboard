package httpserver

import (
	"fmt"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// ---------------------------------------------------------------------------
// Write body
// ---------------------------------------------------------------------------
//
// The server owns every number of a POS order: the body only carries what the
// screen knows. Quantities, an optional price override, shipping, fees, at most
// one payment and the identifiers are all a client may send.

type orderItemRequest struct {
	ProductID       optionalInt  `json:"product_id"`
	Qty             optionalInt  `json:"qty"`
	UnitPriceSatang optionalInt  `json:"unit_price_satang"`
	UnitCostSatang  optionalInt  `json:"unit_cost_satang"`
	Notes           optionalText `json:"notes"`
}

type orderPaymentRequest struct {
	AmountSatang optionalInt  `json:"amount_satang"`
	Reference    optionalText `json:"reference"`
}

type orderCreateRequest struct {
	CustomerID           optionalInt          `json:"customer_id"`
	SaleDate             optionalText         `json:"sale_date"`
	Items                []orderItemRequest   `json:"items"`
	DiscountSatang       optionalInt          `json:"discount_satang"`
	ShippingPaidSatang   optionalInt          `json:"shipping_paid_satang"`
	ShippingActualSatang optionalInt          `json:"shipping_actual_satang"`
	FeesSatang           optionalInt          `json:"fees_satang"`
	Notes                optionalText         `json:"notes"`
	ChatThreadID         optionalInt          `json:"chat_thread_id"`
	DeliveryChannelCode  optionalText         `json:"delivery_channel_code"`
	PaymentMethodCode    optionalText         `json:"payment_method_code"`
	Payment              *orderPaymentRequest `json:"payment"`
}

// parseOrderCreateRequest decodes and validates the shape of a POS body. It
// never touches the database: everything that needs the catalogue (price
// default, cost snapshot, totals) happens in buildOrderPlan.
func parseOrderCreateRequest(w http.ResponseWriter, r *http.Request, loc *time.Location) (*orderCreateRequest, *requestError) {
	var request orderCreateRequest
	if err := decodeJSON(w, r, &request); err != nil {
		return nil, &requestError{
			code:    apiCodeInvalidJSON,
			message: "request body must be a JSON object of order fields",
		}
	}

	problems := newInvalidFields()

	switch {
	case !request.CustomerID.present:
		problems.add("customer_id", "is required")
	case request.CustomerID.invalid:
		problems.add("customer_id", "must be an integer")
	case request.CustomerID.null:
		problems.add("customer_id", "cannot be null")
	case request.CustomerID.value <= 0:
		problems.add("customer_id", "must be a positive customer id")
	}

	if len(request.Items) == 0 {
		problems.add("items", "must contain at least one line")
	}
	for index, item := range request.Items {
		key := func(name string) string { return fmt.Sprintf("items.%d.%s", index, name) }

		switch {
		case !item.ProductID.present:
			problems.add(key("product_id"), "is required")
		case item.ProductID.invalid:
			problems.add(key("product_id"), "must be an integer")
		case item.ProductID.null:
			problems.add(key("product_id"), "cannot be null")
		case item.ProductID.value <= 0:
			problems.add(key("product_id"), "must be a positive product id")
		}

		switch {
		case !item.Qty.present:
			problems.add(key("qty"), "is required")
		case item.Qty.invalid:
			problems.add(key("qty"), "must be an integer")
		case item.Qty.null:
			problems.add(key("qty"), "cannot be null")
		case item.Qty.value < 1:
			problems.add(key("qty"), "must be 1 or greater")
		case item.Qty.value > math.MaxInt32:
			problems.add(key("qty"), "must be "+strconv.Itoa(math.MaxInt32)+" or less")
		}

		// An absent or null price override means "use the catalogue price".
		switch {
		case item.UnitPriceSatang.invalid:
			problems.add(key("unit_price_satang"), "must be an integer number of satang")
		case item.UnitPriceSatang.present && !item.UnitPriceSatang.null && item.UnitPriceSatang.value < 0:
			problems.add(key("unit_price_satang"), "must be zero or greater")
		}

		// An absent cost override means "use the catalogue cost". Unlike the
		// price, an explicit null is rejected: the screen either knows the real
		// cost of this line or omits the key entirely.
		switch {
		case item.UnitCostSatang.invalid:
			problems.add(key("unit_cost_satang"), "must be an integer number of satang")
		case item.UnitCostSatang.present && item.UnitCostSatang.null:
			problems.add(key("unit_cost_satang"), "cannot be null")
		case item.UnitCostSatang.present && item.UnitCostSatang.value < 0:
			problems.add(key("unit_cost_satang"), "must be zero or greater")
		}

		if item.Notes.invalid {
			problems.add(key("notes"), "must be a string")
		}
	}

	// Every money column on orders is BIGINT satang with CHECK >= 0.
	for _, field := range []struct {
		key   string
		value optionalInt
	}{
		{"discount_satang", request.DiscountSatang},
		{"shipping_paid_satang", request.ShippingPaidSatang},
		{"shipping_actual_satang", request.ShippingActualSatang},
		{"fees_satang", request.FeesSatang},
	} {
		switch {
		case !field.value.present:
			// absent means zero; the column default covers it
		case field.value.invalid:
			problems.add(field.key, "must be an integer number of satang")
		case field.value.null:
			problems.add(field.key, "cannot be null")
		case field.value.value < 0:
			problems.add(field.key, "must be zero or greater")
		}
	}

	if request.Notes.invalid {
		problems.add("notes", "must be a string")
	}
	if request.SaleDate.invalid {
		problems.add("sale_date", "must be a string")
	} else if _, dateErr := parseOrderSaleDate(request.SaleDate, loc); dateErr != nil {
		for key, message := range dateErr.fields {
			problems.add(key, message)
		}
	}
	if request.DeliveryChannelCode.invalid {
		problems.add("delivery_channel_code", "must be a string")
	}
	if request.PaymentMethodCode.invalid {
		problems.add("payment_method_code", "must be a string")
	}

	switch {
	case !request.ChatThreadID.present, request.ChatThreadID.null:
		// not linked to a chat thread
	case request.ChatThreadID.invalid:
		problems.add("chat_thread_id", "must be an integer")
	case request.ChatThreadID.value <= 0:
		problems.add("chat_thread_id", "must be a positive chat thread id")
	}

	if request.Payment != nil {
		switch {
		case !request.Payment.AmountSatang.present:
			problems.add("payment.amount_satang", "is required")
		case request.Payment.AmountSatang.invalid:
			problems.add("payment.amount_satang", "must be an integer number of satang")
		case request.Payment.AmountSatang.null:
			problems.add("payment.amount_satang", "cannot be null")
		case request.Payment.AmountSatang.value <= 0:
			problems.add("payment.amount_satang", "must be greater than zero")
		}
		if request.Payment.Reference.invalid {
			problems.add("payment.reference", "must be a string")
		}
	}

	if problems.any() {
		return nil, &requestError{
			code:    apiCodeInvalidField,
			message: "one or more order fields are invalid",
			fields:  problems.fields,
		}
	}
	return &request, nil
}

// parseOrderSaleDate turns sale_date into the timestamptz the order stores. A
// bare day is a Bangkok day and becomes 00:00 +07; a full timestamp is kept as
// given. An absent value means "now".
func parseOrderSaleDate(field optionalText, loc *time.Location) (time.Time, *requestError) {
	now := time.Now().In(loc)
	if !field.present || field.null || strings.TrimSpace(field.value) == "" {
		return now, nil
	}

	value := strings.TrimSpace(field.value)
	if day, err := time.ParseInLocation("2006-01-02", value, loc); err == nil {
		return day, nil
	}
	if stamp, err := time.Parse(time.RFC3339, value); err == nil {
		return stamp.In(loc), nil
	}
	return time.Time{}, &requestError{
		code:    apiCodeInvalidField,
		message: "one or more order fields are invalid",
		fields:  map[string]string{"sale_date": "must be YYYY-MM-DD or an RFC3339 timestamp"},
	}
}

// ---------------------------------------------------------------------------
// Totals
// ---------------------------------------------------------------------------

// orderCatalogProduct is the slice of products.cost_satang and
// products.price_satang that one request needs.
type orderCatalogProduct struct {
	ID          int64
	Name        string
	SKU         *string
	PriceSatang int64
	CostSatang  int64
}

type orderLinePlan struct {
	ProductID       int64
	Name            string
	SKU             *string
	Qty             int32
	UnitPriceSatang int64
	UnitCostSatang  int64
	LinePriceSatang int64
	LineCostSatang  int64
	// CostSource is order_items.cost_source: "snapshot" when the catalogue
	// cost was frozen, "manual" when the POS typed the real cost.
	CostSource string
	Notes      *string
}

// orderPlan is every number the order row needs, computed from the catalogue
// before anything is written.
type orderPlan struct {
	lines                []orderLinePlan
	itemsSubtotalSatang  int64
	costTotalSatang      int64
	discountSatang       int64
	bargainedTotalSatang int64
	shippingPaidSatang   int64
	shippingActualSatang int64
	feesSatang           int64
	// belowCost is true when any line was priced under products.cost_satang.
	// The contract accepts that price, but says so in the response.
	belowCost bool
}

// buildOrderPlan prices the request against the catalogue. It returns the id of
// the first product that does not exist so the caller can answer
// product_not_found naming it.
func buildOrderPlan(request *orderCreateRequest, catalog map[int64]orderCatalogProduct) (*orderPlan, int64, *requestError) {
	plan := &orderPlan{
		lines:                make([]orderLinePlan, 0, len(request.Items)),
		discountSatang:       request.DiscountSatang.orZero(),
		shippingPaidSatang:   request.ShippingPaidSatang.orZero(),
		shippingActualSatang: request.ShippingActualSatang.orZero(),
		feesSatang:           request.FeesSatang.orZero(),
	}
	problems := newInvalidFields()

	for index, item := range request.Items {
		product, found := catalog[item.ProductID.value]
		if !found {
			return nil, item.ProductID.value, nil
		}

		qty := item.Qty.value
		unitPrice := product.PriceSatang
		if item.UnitPriceSatang.present && !item.UnitPriceSatang.null {
			unitPrice = item.UnitPriceSatang.value
		}

		if unitPrice > 0 && qty > 0 && unitPrice > math.MaxInt64/qty {
			problems.add(fmt.Sprintf("items.%d.unit_price_satang", index), "line total is too large")
			continue
		}

		unitCost := product.CostSatang
		costSource := "snapshot"
		if item.UnitCostSatang.present && !item.UnitCostSatang.null {
			unitCost = item.UnitCostSatang.value
			costSource = "manual"
		}

		if unitCost > 0 && qty > 0 && unitCost > math.MaxInt64/qty {
			problems.add(fmt.Sprintf("items.%d.unit_cost_satang", index), "line total is too large")
			continue
		}

		line := orderLinePlan{
			ProductID:       product.ID,
			Name:            product.Name,
			SKU:             product.SKU,
			Qty:             int32(qty),
			UnitPriceSatang: unitPrice,
			UnitCostSatang:  unitCost,
			LinePriceSatang: unitPrice * qty,
			LineCostSatang:  unitCost * qty,
			CostSource:      costSource,
			Notes:           item.Notes.trimmed(),
		}
		if line.UnitPriceSatang < line.UnitCostSatang {
			plan.belowCost = true
		}

		plan.itemsSubtotalSatang += line.LinePriceSatang
		plan.costTotalSatang += line.LineCostSatang
		plan.lines = append(plan.lines, line)
	}

	if problems.any() {
		return nil, 0, &requestError{
			code:    apiCodeInvalidField,
			message: "one or more order fields are invalid",
			fields:  problems.fields,
		}
	}

	if plan.discountSatang > plan.itemsSubtotalSatang {
		return nil, 0, &requestError{
			code:    apiCodeInvalidField,
			message: "one or more order fields are invalid",
			fields:  map[string]string{"discount_satang": "must not exceed the items subtotal"},
		}
	}

	plan.bargainedTotalSatang = plan.itemsSubtotalSatang - plan.discountSatang
	return plan, 0, nil
}
