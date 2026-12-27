package httpserver

import (
	"encoding/json"
	"math"
	"net/http"
	"strconv"
	"strings"
)

// Client error codes for the products surface. The set is fixed by
// docs/api-contract.md.
const (
	apiCodeProductNotFound   = "product_not_found"
	apiCodeSKUTaken          = "sku_taken"
	apiCodeInvalidField      = "invalid_field"
	apiCodeInsufficientStock = "insufficient_stock"
)

// products.status CHECK and the list filters, in contract order.
var (
	productStatusCodes  = []string{"active", "archived"}
	productStockFilters = []string{"low", "out"}
	productSortOrders   = []string{"name", "brand", "price", "cost", "stock", "sold", "revenue", "status"}
)

type productListParams struct {
	query    string
	status   string
	category string
	brand    string
	stock    string
	sort     string
	dir      string
	page     int
	limit    int
}

func parseProductListParams(r *http.Request) (productListParams, *requestError) {
	values := r.URL.Query()
	params := productListParams{
		query:    strings.TrimSpace(values.Get("query")),
		category: strings.TrimSpace(values.Get("category")),
		brand:    strings.TrimSpace(values.Get("brand")),
		sort:     "name",
	}

	var err *requestError
	if params.status, err = codeParameter(values, "status", productStatusCodes); err != nil {
		return params, err
	}
	if params.stock, err = codeParameter(values, "stock", productStockFilters); err != nil {
		return params, err
	}
	if sort := strings.TrimSpace(values.Get("sort")); sort != "" {
		if !containsCode(productSortOrders, sort) {
			return params, invalidCode("sort", productSortOrders)
		}
		params.sort = sort
	}
	if params.dir, err = parseSortDir(values); err != nil {
		return params, err
	}
	if params.page, params.limit, err = paginationParameters(r); err != nil {
		return params, err
	}

	return params, nil
}

// ---------------------------------------------------------------------------
// Three-state JSON fields
// ---------------------------------------------------------------------------
//
// POST defaults absent fields, PATCH must leave them alone, and both must tell
// an explicit null apart from an absent key. These types keep that state and
// swallow type mismatches so validation can report invalid_field per key
// instead of failing the whole body with invalid_json.

type optionalText struct {
	present bool
	null    bool
	invalid bool
	value   string
}

func (o *optionalText) UnmarshalJSON(data []byte) error {
	o.present = true
	if string(data) == "null" {
		o.null = true
		return nil
	}
	if err := json.Unmarshal(data, &o.value); err != nil {
		o.invalid = true
		o.value = ""
	}
	return nil
}

// trimmed normalises an optional text column: absent, null and blank all mean
// NULL so the API never stores an empty string in a nullable column.
func (o optionalText) trimmed() *string {
	value := strings.TrimSpace(o.value)
	if value == "" {
		return nil
	}
	return &value
}

type optionalInt struct {
	present bool
	null    bool
	invalid bool
	value   int64
}

func (o *optionalInt) UnmarshalJSON(data []byte) error {
	o.present = true
	if string(data) == "null" {
		o.null = true
		return nil
	}
	parsed, err := strconv.ParseInt(string(data), 10, 64)
	if err != nil {
		o.invalid = true
		return nil
	}
	o.value = parsed
	return nil
}

func (o optionalInt) orZero() int64 {
	if o.present && !o.null && !o.invalid {
		return o.value
	}
	return 0
}

type optionalBool struct {
	present bool
	null    bool
	invalid bool
	value   bool
}

func (o *optionalBool) UnmarshalJSON(data []byte) error {
	o.present = true
	switch string(data) {
	case "null":
		o.null = true
	case "true":
		o.value = true
	case "false":
		o.value = false
	default:
		o.invalid = true
	}
	return nil
}

// ---------------------------------------------------------------------------
// Write body
// ---------------------------------------------------------------------------

// productFields is the writable field set shared by POST /products and
// PATCH /products/{id}. type is never writable: the API only creates simple
// products.
type productFields struct {
	Name               optionalText `json:"name"`
	SKU                optionalText `json:"sku"`
	Brand              optionalText `json:"brand"`
	Model              optionalText `json:"model"`
	Category           optionalText `json:"category"`
	PriceSatang        optionalInt  `json:"price_satang"`
	CostSatang         optionalInt  `json:"cost_satang"`
	RegularPriceSatang optionalInt  `json:"regular_price_satang"`
	LowStockThreshold  optionalInt  `json:"low_stock_threshold"`
	AllowOversell      optionalBool `json:"allow_oversell"`
	Status             optionalText `json:"status"`
}

// invalidFields is the fields map of an invalid_field 400.
type invalidFields struct {
	fields map[string]string
}

func newInvalidFields() *invalidFields {
	return &invalidFields{fields: make(map[string]string)}
}

