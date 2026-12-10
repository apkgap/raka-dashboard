package httpserver

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func decodeProductFields(t *testing.T, body string) (productFields, *requestError) {
	t.Helper()

	request := httptest.NewRequest(http.MethodPost, "/products", strings.NewReader(body))
	recorder := httptest.NewRecorder()
	return parseProductFields(recorder, request)
}

// TestParseProductFieldsStates pins the three states PATCH needs: an absent
// key, an explicit null and a value must stay distinguishable.
func TestParseProductFieldsStates(t *testing.T) {
	t.Run("empty object leaves every field untouched", func(t *testing.T) {
		fields, paramErr := decodeProductFields(t, `{}`)
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		if fields.SKU.present || fields.Name.present || fields.PriceSatang.present {
			t.Fatal("expected no field to be reported as present")
		}
	})

	t.Run("value", func(t *testing.T) {
		fields, paramErr := decodeProductFields(t, `{"sku":"ATK-A9","price_satang":0,"allow_oversell":true}`)
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		if !fields.SKU.present || fields.SKU.null || fields.SKU.value != "ATK-A9" {
			t.Fatalf("unexpected sku state: %+v", fields.SKU)
		}
		if !fields.PriceSatang.present || fields.PriceSatang.null || fields.PriceSatang.value != 0 {
			t.Fatalf("unexpected price state: %+v", fields.PriceSatang)
		}
		if !fields.AllowOversell.present || !fields.AllowOversell.value {
			t.Fatalf("unexpected allow_oversell state: %+v", fields.AllowOversell)
		}
		if fields.CostSatang.present {
			t.Fatal("cost_satang should stay absent")
		}
	})

	t.Run("null", func(t *testing.T) {
		fields, paramErr := decodeProductFields(t, `{"sku":null,"brand":null}`)
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		if !fields.SKU.present || !fields.SKU.null {
			t.Fatalf("expected sku to be present and null, got %+v", fields.SKU)
		}
		if !fields.Brand.present || !fields.Brand.null {
			t.Fatalf("expected brand to be present and null, got %+v", fields.Brand)
		}
	})

	t.Run("wrong json type is reported per field", func(t *testing.T) {
		fields, paramErr := decodeProductFields(t, `{"price_satang":"free","allow_oversell":"yes"}`)
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		if !fields.PriceSatang.invalid {
			t.Fatal("expected price_satang to be flagged invalid")
		}
		problems := fields.validate(false)
		if problems == nil {
			t.Fatal("expected validation problems")
		}
		if _, ok := problems.fields["price_satang"]; !ok {
			t.Fatalf("expected a price_satang problem, got %v", problems.fields)
		}
		if _, ok := problems.fields["allow_oversell"]; !ok {
			t.Fatalf("expected an allow_oversell problem, got %v", problems.fields)
		}
	})

	t.Run("unknown key is rejected", func(t *testing.T) {
		_, paramErr := decodeProductFields(t, `{"stock_qty":5}`)
		if paramErr == nil || paramErr.code != apiCodeInvalidJSON {
			t.Fatalf("expected %s, got %v", apiCodeInvalidJSON, paramErr)
		}
	})
}

// TestProductFieldsSKUNormalisation proves blank and null both clear the column
// so the API never writes an empty string into sku.
func TestProductFieldsSKUNormalisation(t *testing.T) {
	cases := []struct {
		name string
		body string
		want *string
	}{
		{name: "absent", body: `{}`, want: nil},
		{name: "null", body: `{"sku":null}`, want: nil},
		{name: "empty", body: `{"sku":""}`, want: nil},
		{name: "spaces", body: `{"sku":"   "}`, want: nil},
		{name: "tab and newline", body: `{"sku":"\t\n"}`, want: nil},
		{name: "padded", body: `{"sku":"  ATK-A9  "}`, want: stringPointer("ATK-A9")},
		{name: "plain", body: `{"sku":"atk-a9"}`, want: stringPointer("atk-a9")},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			fields, paramErr := decodeProductFields(t, tc.body)
			if paramErr != nil {
				t.Fatalf("unexpected error: %v", paramErr)
			}

			got := fields.SKU.trimmed()
			switch {
			case tc.want == nil && got != nil:
				t.Fatalf("expected NULL, got %q", *got)
			case tc.want != nil && got == nil:
				t.Fatalf("expected %q, got NULL", *tc.want)
			case tc.want != nil && *got != *tc.want:
				t.Fatalf("expected %q, got %q", *tc.want, *got)
			}

			// A blank sku is a clear, not a validation failure.
			if problems := fields.validate(false); problems != nil {
				if _, ok := problems.fields["sku"]; ok {
					t.Fatalf("blank sku should not be a field error: %v", problems.fields)
				}
			}
		})
	}
}

