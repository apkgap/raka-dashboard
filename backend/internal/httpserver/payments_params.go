package httpserver

import (
	"net/http"
	"net/url"
	"strings"
	"time"
)

// payments.method CHECK values. The ledger filter and the column share one
// value space, so an unknown code is a client error rather than an empty page.
// The rail behind a payment (kbank, scb, ...) is payment_method_code and is
// reported per row, not filtered on.
var paymentMethodCodes = []string{"cash", "transfer", "deposit", "installment", "legacy", "other"}

// payments.direction CHECK values.
var (
	paymentDirectionCodes = []string{"in", "out"}
	paymentSortOrders     = []string{"paid_at", "order_no", "customer", "direction", "method", "amount"}
)

// paymentFilter is the read filter shared by GET /payments and
// GET /payments/summary: an optional Bangkok-day window on paid_at plus the two
// optional codes.
type paymentFilter struct {
	window    dateRange
	method    string
	direction string
}

type paymentListParams struct {
	paymentFilter
	sort  string
	dir   string
	page  int
	limit int
}

func parsePaymentFilter(values url.Values, loc *time.Location) (paymentFilter, *requestError) {
	var filter paymentFilter

	var err *requestError
	if filter.window, err = parseDateRange(values, loc); err != nil {
		return filter, err
	}
	if filter.method, err = codeParameter(values, "method", paymentMethodCodes); err != nil {
		return filter, err
	}
	if filter.direction, err = codeParameter(values, "direction", paymentDirectionCodes); err != nil {
		return filter, err
	}
	return filter, nil
}

func parsePaymentListParams(r *http.Request, loc *time.Location) (paymentListParams, *requestError) {
	params := paymentListParams{sort: "paid_at"}

	filter, err := parsePaymentFilter(r.URL.Query(), loc)
	if err != nil {
		return params, err
	}
	params.paymentFilter = filter
	if sort := strings.TrimSpace(r.URL.Query().Get("sort")); sort != "" {
		if !containsCode(paymentSortOrders, sort) {
			return params, invalidCode("sort", paymentSortOrders)
		}
		params.sort = sort
	}
	if params.dir, err = parseSortDir(r.URL.Query()); err != nil {
		return params, err
	}

	if params.page, params.limit, err = paginationParameters(r); err != nil {
		return params, err
	}
	return params, nil
}

// parsePaymentSummaryParams reads the from/to window of the summary. The summary
// is one row, so it has no pagination and no code filters.
func parsePaymentSummaryParams(r *http.Request, loc *time.Location) (dateRange, *requestError) {
	return parseDateRange(r.URL.Query(), loc)
}
