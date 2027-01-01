package httpserver

import (
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// Client error codes for the CRM / back-office surface. The set is fixed by
// docs/api-contract.md; new codes must be added there first.
const (
	apiCodeInvalidCode       = "invalid_code"
	apiCodeInvalidPagination = "invalid_pagination"
	apiCodeInvalidRange      = "invalid_range"
	apiCodeInvalidJSON       = "invalid_json"
	apiCodeCustomerNotFound  = "customer_not_found"
	apiCodeOrderNotFound     = "order_not_found"
	apiCodeMergeHasOrders    = "merge_has_orders"
	apiCodeMergeSameCustomer = "merge_same_customer"
)

// requestError is a client mistake found while reading the request, before any
// query runs. Handlers turn it straight into a 400 with its code. fields is set
// only by the invalid_field family, which reports per-key problems.
type requestError struct {
	code    string
	message string
	fields  map[string]string
}

func (e *requestError) Error() string { return e.message }

func invalidCode(key string, allowed []string) *requestError {
	return &requestError{
		code:    apiCodeInvalidCode,
		message: key + " must be one of: " + strings.Join(allowed, ", "),
	}
}

// Dimension codes seeded by migrations/007_seed_dimensions.sql. Filters accept
// codes, so an unknown code is a client error rather than an empty result.
var (
	gradeCodes           = []string{"A", "B", "C", "D", "E", "F"}
	customerTypeCodes    = []string{"casual", "repeat", "reseller", "inquiry"}
	deliveryChannelCodes = []string{"parcel", "mess", "pickup", "admin_group", "own_delivery", "raka", "other"}
	salesSourceCodes     = []string{"e2ee", "raka_sales_record", "raka_preorder", "fb_chat", "fb_group", "user_reported"}
	dispositionTypeCodes = []string{
		"refund", "partial_cancel", "deposit_unclear", "out_of_stock", "unpaid", "inquiry",
		"bargain_failed", "blocked", "forward_group", "seller_as_buyer", "used_goods",
		"admin_chat", "personal_chat",
	}
	orderStatusCodes     = []string{"pending", "paid", "shipped", "refunded", "cancelled"}
	customerSortOrders   = []string{"revenue", "orders", "recent", "name", "overall_grade", "price_grade", "talk_grade", "urgency_grade"}
	orderSortOrders      = []string{"order_no", "date", "customer", "overall_grade", "price_grade", "talk_grade", "urgency_grade", "qty", "revenue", "profit", "status"}
	dispositionSortOrder = []string{"date", "chat_name", "customer", "type", "amount"}
	sortDirections       = []string{"asc", "desc"}
)

func parseSortDir(values url.Values) (string, *requestError) {
	dir := strings.ToLower(strings.TrimSpace(values.Get("dir")))
	if dir == "" {
		return "", nil
	}
	if !containsCode(sortDirections, dir) {
		return "", invalidCode("dir", sortDirections)
	}
	return dir, nil
}

func sqlDir(dir, fallback string) string {
	if dir == "asc" {
		return "ASC"
	}
	if dir == "desc" {
		return "DESC"
	}
	return fallback
}

func containsCode(allowed []string, code string) bool {
	for _, candidate := range allowed {
		if candidate == code {
			return true
		}
	}
	return false
}

// codeParameter reads an optional code filter and validates it against allowed.
// An absent parameter is not an error and yields "".
func codeParameter(values url.Values, key string, allowed []string) (string, *requestError) {
	code := strings.TrimSpace(values.Get(key))
	if code == "" {
		return "", nil
	}
	if !containsCode(allowed, code) {
		return "", invalidCode(key, allowed)
	}
	return code, nil
}

// dateRange is an optional inclusive from/to window of Bangkok calendar days.
type dateRange struct {
	from *time.Time
	to   *time.Time
}

func parseDateRange(values url.Values, loc *time.Location) (dateRange, *requestError) {
	var window dateRange

	if raw := strings.TrimSpace(values.Get("from")); raw != "" {
		parsed, err := time.ParseInLocation("2006-01-02", raw, loc)
		if err != nil {
			return window, &requestError{code: apiCodeInvalidRange, message: "from must be YYYY-MM-DD"}
		}
		window.from = &parsed
	}

	if raw := strings.TrimSpace(values.Get("to")); raw != "" {
		parsed, err := time.ParseInLocation("2006-01-02", raw, loc)
		if err != nil {
			return window, &requestError{code: apiCodeInvalidRange, message: "to must be YYYY-MM-DD"}
		}
		window.to = &parsed
	}

	if window.from != nil && window.to != nil && window.to.Before(*window.from) {
		return window, &requestError{code: apiCodeInvalidRange, message: "to must be on or after from"}
	}

	return window, nil
}

// bounds renders the window as nullable YYYY-MM-DD query arguments. The SQL
// treats a NULL bound as "no limit", so one statement serves both cases.
func (w dateRange) bounds() (any, any) {
	var from, to any
	if w.from != nil {
		from = w.from.Format("2006-01-02")
	}
	if w.to != nil {
		to = w.to.Format("2006-01-02")
	}
	return from, to
}

// paginationParameters reuses the workbook pager bounds: page 1..10000,
// limit 1..100.
func paginationParameters(r *http.Request) (int, int, *requestError) {
	page, pageOK := workbookPageParameter(r, "page", 1, 10000)
	limit, limitOK := workbookPageParameter(r, "limit", 25, 100)
	if !pageOK || !limitOK {
		return 0, 0, &requestError{
			code:    apiCodeInvalidPagination,
			message: "page must be 1-10000 and limit must be 1-100",
		}
	}
	return page, limit, nil
}

type customerListParams struct {
	query        string
	priceGrade   string
	talkGrade    string
	urgencyGrade string
	customerType string
	channel      string
	createdByAI  *bool
	sort         string
	dir          string
	page         int
	limit        int
}

func parseCustomerListParams(r *http.Request) (customerListParams, *requestError) {
	values := r.URL.Query()
	params := customerListParams{
		query: strings.TrimSpace(values.Get("query")),
		sort:  "revenue",
	}

	var err *requestError
	if params.priceGrade, err = codeParameter(values, "price_grade", gradeCodes); err != nil {
		return params, err
	}
	if params.talkGrade, err = codeParameter(values, "talk_grade", gradeCodes); err != nil {
		return params, err
	}
	if params.urgencyGrade, err = codeParameter(values, "urgency_grade", gradeCodes); err != nil {
		return params, err
	}
	if params.customerType, err = codeParameter(values, "type", customerTypeCodes); err != nil {
		return params, err
	}
	if params.channel, err = codeParameter(values, "channel", deliveryChannelCodes); err != nil {
		return params, err
	}
	if raw := strings.ToLower(strings.TrimSpace(values.Get("created_by_ai"))); raw == "true" || raw == "false" {
		b := raw == "true"
		params.createdByAI = &b
	}
	if sort := strings.TrimSpace(values.Get("sort")); sort != "" {
		if !containsCode(customerSortOrders, sort) {
			return params, invalidCode("sort", customerSortOrders)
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

type orderListParams struct {
	query        string
	window       dateRange
	priceGrade   string
	talkGrade    string
	urgencyGrade string
	channel      string
	source       string
	status       string
	createdByAI  *bool
	sort         string
	dir          string
	page         int
	limit        int
}

func parseOrderListParams(r *http.Request, loc *time.Location) (orderListParams, *requestError) {
	values := r.URL.Query()
	params := orderListParams{query: strings.TrimSpace(values.Get("query")), sort: "date"}

	var err *requestError
	if params.window, err = parseDateRange(values, loc); err != nil {
		return params, err
	}
	if params.priceGrade, err = codeParameter(values, "price_grade", gradeCodes); err != nil {
		return params, err
	}
	if params.talkGrade, err = codeParameter(values, "talk_grade", gradeCodes); err != nil {
		return params, err
	}
	if params.urgencyGrade, err = codeParameter(values, "urgency_grade", gradeCodes); err != nil {
		return params, err
	}
	if params.channel, err = codeParameter(values, "channel", deliveryChannelCodes); err != nil {
		return params, err
	}
	if raw := strings.ToLower(strings.TrimSpace(values.Get("created_by_ai"))); raw == "true" || raw == "false" {
		b := raw == "true"
		params.createdByAI = &b
	}
	if params.source, err = codeParameter(values, "source", salesSourceCodes); err != nil {
		return params, err
	}
	if params.status, err = codeParameter(values, "status", orderStatusCodes); err != nil {
		return params, err
	}
	if raw := strings.ToLower(strings.TrimSpace(values.Get("created_by_ai"))); raw == "true" || raw == "false" {
		b := raw == "true"
		params.createdByAI = &b
	}
	if sort := strings.TrimSpace(values.Get("sort")); sort != "" {
		if !containsCode(orderSortOrders, sort) {
			return params, invalidCode("sort", orderSortOrders)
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

type dispositionListParams struct {
	dispositionType string
	window          dateRange
	sort            string
	dir             string
	page            int
	limit           int
}

func parseDispositionListParams(r *http.Request, loc *time.Location) (dispositionListParams, *requestError) {
	values := r.URL.Query()
	params := dispositionListParams{sort: "date"}

	var err *requestError
	if params.dispositionType, err = codeParameter(values, "type", dispositionTypeCodes); err != nil {
		return params, err
	}
	if params.window, err = parseDateRange(values, loc); err != nil {
		return params, err
	}
	if sort := strings.TrimSpace(values.Get("sort")); sort != "" {
		if !containsCode(dispositionSortOrder, sort) {
			return params, invalidCode("sort", dispositionSortOrder)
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

// optionalCode distinguishes three states of a JSON field: absent (leave the
// column alone), null (clear the column) and a code (set the column).
type optionalCode struct {
	set   bool
	valid bool
	value string
}

func (o *optionalCode) UnmarshalJSON(data []byte) error {
	o.set = true

	if string(data) == "null" {
		o.valid = false
		o.value = ""
		return nil
	}

	var code string
	if err := json.Unmarshal(data, &code); err != nil {
		return err
	}
	o.valid = true
	o.value = strings.TrimSpace(code)
	return nil
}

// traitField names one condition: the request key, the customers column and the
// dimension table the code resolves against.
type traitField struct {
	key       string
	column    string
	dimension string
	value     optionalCode
}

type traitsPatch struct {
	Gender           optionalCode `json:"gender_code"`
	PriceGrade       optionalCode `json:"price_grade_code"`
	UrgencyGrade     optionalCode `json:"urgency_grade_code"`
	TalkGrade        optionalCode `json:"talk_grade_code"`
	CustomerType     optionalCode `json:"customer_type_code"`
	Relationship     optionalCode `json:"relationship_code"`
	PreferredChannel optionalCode `json:"preferred_channel_code"`
	PreferredPayment optionalCode `json:"preferred_payment_code"`
}

func (p traitsPatch) fields() []traitField {
	return []traitField{
		{key: "gender_code", column: "gender_id", dimension: "genders", value: p.Gender},
		{key: "price_grade_code", column: "price_grade_id", dimension: "price_grades", value: p.PriceGrade},
		{key: "urgency_grade_code", column: "urgency_grade_id", dimension: "urgency_grades", value: p.UrgencyGrade},
		{key: "talk_grade_code", column: "talk_grade_id", dimension: "talk_grades", value: p.TalkGrade},
		{key: "customer_type_code", column: "customer_type_id", dimension: "customer_types", value: p.CustomerType},
		{key: "relationship_code", column: "relationship_id", dimension: "relationship_types", value: p.Relationship},
		{key: "preferred_channel_code", column: "preferred_channel_id", dimension: "delivery_channels", value: p.PreferredChannel},
		{key: "preferred_payment_code", column: "preferred_payment_method_id", dimension: "payment_methods", value: p.PreferredPayment},
	}
}

func (p traitsPatch) provided() bool {
	for _, field := range p.fields() {
		if field.value.set {
			return true
		}
	}
	return false
}

func parseTraitsPatch(w http.ResponseWriter, r *http.Request) (traitsPatch, *requestError) {
	var patch traitsPatch
	if err := decodeJSON(w, r, &patch); err != nil {
		return patch, &requestError{
			code:    apiCodeInvalidJSON,
			message: "request body must be a JSON object of trait codes",
		}
	}
	if !patch.provided() {
		return patch, &requestError{
			code:    apiCodeInvalidCode,
			message: "at least one trait code is required",
		}
	}
	return patch, nil
}

type mergeRequest struct {
	FromID int64 `json:"from_id"`
	ToID   int64 `json:"to_id"`
}