func (e *invalidFields) add(key, message string) {
	e.fields[key] = message
}

func (e *invalidFields) any() bool {
	return len(e.fields) > 0
}

// validate enforces the column CHECKs up front so Postgres never has to reject
// a row. creating adds the required-field rules of POST.
func (f productFields) validate(creating bool) *invalidFields {
	problems := newInvalidFields()

	switch {
	case !f.Name.present:
		if creating {
			problems.add("name", "is required")
		}
	case f.Name.invalid:
		problems.add("name", "must be a string")
	case f.Name.null:
		problems.add("name", "cannot be null")
	case strings.TrimSpace(f.Name.value) == "":
		problems.add("name", "must not be blank")
	}

	for _, field := range []struct {
		key   string
		value optionalText
	}{
		{"sku", f.SKU},
		{"brand", f.Brand},
		{"model", f.Model},
		{"category", f.Category},
	} {
		if field.value.invalid {
			problems.add(field.key, "must be a string")
		}
	}

	if f.Status.invalid || f.Status.null {
		problems.add("status", "must be one of: "+strings.Join(productStatusCodes, ", "))
	} else if f.Status.present && !containsCode(productStatusCodes, f.Status.value) {
		problems.add("status", "must be one of: "+strings.Join(productStatusCodes, ", "))
	}

	// Every money column is BIGINT satang with CHECK >= 0.
	for _, field := range []struct {
		key   string
		value optionalInt
	}{
		{"price_satang", f.PriceSatang},
		{"cost_satang", f.CostSatang},
		{"regular_price_satang", f.RegularPriceSatang},
	} {
		if !field.value.present {
			continue
		}
		switch {
		case field.value.invalid:
			problems.add(field.key, "must be an integer number of satang")
		case field.value.null:
			problems.add(field.key, "cannot be null")
		case field.value.value < 0:
			problems.add(field.key, "must be zero or greater")
		}
	}

	// low_stock_threshold is an INTEGER with CHECK >= 0.
	if f.LowStockThreshold.present {
		switch {
		case f.LowStockThreshold.invalid:
			problems.add("low_stock_threshold", "must be an integer")
		case f.LowStockThreshold.null:
			problems.add("low_stock_threshold", "cannot be null")
		case f.LowStockThreshold.value < 0:
			problems.add("low_stock_threshold", "must be zero or greater")
		case f.LowStockThreshold.value > math.MaxInt32:
			problems.add("low_stock_threshold", "must be "+strconv.Itoa(math.MaxInt32)+" or less")
		}
	}

	if f.AllowOversell.invalid {
		problems.add("allow_oversell", "must be true or false")
	} else if f.AllowOversell.null {
		problems.add("allow_oversell", "cannot be null")
	}

	if !problems.any() {
		return nil
	}
	return problems
}

func parseProductFields(w http.ResponseWriter, r *http.Request) (productFields, *requestError) {
	var fields productFields
	if err := decodeJSON(w, r, &fields); err != nil {
		return fields, &requestError{
			code:    apiCodeInvalidJSON,
			message: "request body must be a JSON object of product fields",
		}
	}
	return fields, nil
}

// ---------------------------------------------------------------------------
// Stock body
// ---------------------------------------------------------------------------

type stockAdjustmentRequest struct {
	QtyDelta optionalInt  `json:"qty_delta"`
	Reason   optionalText `json:"reason"`
}

// parseStockAdjustment returns the validated delta plus the normalised reason
// (nil when absent, null or blank).
func parseStockAdjustment(w http.ResponseWriter, r *http.Request) (int32, *string, *requestError) {
	var request stockAdjustmentRequest
	if err := decodeJSON(w, r, &request); err != nil {
		return 0, nil, &requestError{
			code:    apiCodeInvalidJSON,
			message: "request body must be a JSON object with qty_delta",
		}
	}

	problems := newInvalidFields()
	delta := request.QtyDelta
	switch {
	case !delta.present:
		problems.add("qty_delta", "is required")
	case delta.invalid:
		problems.add("qty_delta", "must be an integer")
	case delta.null:
		problems.add("qty_delta", "cannot be null")
	case delta.value == 0:
		problems.add("qty_delta", "must be a non-zero integer")
	case delta.value > math.MaxInt32 || delta.value < -math.MaxInt32:
		problems.add("qty_delta", "must be between -"+strconv.Itoa(math.MaxInt32)+" and "+strconv.Itoa(math.MaxInt32))
	}
	if request.Reason.invalid {
		problems.add("reason", "must be a string")
	}

	if problems.any() {
		return 0, nil, &requestError{
			code:    apiCodeInvalidField,
			message: "one or more fields are invalid",
			fields:  problems.fields,
		}
	}

	return int32(delta.value), request.Reason.trimmed(), nil
}
