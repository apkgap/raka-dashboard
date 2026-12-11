package httpserver

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// orderRequest decodes one POS body the way the handler does.
func orderRequest(t *testing.T, body string) (*orderCreateRequest, *requestError) {
	t.Helper()

	request := httptest.NewRequest(http.MethodPost, "/orders", strings.NewReader(body))
	recorder := httptest.NewRecorder()
	return parseOrderCreateRequest(recorder, request, bangkokLocation())
}

// testCatalog is the catalogue stand-in: product 52 costs 144000 and lists at
// 190000, product 53 is a free giveaway with no cost.
func testCatalog() map[int64]orderCatalogProduct {
	return map[int64]orderCatalogProduct{
		52: {ID: 52, Name: "ATK X1 Air Plus", PriceSatang: 190000, CostSatang: 144000},
		53: {ID: 53, Name: "Gift Cable", PriceSatang: 0, CostSatang: 0},
	}
}

const validOrderBody = `{
  "customer_id": 18,
  "sale_date": "2026-12-10",
  "items": [{"product_id": 52, "qty": 1, "unit_price_satang": 190000, "notes": null}],
  "discount_satang": 0,
  "shipping_paid_satang": 0,
  "shipping_actual_satang": 0,
  "fees_satang": 0,
  "notes": null,
  "chat_thread_id": null,
  "delivery_channel_code": "parcel",
  "payment_method_code": "kbank",
  "payment": {"amount_satang": 190000, "reference": null}
}`

func TestParseOrderCreateRequest(t *testing.T) {
	t.Run("the contracted body is accepted", func(t *testing.T) {
		request, paramErr := orderRequest(t, validOrderBody)
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		if request.CustomerID.value != 18 {
			t.Fatalf("unexpected customer: %d", request.CustomerID.value)
		}
		if len(request.Items) != 1 || request.Items[0].Qty.value != 1 {
			t.Fatalf("unexpected items: %+v", request.Items)
		}
		if request.Payment == nil || request.Payment.AmountSatang.value != 190000 {
			t.Fatalf("unexpected payment: %+v", request.Payment)
		}
	})

	t.Run("a line needs a positive quantity", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":0}]}`
		_, paramErr := orderRequest(t, body)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.code != apiCodeInvalidField {
			t.Fatalf("expected %s, got %s", apiCodeInvalidField, paramErr.code)
		}
		if paramErr.fields["items.0.qty"] != "must be 1 or greater" {
			t.Fatalf("unexpected fields: %v", paramErr.fields)
		}
	})

	t.Run("a missing quantity is named per line", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52}]}`
		_, paramErr := orderRequest(t, body)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.fields["items.0.qty"] != "is required" {
			t.Fatalf("unexpected fields: %v", paramErr.fields)
		}
	})

	t.Run("items must not be empty", func(t *testing.T) {
		_, paramErr := orderRequest(t, `{"customer_id":18,"items":[]}`)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.fields["items"] == "" {
			t.Fatalf("unexpected fields: %v", paramErr.fields)
		}
	})

	t.Run("customer_id is required", func(t *testing.T) {
		_, paramErr := orderRequest(t, `{"items":[{"product_id":52,"qty":1}]}`)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.fields["customer_id"] != "is required" {
			t.Fatalf("unexpected fields: %v", paramErr.fields)
		}
	})

	t.Run("a negative price override is rejected", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":1,"unit_price_satang":-1}]}`
		_, paramErr := orderRequest(t, body)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.fields["items.0.unit_price_satang"] != "must be zero or greater" {
			t.Fatalf("unexpected fields: %v", paramErr.fields)
		}
	})

	t.Run("a null price override means the catalogue price", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":1,"unit_price_satang":null}]}`
		request, paramErr := orderRequest(t, body)
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		if !request.Items[0].UnitPriceSatang.present || !request.Items[0].UnitPriceSatang.null {
			t.Fatalf("unexpected price state: %+v", request.Items[0].UnitPriceSatang)
		}
	})

	t.Run("a negative cost override is rejected", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":1,"unit_cost_satang":-1}]}`
		_, paramErr := orderRequest(t, body)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.code != apiCodeInvalidField {
			t.Fatalf("expected %s, got %s", apiCodeInvalidField, paramErr.code)
		}
		if paramErr.fields["items.0.unit_cost_satang"] != "must be zero or greater" {
			t.Fatalf("unexpected fields: %v", paramErr.fields)
		}
	})

	t.Run("a non-integer cost override is rejected", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":1,"unit_cost_satang":"cheap"}]}`
		_, paramErr := orderRequest(t, body)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.fields["items.0.unit_cost_satang"] != "must be an integer number of satang" {
			t.Fatalf("unexpected fields: %v", paramErr.fields)
		}
	})

	t.Run("an explicit null cost override is rejected", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":1,"unit_cost_satang":null}]}`
		_, paramErr := orderRequest(t, body)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.code != apiCodeInvalidField {
			t.Fatalf("expected %s, got %s", apiCodeInvalidField, paramErr.code)
		}
		if paramErr.fields["items.0.unit_cost_satang"] != "cannot be null" {
			t.Fatalf("unexpected fields: %v", paramErr.fields)
		}
	})

	t.Run("a negative discount is rejected", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":1}],"discount_satang":-5}`
		_, paramErr := orderRequest(t, body)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.fields["discount_satang"] != "must be zero or greater" {
			t.Fatalf("unexpected fields: %v", paramErr.fields)
		}
	})

	t.Run("a malformed sale_date is rejected", func(t *testing.T) {
		body := `{"customer_id":18,"sale_date":"10/12/2026","items":[{"product_id":52,"qty":1}]}`
		_, paramErr := orderRequest(t, body)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.fields["sale_date"] == "" {
			t.Fatalf("unexpected fields: %v", paramErr.fields)
		}
	})

	t.Run("a zero payment is rejected", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":1}],"payment":{"amount_satang":0}}`
		_, paramErr := orderRequest(t, body)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.fields["payment.amount_satang"] != "must be greater than zero" {
			t.Fatalf("unexpected fields: %v", paramErr.fields)
		}
	})

	t.Run("unknown keys are refused", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":1}],"bargained_total_satang":1}`
		_, paramErr := orderRequest(t, body)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.code != apiCodeInvalidJSON {
			t.Fatalf("expected %s, got %s", apiCodeInvalidJSON, paramErr.code)
		}
	})
}

