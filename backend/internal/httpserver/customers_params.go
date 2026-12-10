package httpserver

import (
	"encoding/json"
	"net/http"
	"net/mail"
	"net/url"
	"sort"
	"strings"
	"time"
	"unicode/utf8"
)

// Client error codes for the customer write surface. The set is fixed by
// docs/api-contract.md.
const (
	apiCodeMetaFieldRequired = "meta_field_required"
	apiCodeCustomerHasOrders = "customer_has_orders"
)

// customers.flag CHECK values, in contract order. The empty string is the
// "no flag" default, so it is a valid value rather than an absent one.
var customerFlagCodes = []string{"", "suspicious", "scammer", "verified"}

const (
	customerFlagChoices   = `"", suspicious, scammer, verified`
	customerNameMaxLength = 200
)

// ---------------------------------------------------------------------------
// Meta registry
// ---------------------------------------------------------------------------

// customerMetaField is one row of the customer_meta_fields registry: the key,
// its label, the type that decides validation, and the options of a select.
type customerMetaField struct {
	id          int16
	key         string
	labelTH     string
	dataType    string
	options     []string
	isRequired  bool
	isActive    bool
	sortRank    int16
	description *string
}

// metaRegistry is the customer_meta_fields registry loaded once per request, so
// validation never queries the database itself.
type metaRegistry struct {
	fields []customerMetaField
	byKey  map[string]customerMetaField
}

func newMetaRegistry(fields []customerMetaField) metaRegistry {
	registry := metaRegistry{
		fields: fields,
		byKey:  make(map[string]customerMetaField, len(fields)),
	}
	for _, field := range fields {
		registry.byKey[field.key] = field
	}
	return registry
}

func (r metaRegistry) lookup(key string) (customerMetaField, bool) {
	field, ok := r.byKey[key]
	return field, ok
}

// active keeps the registry order (sort_rank, key), which is the order the form
// shows and GET /customers/meta-fields returns.
func (r metaRegistry) active() []customerMetaField {
	fields := make([]customerMetaField, 0, len(r.fields))
	for _, field := range r.fields {
		if field.isActive {
			fields = append(fields, field)
		}
	}
	return fields
}

// ---------------------------------------------------------------------------
// Meta values
// ---------------------------------------------------------------------------

// checkMetaValue validates one raw JSON meta value against the field's
// data_type and returns the normalised scalar to store. An empty problem string
// means the value is accepted.
func checkMetaValue(field customerMetaField, raw json.RawMessage) (json.RawMessage, string) {
	trimmed := strings.TrimSpace(string(raw))
	if trimmed == "" {
		return nil, "must not be blank"
	}

	switch field.dataType {
	case "text", "long_text", "select", "url":
		var value string
		if err := json.Unmarshal(raw, &value); err != nil {
			return nil, "must be a string"
		}
		value = strings.TrimSpace(value)
		if value == "" {
			return nil, "must not be blank"
		}
		if field.dataType == "select" && !containsCode(field.options, value) {
			return nil, "must be one of: " + strings.Join(field.options, ", ")
		}
		if field.dataType == "url" && !isAbsoluteURL(value) {
			return nil, "must be an absolute http(s) url"
		}
		encoded, err := json.Marshal(value)
		if err != nil {
			return nil, "must be a string"
		}
		return encoded, ""

	case "number":
		if !isJSONNumber(trimmed) {
			return nil, "must be a number"
		}
		return json.RawMessage(trimmed), ""

	case "date":
		var value string
		if err := json.Unmarshal(raw, &value); err != nil {
			return nil, "must be a date (YYYY-MM-DD)"
		}
		value = strings.TrimSpace(value)
		if _, err := time.Parse("2006-01-02", value); err != nil {
			return nil, "must be a date (YYYY-MM-DD)"
		}
		encoded, err := json.Marshal(value)
		if err != nil {
			return nil, "must be a date (YYYY-MM-DD)"
		}
		return encoded, ""

	case "bool":
		if trimmed != "true" && trimmed != "false" {
			return nil, "must be true or false"
		}
		return json.RawMessage(trimmed), ""

	default:
		return nil, "has a data_type the API does not support"
	}
}

