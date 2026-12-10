package httpserver

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"
)

func TestPaginationParameters(t *testing.T) {
	cases := []struct {
		name     string
		rawQuery string
		page     int
		limit    int
		wantCode string
	}{
		{name: "defaults", rawQuery: "", page: 1, limit: 25},
		{name: "explicit", rawQuery: "page=3&limit=50", page: 3, limit: 50},
		{name: "bounds", rawQuery: "page=10000&limit=100", page: 10000, limit: 100},
		{name: "page zero", rawQuery: "page=0", wantCode: apiCodeInvalidPagination},
		{name: "page too large", rawQuery: "page=10001", wantCode: apiCodeInvalidPagination},
		{name: "limit zero", rawQuery: "limit=0", wantCode: apiCodeInvalidPagination},
		{name: "limit too large", rawQuery: "limit=101", wantCode: apiCodeInvalidPagination},
		{name: "not a number", rawQuery: "page=two", wantCode: apiCodeInvalidPagination},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodGet, "/customers?"+tc.rawQuery, nil)
			page, limit, err := paginationParameters(request)

			if tc.wantCode != "" {
				if err == nil {
					t.Fatalf("expected %s, got page=%d limit=%d", tc.wantCode, page, limit)
				}
				if err.code != tc.wantCode {
					t.Fatalf("expected code %s, got %s", tc.wantCode, err.code)
				}
				return
			}

			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if page != tc.page || limit != tc.limit {
				t.Fatalf("expected page=%d limit=%d, got page=%d limit=%d", tc.page, tc.limit, page, limit)
			}
		})
	}
}

func TestCodeParameter(t *testing.T) {
	cases := []struct {
		name     string
		rawQuery string
		key      string
		allowed  []string
		want     string
		wantCode string
	}{
		{name: "absent", rawQuery: "", key: "price_grade", allowed: gradeCodes},
		{name: "known", rawQuery: "price_grade=E", key: "price_grade", allowed: gradeCodes, want: "E"},
		{name: "unknown", rawQuery: "price_grade=Z", key: "price_grade", allowed: gradeCodes, wantCode: apiCodeInvalidCode},
		{name: "case sensitive", rawQuery: "price_grade=e", key: "price_grade", allowed: gradeCodes, wantCode: apiCodeInvalidCode},
		{name: "channel known", rawQuery: "channel=mess", key: "channel", allowed: deliveryChannelCodes, want: "mess"},
		{name: "status unknown", rawQuery: "status=lost", key: "status", allowed: orderStatusCodes, wantCode: apiCodeInvalidCode},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			values, err := url.ParseQuery(tc.rawQuery)
			if err != nil {
				t.Fatalf("parse query: %v", err)
			}
			got, paramErr := codeParameter(values, tc.key, tc.allowed)

			if tc.wantCode != "" {
				if paramErr == nil || paramErr.code != tc.wantCode {
					t.Fatalf("expected code %s, got %v", tc.wantCode, paramErr)
				}
				return
			}
			if paramErr != nil {
				t.Fatalf("unexpected error: %v", paramErr)
			}
			if got != tc.want {
				t.Fatalf("expected %q, got %q", tc.want, got)
			}
		})
	}
}

func TestParseDateRange(t *testing.T) {
	location := bangkokLocation()

	cases := []struct {
		name     string
		rawQuery string
		wantFrom any
		wantTo   any
		wantCode string
	}{
		{name: "all time", rawQuery: "", wantFrom: nil, wantTo: nil},
		{name: "from only", rawQuery: "from=2026-02-01", wantFrom: "2026-02-01", wantTo: nil},
		{name: "inclusive bounds", rawQuery: "from=2026-02-01&to=2026-02-28", wantFrom: "2026-02-01", wantTo: "2026-02-28"},
		{name: "same day", rawQuery: "from=2026-02-01&to=2026-02-01", wantFrom: "2026-02-01", wantTo: "2026-02-01"},
		{name: "reversed", rawQuery: "from=2026-03-01&to=2026-02-01", wantCode: apiCodeInvalidRange},
		{name: "bad from", rawQuery: "from=01/02/2026", wantCode: apiCodeInvalidRange},
		{name: "bad to", rawQuery: "to=2026-13-01", wantCode: apiCodeInvalidRange},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			values, err := url.ParseQuery(tc.rawQuery)
			if err != nil {
				t.Fatalf("parse query: %v", err)
			}
			window, paramErr := parseDateRange(values, location)

			if tc.wantCode != "" {
				if paramErr == nil || paramErr.code != tc.wantCode {
					t.Fatalf("expected code %s, got %v", tc.wantCode, paramErr)
				}
				return
			}
			if paramErr != nil {
				t.Fatalf("unexpected error: %v", paramErr)
			}

			from, to := window.bounds()
			if from != tc.wantFrom {
				t.Fatalf("expected from %v, got %v", tc.wantFrom, from)
			}
			if to != tc.wantTo {
				t.Fatalf("expected to %v, got %v", tc.wantTo, to)
			}
		})
	}
}