// TestProductFieldsValidateMoney keeps the BIGINT CHECK (>= 0) columns out of
// Postgres' hands.
func TestProductFieldsValidateMoney(t *testing.T) {
	cases := []struct {
		name     string
		body     string
		creating bool
		wantKeys []string
	}{
		{name: "defaults are fine", body: `{}`, creating: false},
		{name: "zero is fine", body: `{"price_satang":0,"cost_satang":0,"regular_price_satang":0}`},
		{name: "positive is fine", body: `{"price_satang":229000,"cost_satang":120000}`},
		{name: "negative price", body: `{"price_satang":-1}`, wantKeys: []string{"price_satang"}},
		{name: "negative cost", body: `{"cost_satang":-150}`, wantKeys: []string{"cost_satang"}},
		{name: "negative regular", body: `{"regular_price_satang":-1}`, wantKeys: []string{"regular_price_satang"}},
		{name: "fractional satang", body: `{"price_satang":1.5}`, wantKeys: []string{"price_satang"}},
		{name: "null money", body: `{"cost_satang":null}`, wantKeys: []string{"cost_satang"}},
		{name: "negative threshold", body: `{"low_stock_threshold":-2}`, wantKeys: []string{"low_stock_threshold"}},
		{name: "threshold above int32", body: `{"low_stock_threshold":2147483648}`, wantKeys: []string{"low_stock_threshold"}},
		{name: "several at once", body: `{"price_satang":-1,"cost_satang":-1}`, wantKeys: []string{"price_satang", "cost_satang"}},
		{name: "create requires name", body: `{}`, creating: true, wantKeys: []string{"name"}},
		{name: "blank name", body: `{"name":"  "}`, wantKeys: []string{"name"}},
		{name: "null name on patch", body: `{"name":null}`, wantKeys: []string{"name"}},
		{name: "bad status", body: `{"status":"draft"}`, wantKeys: []string{"status"}},
		{name: "archived status", body: `{"status":"archived"}`},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			fields, paramErr := decodeProductFields(t, tc.body)
			if paramErr != nil {
				t.Fatalf("unexpected error: %v", paramErr)
			}

			problems := fields.validate(tc.creating)
			if len(tc.wantKeys) == 0 {
				if problems != nil {
					t.Fatalf("unexpected field errors: %v", problems.fields)
				}
				return
			}
			if problems == nil {
				t.Fatalf("expected field errors for %v", tc.wantKeys)
			}
			for _, key := range tc.wantKeys {
				if _, ok := problems.fields[key]; !ok {
					t.Fatalf("expected a %s problem, got %v", key, problems.fields)
				}
			}
		})
	}
}

// TestWouldOversell pins the stock pre-check arithmetic.
func TestWouldOversell(t *testing.T) {
	cases := []struct {
		name          string
		stockQty      int32
		qtyDelta      int32
		allowOversell bool
		want          bool
	}{
		{name: "positive delta", stockQty: 5, qtyDelta: 5, want: false},
		{name: "down to zero", stockQty: 5, qtyDelta: -5, want: false},
		{name: "one below zero", stockQty: 5, qtyDelta: -6, want: true},
		{name: "empty shelf", stockQty: 0, qtyDelta: -1, want: true},
		{name: "already negative", stockQty: -2, qtyDelta: -1, want: true},
		{name: "oversell allowed", stockQty: 0, qtyDelta: -99, allowOversell: true, want: false},
		{name: "oversell allowed while negative", stockQty: -10, qtyDelta: 1, allowOversell: true, want: false},
		{name: "large delta", stockQty: 1, qtyDelta: -2147483647, want: true},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := wouldOversell(tc.stockQty, tc.qtyDelta, tc.allowOversell); got != tc.want {
				t.Fatalf("wouldOversell(%d, %d, %t) = %t, want %t",
					tc.stockQty, tc.qtyDelta, tc.allowOversell, got, tc.want)
			}
		})
	}
}

