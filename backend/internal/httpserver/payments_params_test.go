package httpserver

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

// paymentRequest builds a GET request the filter parsers can read.
func paymentRequest(target string) *http.Request {
	return httptest.NewRequest(http.MethodGet, target, nil)
}

// TestParsePaymentListParams pins the ledger filter: an optional Bangkok-day
// window on paid_at plus the two optional codes, and the shared pager bounds.
func TestParsePaymentListParams(t *testing.T) {
	loc := bangkokLocation()

	t.Run("no parameters means newest first with the default page", func(t *testing.T) {
		params, paramErr := parsePaymentListParams(paymentRequest("/payments"), loc)
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		if params.page != 1 || params.limit != 25 {
			t.Fatalf("unexpected pager: page %d limit %d", params.page, params.limit)
		}
		if params.method != "" || params.direction != "" {
			t.Fatalf("unexpected codes: %+v", params.paymentFilter)
		}
		if params.window.from != nil || params.window.to != nil {
			t.Fatal("expected no window")
		}
	})

	t.Run("window is a Bangkok calendar day", func(t *testing.T) {
		params, paramErr := parsePaymentListParams(
			paymentRequest("/payments?from=2026-02-01&to=2026-02-28"), loc)
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		if params.window.from == nil || params.window.to == nil {
			t.Fatal("expected both bounds")
		}
		if got := params.window.from.Format(time.RFC3339); got != "2026-02-01T00:00:00+07:00" {
			t.Fatalf("from is not Bangkok midnight: %s", got)
		}
		if got := params.window.to.Format(time.RFC3339); got != "2026-02-28T00:00:00+07:00" {
			t.Fatalf("to is not Bangkok midnight: %s", got)
		}
	})

	t.Run("codes are validated against the column value spaces", func(t *testing.T) {
		params, paramErr := parsePaymentListParams(
			paymentRequest("/payments?method=transfer&direction=out&page=2&limit=100"), loc)
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		if params.method != "transfer" || params.direction != "out" {
			t.Fatalf("unexpected codes: %+v", params.paymentFilter)
		}
		if params.page != 2 || params.limit != 100 {
			t.Fatalf("unexpected pager: page %d limit %d", params.page, params.limit)
		}
	})

	t.Run("unknown method is a client error", func(t *testing.T) {
		_, paramErr := parsePaymentListParams(paymentRequest("/payments?method=kbank"), loc)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.code != apiCodeInvalidCode {
			t.Fatalf("expected %s, got %s", apiCodeInvalidCode, paramErr.code)
		}
	})

	t.Run("unknown direction is a client error", func(t *testing.T) {
		_, paramErr := parsePaymentListParams(paymentRequest("/payments?direction=sideways"), loc)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.code != apiCodeInvalidCode {
			t.Fatalf("expected %s, got %s", apiCodeInvalidCode, paramErr.code)
		}
	})

	t.Run("a bad day is an invalid range", func(t *testing.T) {
		_, paramErr := parsePaymentListParams(paymentRequest("/payments?from=02/01/2026"), loc)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.code != apiCodeInvalidRange {
			t.Fatalf("expected %s, got %s", apiCodeInvalidRange, paramErr.code)
		}
	})

	t.Run("to before from is an invalid range", func(t *testing.T) {
		_, paramErr := parsePaymentListParams(
			paymentRequest("/payments?from=2026-02-10&to=2026-02-01"), loc)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.code != apiCodeInvalidRange {
			t.Fatalf("expected %s, got %s", apiCodeInvalidRange, paramErr.code)
		}
	})

	t.Run("limit above the shared ceiling is an invalid pagination", func(t *testing.T) {
		_, paramErr := parsePaymentListParams(paymentRequest("/payments?limit=1000"), loc)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.code != apiCodeInvalidPagination {
			t.Fatalf("expected %s, got %s", apiCodeInvalidPagination, paramErr.code)
		}
	})
}

func TestParsePaymentSummaryParams(t *testing.T) {
	loc := bangkokLocation()

	t.Run("window only", func(t *testing.T) {
		window, paramErr := parsePaymentSummaryParams(
			paymentRequest("/payments/summary?from=2026-02-01&to=2026-02-28"), loc)
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		if window.from == nil || window.to == nil {
			t.Fatal("expected both bounds")
		}
	})

	t.Run("empty window", func(t *testing.T) {
		window, paramErr := parsePaymentSummaryParams(paymentRequest("/payments/summary"), loc)
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		if window.from != nil || window.to != nil {
			t.Fatal("expected no bounds")
		}
	})

	t.Run("a bad day is an invalid range", func(t *testing.T) {
		_, paramErr := parsePaymentSummaryParams(paymentRequest("/payments/summary?to=yesterday"), loc)
		if paramErr == nil {
			t.Fatal("expected an error")
		}
		if paramErr.code != apiCodeInvalidRange {
			t.Fatalf("expected %s, got %s", apiCodeInvalidRange, paramErr.code)
		}
	})
}
