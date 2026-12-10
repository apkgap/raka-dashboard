package httpserver

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// sampleMetaRegistry mirrors the fields seeded by migrations/009_customer_meta.sql
// plus one number, one bool and one url field so every data_type is covered. All
// of it is in memory: these tests never touch Postgres.
func sampleMetaRegistry() metaRegistry {
	return newMetaRegistry([]customerMetaField{
		{id: 1, key: "line_id", labelTH: "LINE ID", dataType: "text", isActive: true, sortRank: 0},
		{id: 2, key: "address", labelTH: "ที่อยู่จัดส่ง", dataType: "long_text", isActive: true, sortRank: 1},
		{id: 3, key: "province", labelTH: "จังหวัด", dataType: "text", isActive: true, sortRank: 2},
		{id: 4, key: "birthday", labelTH: "วันเกิด", dataType: "date", isActive: true, sortRank: 3},
		{id: 5, key: "first_contact_on", labelTH: "รู้จักครั้งแรกเมื่อ", dataType: "date", isActive: true, sortRank: 4},
		{id: 6, key: "source_detail", labelTH: "ที่มาของลูกค้า", dataType: "text", isActive: true, sortRank: 5},
		{id: 7, key: "preferred_contact_time", labelTH: "เวลาที่สะดวกคุย", dataType: "select",
			options: []string{"เช้า", "กลางวัน", "เย็น", "ดึก", "ไม่ระบุ"}, isActive: true, sortRank: 6},
		{id: 8, key: "warranty_note", labelTH: "หมายเหตุการรับประกัน", dataType: "long_text", isActive: true, sortRank: 7},
		{id: 9, key: "credit_terms", labelTH: "เครดิต (วัน)", dataType: "number", isActive: true, sortRank: 8},
		{id: 10, key: "is_vip", labelTH: "VIP", dataType: "bool", isActive: true, sortRank: 9},
		{id: 11, key: "shop_url", labelTH: "ร้านค้า", dataType: "url", isActive: true, sortRank: 10},
		{id: 12, key: "legacy_code", labelTH: "รหัสเดิม", dataType: "text", isActive: false, sortRank: 11},
	})
}

func decodeCustomerBody(t *testing.T, body string) customerFields {
	t.Helper()

	request := httptest.NewRequest(http.MethodPost, "/customers", strings.NewReader(body))
	recorder := httptest.NewRecorder()

	fields, paramErr := parseCustomerFields(recorder, request)
	if paramErr != nil {
		t.Fatalf("unexpected decode error: %+v", paramErr)
	}
	return fields
}

func TestCustomerMetaInputDecoding(t *testing.T) {
	cases := []struct {
		name        string
		body        string
		present     bool
		null        bool
		invalid     bool
		wantEntries []customerMetaEntry
	}{
		{
			name: "absent key leaves meta untouched",
			body: `{"name":"Somchai"}`,
		},
		{
			name:    "null clears every value",
			body:    `{"meta":null}`,
			present: true,
			null:    true,
		},
		{
			name:    "empty object answers nothing",
			body:    `{"meta":{}}`,
			present: true,
		},
		{
			name:    "values are decoded in key order",
			body:    `{"meta":{"line_id":"somchai.j","birthday":"1995-04-02"}}`,
			present: true,
			wantEntries: []customerMetaEntry{
				{key: "birthday", value: json.RawMessage(`"1995-04-02"`)},
				{key: "line_id", value: json.RawMessage(`"somchai.j"`)},
			},
		},
		{
			name:    "a null value clears just that key",
			body:    `{"meta":{"line_id":null}}`,
			present: true,
			wantEntries: []customerMetaEntry{
				{key: "line_id", null: true},
			},
		},
		{
			name:    "number and bool keep their JSON type",
			body:    `{"meta":{"credit_terms":30,"is_vip":true}}`,
			present: true,
			wantEntries: []customerMetaEntry{
				{key: "credit_terms", value: json.RawMessage(`30`)},
				{key: "is_vip", value: json.RawMessage(`true`)},
			},
		},
		{
			name:    "a non-object meta is reported as invalid",
			body:    `{"meta":[]}`,
			present: true,
			invalid: true,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			fields := decodeCustomerBody(t, tc.body)

			if fields.Meta.present != tc.present {
				t.Fatalf("expected present=%v, got %+v", tc.present, fields.Meta)
			}
			if fields.Meta.null != tc.null {
				t.Fatalf("expected null=%v, got %+v", tc.null, fields.Meta)
			}
			if fields.Meta.invalid != tc.invalid {
				t.Fatalf("expected invalid=%v, got %+v", tc.invalid, fields.Meta)
			}
			if len(fields.Meta.entries) != len(tc.wantEntries) {
				t.Fatalf("expected %d entries, got %+v", len(tc.wantEntries), fields.Meta.entries)
			}
			for i, want := range tc.wantEntries {
				got := fields.Meta.entries[i]
				if got.key != want.key || got.null != want.null {
					t.Fatalf("entry %d: expected key=%q null=%v, got %+v", i, want.key, want.null, got)
				}
				if string(got.value) != string(want.value) {
					t.Fatalf("entry %d: expected value %s, got %s", i, want.value, got.value)
				}
			}
		})
	}
}