func TestParseStockAdjustment(t *testing.T) {
	cases := []struct {
		name     string
		body     string
		delta    int32
		reason   *string
		wantCode string
		wantKey  string
	}{
		{name: "decrease", body: `{"qty_delta":-2,"reason":"ตัดจำหน่ายของเสีย"}`, delta: -2, reason: stringPointer("ตัดจำหน่ายของเสีย")},
		{name: "increase", body: `{"qty_delta":5}`, delta: 5},
		{name: "blank reason", body: `{"qty_delta":1,"reason":"  "}`, delta: 1},
		{name: "null reason", body: `{"qty_delta":1,"reason":null}`, delta: 1},
		{name: "missing delta", body: `{}`, wantCode: apiCodeInvalidField, wantKey: "qty_delta"},
		{name: "zero delta", body: `{"qty_delta":0}`, wantCode: apiCodeInvalidField, wantKey: "qty_delta"},
		{name: "null delta", body: `{"qty_delta":null}`, wantCode: apiCodeInvalidField, wantKey: "qty_delta"},
		{name: "text delta", body: `{"qty_delta":"two"}`, wantCode: apiCodeInvalidField, wantKey: "qty_delta"},
		{name: "fractional delta", body: `{"qty_delta":1.5}`, wantCode: apiCodeInvalidField, wantKey: "qty_delta"},
		{name: "delta above int32", body: `{"qty_delta":2147483648}`, wantCode: apiCodeInvalidField, wantKey: "qty_delta"},
		{name: "reason not a string", body: `{"qty_delta":1,"reason":5}`, wantCode: apiCodeInvalidField, wantKey: "reason"},
		{name: "broken json", body: `{`, wantCode: apiCodeInvalidJSON},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodPost, "/products/1/stock", strings.NewReader(tc.body))
			recorder := httptest.NewRecorder()

			delta, reason, paramErr := parseStockAdjustment(recorder, request)

			if tc.wantCode != "" {
				if paramErr == nil || paramErr.code != tc.wantCode {
					t.Fatalf("expected %s, got %v", tc.wantCode, paramErr)
				}
				if tc.wantKey != "" {
					if _, ok := paramErr.fields[tc.wantKey]; !ok {
						t.Fatalf("expected a %s field error, got %v", tc.wantKey, paramErr.fields)
					}
				}
				return
			}

			if paramErr != nil {
				t.Fatalf("unexpected error: %v", paramErr)
			}
			if delta != tc.delta {
				t.Fatalf("expected delta %d, got %d", tc.delta, delta)
			}
			switch {
			case tc.reason == nil && reason != nil:
				t.Fatalf("expected a NULL reason, got %q", *reason)
			case tc.reason != nil && reason == nil:
				t.Fatalf("expected reason %q, got NULL", *tc.reason)
			case tc.reason != nil && *reason != *tc.reason:
				t.Fatalf("expected reason %q, got %q", *tc.reason, *reason)
			}
		})
	}
}

func TestParseProductListParams(t *testing.T) {
	cases := []struct {
		name     string
		rawQuery string
		sort     string
		status   string
		stock    string
		wantCode string
	}{
		{name: "defaults", rawQuery: "", sort: "name"},
		{name: "revenue", rawQuery: "sort=revenue", sort: "revenue"},
		{name: "stock ascending", rawQuery: "sort=stock", sort: "stock"},
		{name: "unknown sort", rawQuery: "sort=price", wantCode: apiCodeInvalidCode},
		{name: "archived", rawQuery: "status=archived", sort: "name", status: "archived"},
		{name: "unknown status", rawQuery: "status=deleted", wantCode: apiCodeInvalidCode},
		{name: "low stock", rawQuery: "stock=low", sort: "name", stock: "low"},
		{name: "out of stock", rawQuery: "stock=out", sort: "name", stock: "out"},
		{name: "unknown stock", rawQuery: "stock=none", wantCode: apiCodeInvalidCode},
		{name: "bad limit", rawQuery: "limit=1000", wantCode: apiCodeInvalidPagination},
		{name: "all filters", rawQuery: "query=atk&status=active&category=เมาส์&brand=ATK&stock=low&sort=revenue&page=2&limit=10", sort: "revenue", status: "active", stock: "low"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodGet, "/products?"+tc.rawQuery, nil)
			params, paramErr := parseProductListParams(request)

			if tc.wantCode != "" {
				if paramErr == nil || paramErr.code != tc.wantCode {
					t.Fatalf("expected %s, got %v", tc.wantCode, paramErr)
				}
				return
			}
			if paramErr != nil {
				t.Fatalf("unexpected error: %v", paramErr)
			}
			if params.sort != tc.sort || params.status != tc.status || params.stock != tc.stock {
				t.Fatalf("unexpected params: %+v", params)
			}
		})
	}
}

// TestWriteRequestErrorKeepsFields proves the invalid_field envelope carries
// the fields map the contract specifies.
func TestWriteRequestErrorKeepsFields(t *testing.T) {
	recorder := httptest.NewRecorder()
	writeRequestError(recorder, &requestError{
		code:    apiCodeInvalidField,
		message: "one or more fields are invalid",
		fields:  map[string]string{"qty_delta": "must be a non-zero integer"},
	})

	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", recorder.Code)
	}
	body := recorder.Body.String()
	if !strings.Contains(body, `"code":"invalid_field"`) {
		t.Fatalf("expected invalid_field code, got %s", body)
	}
	if !strings.Contains(body, `"qty_delta":"must be a non-zero integer"`) {
		t.Fatalf("expected the fields map, got %s", body)
	}
}

func stringPointer(value string) *string {
	return &value
}
