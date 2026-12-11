package httpserver

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestNormalizePaymentPromptPayID(t *testing.T) {
	cases := []struct {
		name   string
		input  string
		want   string
		wantOK bool
	}{
		{name: "blank", input: "   ", want: "", wantOK: true},
		{name: "mobile", input: "0812345678", want: "0812345678", wantOK: true},
		{name: "mobile with dashes", input: "081-234-5678", want: "0812345678", wantOK: true},
		{name: "mobile with spaces", input: "081 234 5678", want: "0812345678", wantOK: true},
		{name: "padded mobile", input: "  081-234-5678  ", want: "0812345678", wantOK: true},
		{name: "thirteen digits", input: "1234567890123", want: "1234567890123", wantOK: true},
		{name: "nine digits", input: "123456789", want: "", wantOK: false},
		{name: "eleven digits", input: "08123456789", want: "", wantOK: false},
		{name: "ten digits without leading zero", input: "1812345678", want: "", wantOK: false},
		{name: "letters", input: "08123abc78", want: "", wantOK: false},
		{name: "plus country code", input: "+66812345678", want: "", wantOK: false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, ok := normalizePaymentPromptPayID(tc.input)
			if ok != tc.wantOK {
				t.Fatalf("expected ok=%v, got %v (%q)", tc.wantOK, ok, got)
			}
			if got != tc.want {
				t.Fatalf("expected %q, got %q", tc.want, got)
			}
		})
	}
}

func TestNormalizePaymentBankAccount(t *testing.T) {
	forty := strings.Repeat("1", 40)
	fortyOne := strings.Repeat("1", 41)

	cases := []struct {
		name   string
		input  string
		want   string
		wantOK bool
	}{
		{name: "blank", input: "   ", want: "", wantOK: true},
		{name: "digits dashes spaces", input: "  123-456 789  ", want: "123-456 789", wantOK: true},
		{name: "forty characters", input: forty, want: forty, wantOK: true},
		{name: "forty one characters", input: fortyOne, want: "", wantOK: false},
		{name: "slash", input: "123/456", want: "", wantOK: false},
		{name: "letters", input: "ABC123", want: "", wantOK: false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, ok := normalizePaymentBankAccount(tc.input)
			if ok != tc.wantOK {
				t.Fatalf("expected ok=%v, got %v (%q)", tc.wantOK, ok, got)
			}
			if got != tc.want {
				t.Fatalf("expected %q, got %q", tc.want, got)
			}
		})
	}
}

func TestPaymentSettingsUpdateChanges(t *testing.T) {
	cases := []struct {
		name       string
		body       string
		wantKeys   map[string]string
		wantDelete []string
		wantError  []string
	}{
		{
			name:     "normalises promptpay and stores bank name",
			body:     `{"promptpay_id":"081-234-5678","bank_name":"KBank"}`,
			wantKeys: map[string]string{"promptpay_id": "0812345678", "bank_name": "KBank"},
		},
		{
			name:       "null clears a key",
			body:       `{"promptpay_id":null}`,
			wantDelete: []string{"promptpay_id"},
		},
		{
			name:      "invalid promptpay id",
			body:      `{"promptpay_id":"nope"}`,
			wantError: []string{"promptpay_id"},
		},
		{
			name:      "invalid bank account characters",
			body:      `{"bank_account":"ABC"}`,
			wantError: []string{"bank_account"},
		},
		{
			name:      "non-string promptpay",
			body:      `{"promptpay_id":123}`,
			wantError: []string{"promptpay_id"},
		},
		{
			name: "empty body changes nothing",
			body: `{}`,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			var update paymentSettingsUpdate
			if err := json.Unmarshal([]byte(tc.body), &update); err != nil {
				t.Fatalf("decode body: %v", err)
			}

			changes, problems := update.changes()

			for key, want := range tc.wantKeys {
				value, ok := changes[key]
				if !ok || value == nil {
					t.Fatalf("expected %s to be set, got %v", key, changes)
				}
				if *value != want {
					t.Fatalf("expected %s=%q, got %q", key, want, *value)
				}
			}
			for _, key := range tc.wantDelete {
				value, ok := changes[key]
				if !ok || value != nil {
					t.Fatalf("expected %s to be deleted, got %v", key, changes)
				}
			}
			for _, key := range tc.wantError {
				if _, ok := problems[key]; !ok {
					t.Fatalf("expected a %s problem, got %v", key, problems)
				}
			}
			if len(tc.wantError) == 0 && len(problems) > 0 {
				t.Fatalf("unexpected problems: %v", problems)
			}
			if len(tc.wantKeys) == 0 && len(tc.wantDelete) == 0 && len(changes) > 0 {
				t.Fatalf("expected no changes, got %v", changes)
			}
		})
	}
}