func TestCustomerFieldsValidate(t *testing.T) {
	registry := sampleMetaRegistry()

	cases := []struct {
		name        string
		body        string
		creating    bool
		wantKey     string
		wantMessage string
	}{
		{
			name:     "contract example is accepted",
			creating: true,
			body: `{"name":"Somchai Jaidee","phone":"0812345678","email":"somchai@example.com",
				"social_name":"Somchai J","social_url":"https://facebook.com/somchai",
				"sales_channel":"facebook","notes":"คุยผ่านกลุ่มเมาส์","flag":"",
				"meta":{"line_id":"somchai.j","province":"นนทบุรี","birthday":"1995-04-02"}}`,
		},
		{
			name:     "every data_type accepted",
			creating: true,
			body: `{"name":"Somchai","meta":{"address":"99/1 หมู่ 4","warranty_note":"ประกันร้าน 7 วัน",
				"preferred_contact_time":"กลางวัน","credit_terms":30,"is_vip":false,
				"shop_url":"https://shop.example.com/somchai"}}`,
		},
		{
			name:        "name is required on create",
			creating:    true,
			body:        `{}`,
			wantKey:     "name",
			wantMessage: "is required",
		},
		{
			name:        "blank name",
			creating:    true,
			body:        `{"name":"   "}`,
			wantKey:     "name",
			wantMessage: "must not be blank",
		},
		{
			name:        "name longer than 200 characters",
			creating:    true,
			body:        `{"name":"` + strings.Repeat("ก", 201) + `"}`,
			wantKey:     "name",
			wantMessage: "must be at most 200 characters",
		},
		{
			name:        "unknown flag",
			creating:    true,
			body:        `{"name":"Somchai","flag":"vip"}`,
			wantKey:     "flag",
			wantMessage: "must be one of: " + customerFlagChoices,
		},
		{
			name:     "verified flag accepted",
			creating: true,
			body:     `{"name":"Somchai","flag":"verified"}`,
		},
		{
			name:        "email must parse",
			creating:    true,
			body:        `{"name":"Somchai","email":"somchai at example"}`,
			wantKey:     "email",
			wantMessage: "must be an email address",
		},
		{
			name:        "unknown meta key",
			creating:    true,
			body:        `{"name":"Somchai","meta":{"line_idd":"x"}}`,
			wantKey:     "meta.line_idd",
			wantMessage: "ไม่รู้จักฟิลด์นี้",
		},
		{
			name:        "date that does not parse",
			creating:    true,
			body:        `{"name":"Somchai","meta":{"birthday":"not-a-date"}}`,
			wantKey:     "meta.birthday",
			wantMessage: "must be a date (YYYY-MM-DD)",
		},
		{
			name:        "date in another format",
			creating:    true,
			body:        `{"name":"Somchai","meta":{"first_contact_on":"02/04/1995"}}`,
			wantKey:     "meta.first_contact_on",
			wantMessage: "must be a date (YYYY-MM-DD)",
		},
		{
			name:        "select outside its options",
			creating:    true,
			body:        `{"name":"Somchai","meta":{"preferred_contact_time":"เที่ยงคืน"}}`,
			wantKey:     "meta.preferred_contact_time",
			wantMessage: "must be one of: เช้า, กลางวัน, เย็น, ดึก, ไม่ระบุ",
		},
		{
			name:        "number sent as a string",
			creating:    true,
			body:        `{"name":"Somchai","meta":{"credit_terms":"30"}}`,
			wantKey:     "meta.credit_terms",
			wantMessage: "must be a number",
		},
		{
			name:        "bool sent as a word",
			creating:    true,
			body:        `{"name":"Somchai","meta":{"is_vip":"yes"}}`,
			wantKey:     "meta.is_vip",
			wantMessage: "must be true or false",
		},
		{
			name:        "url without a scheme",
			creating:    true,
			body:        `{"name":"Somchai","meta":{"shop_url":"shop.example.com"}}`,
			wantKey:     "meta.shop_url",
			wantMessage: "must be an absolute http(s) url",
		},
		{
			name:        "text sent as a number",
			creating:    true,
			body:        `{"name":"Somchai","meta":{"line_id":42}}`,
			wantKey:     "meta.line_id",
			wantMessage: "must be a string",
		},
		{
			name:        "blank text value",
			creating:    true,
			body:        `{"name":"Somchai","meta":{"address":"   "}}`,
			wantKey:     "meta.address",
			wantMessage: "must not be blank",
		},
		{
			name:        "meta must be an object",
			creating:    true,
			body:        `{"name":"Somchai","meta":[]}`,
			wantKey:     "meta",
			wantMessage: "must be an object of meta field values",
		},
		{
			name:     "inactive field is still a known key",
			creating: true,
			body:     `{"name":"Somchai","meta":{"legacy_code":"A-12"}}`,
		},
		{
			name:     "patch without name is fine",
			creating: false,
			body:     `{"phone":"081 234 5678"}`,
		},
		{
			name:        "patch cannot null the name column",
			creating:    false,
			body:        `{"name":null}`,
			wantKey:     "name",
			wantMessage: "cannot be null",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			problems, missing := decodeCustomerBody(t, tc.body).validate(tc.creating, registry)

			if len(missing) != 0 {
				t.Fatalf("unexpected missing required meta: %v", missing)
			}
			if tc.wantKey == "" {
				if problems != nil {
					t.Fatalf("unexpected problems: %v", problems.fields)
				}
				return
			}
			if problems == nil {
				t.Fatalf("expected %s to fail validation", tc.wantKey)
			}
			if got := problems.fields[tc.wantKey]; got != tc.wantMessage {
				t.Fatalf("expected %q for %s, got %q (all: %v)", tc.wantMessage, tc.wantKey, got, problems.fields)
			}
		})
	}
}