// isJSONNumber accepts a JSON number literal only, so the string "42" is
// rejected for a number field instead of being coerced.
func isJSONNumber(value string) bool {
	if value == "" || (value[0] != '-' && (value[0] < '0' || value[0] > '9')) {
		return false
	}
	var decoded float64
	return json.Unmarshal([]byte(value), &decoded) == nil
}

func isAbsoluteURL(value string) bool {
	parsed, err := url.Parse(value)
	if err != nil {
		return false
	}
	return (parsed.Scheme == "http" || parsed.Scheme == "https") && parsed.Host != ""
}

// customerMetaEntry is one key of a `meta` object. null marks an explicit
// clearing value, which deletes the row instead of storing a scalar.
type customerMetaEntry struct {
	key   string
	null  bool
	value json.RawMessage
}

// customerMetaInput is the three-state `meta` object of POST and PATCH:
// absent leaves every answered value alone, null clears all of them, and an
// object carries one entry per key.
type customerMetaInput struct {
	present bool
	null    bool
	invalid bool
	entries []customerMetaEntry
}

func (m *customerMetaInput) UnmarshalJSON(data []byte) error {
	m.present = true
	if string(data) == "null" {
		m.null = true
		return nil
	}

	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		m.invalid = true
		return nil
	}

	// Sorted keys keep the plan and the error map deterministic.
	keys := make([]string, 0, len(raw))
	for key := range raw {
		keys = append(keys, key)
	}
	sort.Strings(keys)

	m.entries = make([]customerMetaEntry, 0, len(keys))
	for _, key := range keys {
		entry := customerMetaEntry{key: key, value: raw[key]}
		if strings.TrimSpace(string(raw[key])) == "null" {
			entry.null = true
			entry.value = nil
		}
		m.entries = append(m.entries, entry)
	}
	return nil
}

// answered reports whether the request carries a value for key. A null counts
// as clearing, not as answering.
func (m customerMetaInput) answered(key string) bool {
	for _, entry := range m.entries {
		if entry.key == key {
			return !entry.null
		}
	}
	return false
}

// customerMetaWrite is one planned change to customer_meta_values.
type customerMetaWrite struct {
	fieldID int16
	key     string
	null    bool
	value   json.RawMessage
}

// customerMetaPlan is what a write does to customer_meta_values: clearAll wipes
// every answered value, otherwise each write deletes or upserts one row.
type customerMetaPlan struct {
	clearAll bool
	writes   []customerMetaWrite
}

// metaPlan turns the request into writes. Unknown keys and values that fail
// validation are dropped; validation has already reported them as a 400.
func (f customerFields) metaPlan(registry metaRegistry) customerMetaPlan {
	switch {
	case !f.Meta.present, f.Meta.invalid:
		return customerMetaPlan{}
	case f.Meta.null:
		return customerMetaPlan{clearAll: true}
	}

	plan := customerMetaPlan{writes: make([]customerMetaWrite, 0, len(f.Meta.entries))}
	for _, entry := range f.Meta.entries {
		field, known := registry.lookup(entry.key)
		if !known {
			continue
		}
		write := customerMetaWrite{fieldID: field.id, key: field.key, null: entry.null}
		if !entry.null {
			value, problem := checkMetaValue(field, entry.value)
			if problem != "" {
				continue
			}
			write.value = value
		}
		plan.writes = append(plan.writes, write)
	}
	return plan
}

func (p customerMetaPlan) empty() bool {
	return !p.clearAll && len(p.writes) == 0
}

// ---------------------------------------------------------------------------
// Write body
// ---------------------------------------------------------------------------

// customerFields is the writable customer set shared by POST /customers and
// PATCH /customers/{id}. absent leaves a column alone, null clears it.
type customerFields struct {
	Name         optionalText      `json:"name"`
	Phone        optionalText      `json:"phone"`
	Email        optionalText      `json:"email"`
	SocialName   optionalText      `json:"social_name"`
	SocialURL    optionalText      `json:"social_url"`
	SalesChannel optionalText      `json:"sales_channel"`
	Notes        optionalText      `json:"notes"`
	Flag         optionalText      `json:"flag"`
	Meta         customerMetaInput `json:"meta"`
}