func TestParseDateRangeKeepsBangkokDay(t *testing.T) {
	values, err := url.ParseQuery("from=2026-02-01")
	if err != nil {
		t.Fatalf("parse query: %v", err)
	}

	window, paramErr := parseDateRange(values, bangkokLocation())
	if paramErr != nil {
		t.Fatalf("unexpected error: %v", paramErr)
	}
	if window.from == nil {
		t.Fatal("expected a from bound")
	}

	midnight := time.Date(2026, time.February, 1, 0, 0, 0, 0, bangkokLocation())
	if !window.from.Equal(midnight) {
		t.Fatalf("expected %s, got %s", midnight, window.from)
	}
}

func TestParseCustomerListParams(t *testing.T) {
	cases := []struct {
		name     string
		rawQuery string
		sort     string
		wantCode string
	}{
		{name: "default revenue", rawQuery: "", sort: "revenue"},
		{name: "recent", rawQuery: "sort=recent", sort: "recent"},
		{name: "name", rawQuery: "sort=name", sort: "name"},
		{name: "unknown sort", rawQuery: "sort=cheapest", wantCode: apiCodeInvalidCode},
		{name: "unknown grade", rawQuery: "talk_grade=X", wantCode: apiCodeInvalidCode},
		{name: "unknown type", rawQuery: "type=vip", wantCode: apiCodeInvalidCode},
		{name: "unknown channel", rawQuery: "channel=drone", wantCode: apiCodeInvalidCode},
		{name: "bad limit", rawQuery: "limit=500", wantCode: apiCodeInvalidPagination},
		{name: "all filters", rawQuery: "query=anuwat&price_grade=E&talk_grade=D&urgency_grade=F&type=reseller&channel=mess&sort=recent&page=2&limit=10", sort: "recent"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodGet, "/customers?"+tc.rawQuery, nil)
			params, paramErr := parseCustomerListParams(request)

			if tc.wantCode != "" {
				if paramErr == nil || paramErr.code != tc.wantCode {
					t.Fatalf("expected code %s, got %v", tc.wantCode, paramErr)
				}
				return
			}
			if paramErr != nil {
				t.Fatalf("unexpected error: %v", paramErr)
			}
			if params.sort != tc.sort {
				t.Fatalf("expected sort %q, got %q", tc.sort, params.sort)
			}
		})
	}
}

func TestOrderListParamsRejectsUnknownCodes(t *testing.T) {
	cases := []struct {
		rawQuery string
		wantCode string
	}{
		{rawQuery: "source=carrier_pigeon", wantCode: apiCodeInvalidCode},
		{rawQuery: "status=lost", wantCode: apiCodeInvalidCode},
		{rawQuery: "urgency_grade=G", wantCode: apiCodeInvalidCode},
		{rawQuery: "from=2026-05-02&to=2026-05-01", wantCode: apiCodeInvalidRange},
	}

	for _, tc := range cases {
		t.Run(tc.rawQuery, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodGet, "/orders?"+tc.rawQuery, nil)
			_, paramErr := parseOrderListParams(request, bangkokLocation())
			if paramErr == nil || paramErr.code != tc.wantCode {
				t.Fatalf("expected code %s, got %v", tc.wantCode, paramErr)
			}
		})
	}
}