func TestCustomerRequiredMetaField(t *testing.T) {
	registry := newMetaRegistry([]customerMetaField{
		{id: 1, key: "line_id", labelTH: "LINE ID", dataType: "text", isRequired: true, isActive: true},
	})

	problems, missing := decodeCustomerBody(t, `{"name":"Somchai"}`).validate(true, registry)
	if problems != nil {
		t.Fatalf("unexpected problems: %v", problems.fields)
	}
	if len(missing) != 1 || missing[0] != "meta.line_id" {
		t.Fatalf("expected meta.line_id to be missing, got %v", missing)
	}

	// A null value is a clearing, not an answer, so it still counts as missing.
	_, missing = decodeCustomerBody(t, `{"name":"Somchai","meta":{"line_id":null}}`).validate(true, registry)
	if len(missing) != 1 {
		t.Fatalf("expected meta.line_id to be missing, got %v", missing)
	}

	// PATCH only carries the fields it changes, so the rule is create-only.
	_, missing = decodeCustomerBody(t, `{"name":"Somchai"}`).validate(false, registry)
	if len(missing) != 0 {
		t.Fatalf("expected no required meta on patch, got %v", missing)
	}

	_, missing = decodeCustomerBody(t, `{"name":"Somchai","meta":{"line_id":"somchai.j"}}`).validate(true, registry)
	if len(missing) != 0 {
		t.Fatalf("expected line_id to be answered, got %v", missing)
	}
}