func TestBuildOrderPlan(t *testing.T) {
	t.Run("the price defaults to the catalogue price", func(t *testing.T) {
		request, paramErr := orderRequest(t, `{"customer_id":18,"items":[{"product_id":52,"qty":2}]}`)
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		plan, missing, planErr := buildOrderPlan(request, testCatalog())
		if planErr != nil {
			t.Fatalf("unexpected error: %v", planErr)
		}
		if missing != 0 {
			t.Fatalf("unexpected missing product: %d", missing)
		}
		if plan.lines[0].UnitPriceSatang != 190000 {
			t.Fatalf("expected the catalogue price, got %d", plan.lines[0].UnitPriceSatang)
		}
		if plan.lines[0].LinePriceSatang != 380000 {
			t.Fatalf("unexpected line price: %d", plan.lines[0].LinePriceSatang)
		}
		if plan.itemsSubtotalSatang != 380000 {
			t.Fatalf("unexpected subtotal: %d", plan.itemsSubtotalSatang)
		}
		if plan.belowCost {
			t.Fatal("the catalogue price is not below cost")
		}
	})

	t.Run("the cost comes from the catalogue and is frozen per line", func(t *testing.T) {
		request, _ := orderRequest(t, `{"customer_id":18,"items":[{"product_id":52,"qty":3}]}`)
		plan, _, planErr := buildOrderPlan(request, testCatalog())
		if planErr != nil {
			t.Fatalf("unexpected error: %v", planErr)
		}
		if plan.lines[0].UnitCostSatang != 144000 {
			t.Fatalf("unexpected unit cost: %d", plan.lines[0].UnitCostSatang)
		}
		if plan.lines[0].LineCostSatang != 432000 {
			t.Fatalf("unexpected line cost: %d", plan.lines[0].LineCostSatang)
		}
		if plan.costTotalSatang != 432000 {
			t.Fatalf("unexpected cost total: %d", plan.costTotalSatang)
		}
		if plan.lines[0].CostSource != "snapshot" {
			t.Fatalf("unexpected cost source: %s", plan.lines[0].CostSource)
		}
	})

	t.Run("a manual cost override freezes the typed cost per line", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":2,"unit_cost_satang":90000}]}`
		request, _ := orderRequest(t, body)
		plan, _, planErr := buildOrderPlan(request, testCatalog())
		if planErr != nil {
			t.Fatalf("unexpected error: %v", planErr)
		}
		if plan.lines[0].UnitCostSatang != 90000 {
			t.Fatalf("unexpected unit cost: %d", plan.lines[0].UnitCostSatang)
		}
		if plan.lines[0].LineCostSatang != 180000 {
			t.Fatalf("unexpected line cost: %d", plan.lines[0].LineCostSatang)
		}
		if plan.costTotalSatang != 180000 {
			t.Fatalf("unexpected cost total: %d", plan.costTotalSatang)
		}
		if plan.lines[0].CostSource != "manual" {
			t.Fatalf("unexpected cost source: %s", plan.lines[0].CostSource)
		}
		// The catalogue price still wins for revenue; only cost changed.
		if plan.bargainedTotalSatang != 380000 {
			t.Fatalf("unexpected bargained total: %d", plan.bargainedTotalSatang)
		}
	})

	t.Run("a zero cost override is a real manual cost", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":1,"unit_cost_satang":0}]}`
		request, _ := orderRequest(t, body)
		plan, _, planErr := buildOrderPlan(request, testCatalog())
		if planErr != nil {
			t.Fatalf("unexpected error: %v", planErr)
		}
		if plan.lines[0].UnitCostSatang != 0 || plan.lines[0].CostSource != "manual" {
			t.Fatalf("unexpected line: %+v", plan.lines[0])
		}
	})

	t.Run("a price under cost is accepted but flagged", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":1,"unit_price_satang":100000}]}`
		request, _ := orderRequest(t, body)
		plan, _, planErr := buildOrderPlan(request, testCatalog())
		if planErr != nil {
			t.Fatalf("unexpected error: %v", planErr)
		}
		if !plan.belowCost {
			t.Fatal("expected below_cost")
		}
		if plan.bargainedTotalSatang != 100000 {
			t.Fatalf("unexpected total: %d", plan.bargainedTotalSatang)
		}
	})

	t.Run("a price equal to cost is not below cost", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":1,"unit_price_satang":144000}]}`
		request, _ := orderRequest(t, body)
		plan, _, planErr := buildOrderPlan(request, testCatalog())
		if planErr != nil {
			t.Fatalf("unexpected error: %v", planErr)
		}
		if plan.belowCost {
			t.Fatal("a price equal to cost is not below cost")
		}
	})

	t.Run("a free catalogue product is not below cost", func(t *testing.T) {
		request, _ := orderRequest(t, `{"customer_id":18,"items":[{"product_id":53,"qty":1}]}`)
		plan, _, planErr := buildOrderPlan(request, testCatalog())
		if planErr != nil {
			t.Fatalf("unexpected error: %v", planErr)
		}
		if plan.belowCost || plan.bargainedTotalSatang != 0 {
			t.Fatalf("unexpected plan: %+v", plan)
		}
	})

	t.Run("the discount comes off the subtotal", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":2}],"discount_satang":30000}`
		request, _ := orderRequest(t, body)
		plan, _, planErr := buildOrderPlan(request, testCatalog())
		if planErr != nil {
			t.Fatalf("unexpected error: %v", planErr)
		}
		if plan.itemsSubtotalSatang != 380000 {
			t.Fatalf("unexpected subtotal: %d", plan.itemsSubtotalSatang)
		}
		if plan.bargainedTotalSatang != 350000 {
			t.Fatalf("unexpected bargained total: %d", plan.bargainedTotalSatang)
		}
	})

	t.Run("a discount above the subtotal is rejected", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":1}],"discount_satang":190001}`
		request, _ := orderRequest(t, body)
		_, _, planErr := buildOrderPlan(request, testCatalog())
		if planErr == nil {
			t.Fatal("expected an error")
		}
		if planErr.code != apiCodeInvalidField {
			t.Fatalf("expected %s, got %s", apiCodeInvalidField, planErr.code)
		}
		if planErr.fields["discount_satang"] != "must not exceed the items subtotal" {
			t.Fatalf("unexpected fields: %v", planErr.fields)
		}
	})

	t.Run("a discount equal to the subtotal is allowed", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":1}],"discount_satang":190000}`
		request, _ := orderRequest(t, body)
		plan, _, planErr := buildOrderPlan(request, testCatalog())
		if planErr != nil {
			t.Fatalf("unexpected error: %v", planErr)
		}
		if plan.bargainedTotalSatang != 0 {
			t.Fatalf("unexpected bargained total: %d", plan.bargainedTotalSatang)
		}
	})

	t.Run("an unknown product is reported with its id", func(t *testing.T) {
		request, _ := orderRequest(t, `{"customer_id":18,"items":[{"product_id":999999,"qty":1}]}`)
		plan, missing, planErr := buildOrderPlan(request, testCatalog())
		if planErr != nil {
			t.Fatalf("unexpected error: %v", planErr)
		}
		if plan != nil {
			t.Fatal("expected no plan")
		}
		if missing != 999999 {
			t.Fatalf("unexpected missing product: %d", missing)
		}
	})

	t.Run("shipping and fees are carried through", func(t *testing.T) {
		body := `{"customer_id":18,"items":[{"product_id":52,"qty":1}],
            "shipping_paid_satang":5000,"shipping_actual_satang":6500,"fees_satang":1200}`
		request, _ := orderRequest(t, body)
		plan, _, planErr := buildOrderPlan(request, testCatalog())
		if planErr != nil {
			t.Fatalf("unexpected error: %v", planErr)
		}
		if plan.shippingPaidSatang != 5000 || plan.shippingActualSatang != 6500 || plan.feesSatang != 1200 {
			t.Fatalf("unexpected extras: %+v", plan)
		}
		if plan.bargainedTotalSatang != 190000 {
			t.Fatalf("shipping must not change the bargained total: %d", plan.bargainedTotalSatang)
		}
	})
}

func TestParseOrderSaleDate(t *testing.T) {
	loc := bangkokLocation()

	t.Run("a bare day is Bangkok midnight", func(t *testing.T) {
		field := optionalText{present: true, value: "2026-12-10"}
		saleDate, paramErr := parseOrderSaleDate(field, loc)
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		if got := saleDate.Format("2006-01-02T15:04:05-07:00"); got != "2026-12-10T00:00:00+07:00" {
			t.Fatalf("unexpected sale date: %s", got)
		}
	})

	t.Run("a timestamp keeps its time", func(t *testing.T) {
		field := optionalText{present: true, value: "2026-12-10T14:30:00+07:00"}
		saleDate, paramErr := parseOrderSaleDate(field, loc)
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		if got := saleDate.Format("15:04"); got != "14:30" {
			t.Fatalf("unexpected sale time: %s", got)
		}
	})

	t.Run("an absent day means now", func(t *testing.T) {
		saleDate, paramErr := parseOrderSaleDate(optionalText{}, loc)
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		if saleDate.IsZero() {
			t.Fatal("expected a timestamp")
		}
		if _, offset := saleDate.Zone(); offset != 7*60*60 {
			t.Fatalf("expected the Bangkok offset, got %d", offset)
		}
	})
}