// normalisePhone keeps only digits, '+', '-' and spaces. Text that keeps no
// digit at all is no phone number and becomes NULL.
func normalisePhone(value string) *string {
	kept := strings.Map(func(r rune) rune {
		switch {
		case r >= '0' && r <= '9', r == '+', r == '-', r == ' ':
			return r
		}
		return -1
	}, value)
	kept = strings.TrimSpace(kept)
	if !strings.ContainsAny(kept, "0123456789") {
		return nil
	}
	return &kept
}

// normaliseEmail parses a bare address and lowercases it. A display name such as
// "Somchai <a@b.co>" is rejected: the column stores the address only.
func normaliseEmail(value string) (string, bool) {
	trimmed := strings.TrimSpace(value)
	if trimmed == "" {
		return "", false
	}
	address, err := mail.ParseAddress(trimmed)
	if err != nil || address.Name != "" || address.Address == "" {
		return "", false
	}
	return strings.ToLower(address.Address), true
}

func (f customerFields) phoneValue() *string {
	if f.Phone.invalid || f.Phone.null {
		return nil
	}
	return normalisePhone(f.Phone.value)
}

func (f customerFields) emailValue() *string {
	if f.Email.invalid || f.Email.null {
		return nil
	}
	normalised, ok := normaliseEmail(f.Email.value)
	if !ok {
		return nil
	}
	return &normalised
}

// flagValue is the column value: the contract default is "no flag".
func (f customerFields) flagValue() string {
	if !f.Flag.present || f.Flag.invalid || f.Flag.null {
		return ""
	}
	return f.Flag.value
}

// validate enforces the column CHECKs and the meta registry up front so Postgres
// never has to reject a row. creating adds the required rules of POST. The second
// return is the meta keys a required field is missing for.
func (f customerFields) validate(creating bool, registry metaRegistry) (*invalidFields, []string) {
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
	case utf8.RuneCountInString(strings.TrimSpace(f.Name.value)) > customerNameMaxLength:
		problems.add("name", "must be at most 200 characters")
	}

	for _, field := range []struct {
		key   string
		value optionalText
	}{
		{"phone", f.Phone},
		{"social_name", f.SocialName},
		{"social_url", f.SocialURL},
		{"sales_channel", f.SalesChannel},
		{"notes", f.Notes},
	} {
		if field.value.invalid {
			problems.add(field.key, "must be a string")
		}
	}

	switch {
	case f.Email.invalid:
		problems.add("email", "must be a string")
	case f.Email.trimmed() != nil:
		if _, ok := normaliseEmail(f.Email.value); !ok {
			problems.add("email", "must be an email address")
		}
	}

	switch {
	case f.Flag.invalid:
		problems.add("flag", "must be one of: "+customerFlagChoices)
	case f.Flag.null:
		problems.add("flag", "cannot be null")
	case f.Flag.present && !containsCode(customerFlagCodes, f.Flag.value):
		problems.add("flag", "must be one of: "+customerFlagChoices)
	}

	missingRequired := make([]string, 0)
	switch {
	case f.Meta.invalid:
		problems.add("meta", "must be an object of meta field values")
	case f.Meta.null:
		// Clearing every answered value has nothing to validate.
	default:
		for _, entry := range f.Meta.entries {
			field, known := registry.lookup(entry.key)
			if !known {
				problems.add("meta."+entry.key, "ไม่รู้จักฟิลด์นี้")
				continue
			}
			if entry.null {
				continue
			}
			if _, problem := checkMetaValue(field, entry.value); problem != "" {
				problems.add("meta."+entry.key, problem)
			}
		}

		if creating {
			for _, field := range registry.fields {
				if !field.isRequired || f.Meta.answered(field.key) {
					continue
				}
				missingRequired = append(missingRequired, "meta."+field.key)
			}
		}
	}

	if !problems.any() {
		problems = nil
	}
	if problems != nil {
		return problems, nil
	}
	return nil, missingRequired
}

func parseCustomerFields(w http.ResponseWriter, r *http.Request) (customerFields, *requestError) {
	var fields customerFields
	if err := decodeJSON(w, r, &fields); err != nil {
		return fields, &requestError{
			code:    apiCodeInvalidJSON,
			message: "request body must be a JSON object of customer fields",
		}
	}
	return fields, nil
}