func TestDispositionListParams(t *testing.T) {
	request := httptest.NewRequest(http.MethodGet, "/dispositions?type=refund&from=2026-01-01&to=2026-12-31", nil)
	params, paramErr := parseDispositionListParams(request, bangkokLocation())
	if paramErr != nil {
		t.Fatalf("unexpected error: %v", paramErr)
	}
	if params.dispositionType != "refund" {
		t.Fatalf("expected refund, got %q", params.dispositionType)
	}
	if params.window.from == nil || params.window.to == nil {
		t.Fatal("expected both bounds")
	}

	request = httptest.NewRequest(http.MethodGet, "/dispositions?type=weather", nil)
	_, paramErr = parseDispositionListParams(request, bangkokLocation())
	if paramErr == nil || paramErr.code != apiCodeInvalidCode {
		t.Fatalf("expected code %s, got %v", apiCodeInvalidCode, paramErr)
	}
}

func TestTraitsPatchDecoding(t *testing.T) {
	cases := []struct {
		name        string
		body        string
		wantCode    string
		provided    bool
		clearsPrice bool
		setsPrice   bool
		priceValue  string
	}{
		{name: "empty object", body: `{}`, wantCode: apiCodeInvalidCode},
		{name: "clear price grade", body: `{"price_grade_code": null}`, provided: true, clearsPrice: true},
		{name: "set price grade", body: `{"price_grade_code": "E"}`, provided: true, setsPrice: true, priceValue: "E"},
		{name: "trimmed code", body: `{"price_grade_code": " E "}`, provided: true, setsPrice: true, priceValue: "E"},
		{name: "unknown field", body: `{"price_grades": "E"}`, wantCode: apiCodeInvalidJSON},
		{name: "wrong type", body: `{"price_grade_code": 3}`, wantCode: apiCodeInvalidJSON},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodPatch, "/customers/1/traits", strings.NewReader(tc.body))
			recorder := httptest.NewRecorder()

			patch, paramErr := parseTraitsPatch(recorder, request)

			if tc.wantCode != "" {
				if paramErr == nil || paramErr.code != tc.wantCode {
					t.Fatalf("expected code %s, got %v", tc.wantCode, paramErr)
				}
				return
			}
			if paramErr != nil {
				t.Fatalf("unexpected error: %v", paramErr)
			}
			if patch.provided() != tc.provided {
				t.Fatalf("expected provided=%v", tc.provided)
			}

			fields := patch.fields()
			var price optionalCode
			for _, field := range fields {
				if field.key == "price_grade_code" {
					price = field.value
				}
			}
			if tc.clearsPrice {
				if !price.set || price.valid {
					t.Fatalf("expected a cleared price grade, got %+v", price)
				}
			}
			if tc.setsPrice {
				if !price.set || !price.valid || price.value != tc.priceValue {
					t.Fatalf("expected price grade %q, got %+v", tc.priceValue, price)
				}
			}
		})
	}

	if _, err := json.Marshal(traitsPatch{}); err != nil {
		t.Fatalf("traits patch must stay marshalable for logs: %v", err)
	}
}

func TestMergeRequestBodyDecoding(t *testing.T) {
	cases := []struct {
		name     string
		body     string
		wantCode string
		fromID   int64
		toID     int64
	}{
		{name: "valid", body: `{"from_id": 12, "to_id": 5}`, fromID: 12, toID: 5},
		{name: "unknown field", body: `{"from_id": 12, "to_id": 5, "force": true}`, wantCode: apiCodeInvalidJSON},
		{name: "not an object", body: `[]`, wantCode: apiCodeInvalidJSON},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodPost, "/customers/merge", strings.NewReader(tc.body))
			recorder := httptest.NewRecorder()

			var merge mergeRequest
			err := decodeJSON(recorder, request, &merge)

			if tc.wantCode != "" {
				if err == nil {
					t.Fatal("expected a decode error")
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if merge.FromID != tc.fromID || merge.ToID != tc.toID {
				t.Fatalf("expected from=%d to=%d, got from=%d to=%d", tc.fromID, tc.toID, merge.FromID, merge.ToID)
			}
		})
	}
}