func TestCustomerMetaPlan(t *testing.T) {
	registry := sampleMetaRegistry()

	plan := decodeCustomerBody(t, `{"meta":{"line_id":"somchai.j","birthday":null,"nope":"x"}}`).metaPlan(registry)
	if plan.clearAll {
		t.Fatal("a meta object must not clear everything")
	}
	if len(plan.writes) != 2 {
		t.Fatalf("expected 2 writes, got %+v", plan.writes)
	}
	if plan.writes[0].key != "birthday" || !plan.writes[0].null {
		t.Fatalf("expected birthday to be cleared, got %+v", plan.writes[0])
	}
	if plan.writes[1].key != "line_id" || plan.writes[1].null || string(plan.writes[1].value) != `"somchai.j"` {
		t.Fatalf("expected line_id to be set, got %+v", plan.writes[1])
	}
	if plan.writes[1].fieldID != 1 {
		t.Fatalf("expected the registry id to be carried, got %d", plan.writes[1].fieldID)
	}

	if plan := decodeCustomerBody(t, `{"meta":null}`).metaPlan(registry); !plan.clearAll || len(plan.writes) != 0 {
		t.Fatalf("expected meta null to clear everything, got %+v", plan)
	}
	if plan := decodeCustomerBody(t, `{"name":"Somchai"}`).metaPlan(registry); !plan.empty() {
		t.Fatalf("expected an absent meta to plan nothing, got %+v", plan)
	}
}

func TestCustomerMetaValueNormalisation(t *testing.T) {
	registry := sampleMetaRegistry()

	cases := []struct {
		key  string
		raw  string
		want string
	}{
		{key: "line_id", raw: `"  somchai.j  "`, want: `"somchai.j"`},
		{key: "birthday", raw: `"1995-04-02"`, want: `"1995-04-02"`},
		{key: "credit_terms", raw: `30`, want: `30`},
		{key: "credit_terms", raw: `-1.5`, want: `-1.5`},
		{key: "is_vip", raw: `true`, want: `true`},
	}

	for _, tc := range cases {
		field, ok := registry.lookup(tc.key)
		if !ok {
			t.Fatalf("%s missing from the registry", tc.key)
		}
		got, problem := checkMetaValue(field, json.RawMessage(tc.raw))
		if problem != "" {
			t.Fatalf("%s %s: unexpected problem %q", tc.key, tc.raw, problem)
		}
		if string(got) != tc.want {
			t.Fatalf("%s %s: expected %s, got %s", tc.key, tc.raw, tc.want, got)
		}
	}
}

func TestCustomerPhoneNormalisation(t *testing.T) {
	cases := []struct {
		name  string
		value string
		want  *string
	}{
		{name: "digits only", value: "0812345678", want: stringPointer("0812345678")},
		{name: "keeps plus dash and spaces", value: "+66 81-234-5678", want: stringPointer("+66 81-234-5678")},
		{name: "drops parentheses and dots", value: "(081).234-5678", want: stringPointer("081234-5678")},
		{name: "drops letters", value: "0812345678 (Line)", want: stringPointer("0812345678")},
		{name: "empty becomes null", value: "   "},
		{name: "letters only become null", value: "no phone"},
		{name: "punctuation only becomes null", value: "+-"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := normalisePhone(tc.value)
			switch {
			case tc.want == nil && got != nil:
				t.Fatalf("expected null, got %q", *got)
			case tc.want != nil && got == nil:
				t.Fatalf("expected %q, got null", *tc.want)
			case tc.want != nil && *got != *tc.want:
				t.Fatalf("expected %q, got %q", *tc.want, *got)
			}
		})
	}
}

func TestCustomerEmailNormalisation(t *testing.T) {
	cases := []struct {
		name  string
		value string
		want  string
		ok    bool
	}{
		{name: "lowercased", value: "Somchai@Example.COM", want: "somchai@example.com", ok: true},
		{name: "trimmed", value: "  somchai@example.com  ", want: "somchai@example.com", ok: true},
		{name: "display name rejected", value: "Somchai <somchai@example.com>"},
		{name: "missing at", value: "somchai.example.com"},
		{name: "empty", value: "   "},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, ok := normaliseEmail(tc.value)
			if ok != tc.ok {
				t.Fatalf("expected ok=%v, got ok=%v (%q)", tc.ok, ok, got)
			}
			if ok && got != tc.want {
				t.Fatalf("expected %q, got %q", tc.want, got)
			}
		})
	}
}
