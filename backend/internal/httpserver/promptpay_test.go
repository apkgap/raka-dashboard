package httpserver

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// TestPromptPayCRC16 uses the published CRC-16/CCITT-FALSE check value: the
// ASCII string "123456789" hashes to 0x29B1. If this drifts the QR checksum is
// wrong for every payload.
func TestPromptPayCRC16(t *testing.T) {
	if got := promptPayCRC16([]byte("123456789")); got != 0x29B1 {
		t.Fatalf("expected the published check value 0x29B1, got 0x%04X", got)
	}
}

func TestNormalizePromptPayID(t *testing.T) {
	t.Run("a mobile number becomes 0066 plus the last nine digits", func(t *testing.T) {
		got, ok := normalizePromptPayID("0812345678")
		if !ok {
			t.Fatal("expected a valid id")
		}
		if got != "0066812345678" {
			t.Fatalf("unexpected merchant id: %s", got)
		}
	})

	t.Run("a formatted mobile number drops the punctuation", func(t *testing.T) {
		got, ok := normalizePromptPayID("081-234-5678")
		if !ok || got != "0066812345678" {
			t.Fatalf("unexpected merchant id: %s ok=%v", got, ok)
		}
	})

	t.Run("an already-normalised 13-digit id is kept", func(t *testing.T) {
		got, ok := normalizePromptPayID("0066812345678")
		if !ok || got != "0066812345678" {
			t.Fatalf("unexpected merchant id: %s ok=%v", got, ok)
		}
	})

	t.Run("an unrecognised id is refused", func(t *testing.T) {
		if _, ok := normalizePromptPayID("12345"); ok {
			t.Fatal("expected an invalid id")
		}
	})
}

func TestBuildPromptPayPayload(t *testing.T) {
	payload, err := buildPromptPayPayload("0812345678", 120000)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	// EMVCo field order: payload format, point of initiation, merchant account,
	// currency, amount, country, then the CRC tag.
	want := "00020101021229370016A00000067701011101130066812345678" +
		"530376454071200.005802TH6304"
	if !strings.HasPrefix(payload, want) {
		t.Fatalf("unexpected payload prefix:\n got %s\nwant %s", payload, want)
	}
	if len(payload) != len(want)+4 {
		t.Fatalf("unexpected payload length: %d", len(payload))
	}

	// payload[:len-4] is everything through the literal 6304 tag.
	body := payload[:len(payload)-4]
	wantCRC := fmt.Sprintf("%04X", promptPayCRC16([]byte(body)))
	if got := payload[len(payload)-4:]; got != wantCRC {
		t.Fatalf("unexpected CRC: got %s want %s", got, wantCRC)
	}
}

func TestParsePromptPayAmount(t *testing.T) {
	request := func(query string) *http.Request {
		return httptest.NewRequest(http.MethodGet, "/payments/promptpay?"+query, nil)
	}

	t.Run("the contracted amount is accepted", func(t *testing.T) {
		amount, paramErr := parsePromptPayAmount(request("amount_satang=120000&ref=ORD-20261210-0001"))
		if paramErr != nil {
			t.Fatalf("unexpected error: %v", paramErr)
		}
		if amount != 120000 {
			t.Fatalf("unexpected amount: %d", amount)
		}
	})

	for _, tc := range []struct {
		name  string
		query string
	}{
		{"missing", "ref=ORD-1"},
		{"zero", "amount_satang=0"},
		{"negative", "amount_satang=-1"},
		{"above the ceiling", "amount_satang=100000001"},
		{"not a number", "amount_satang=lots"},
		{"fractional", "amount_satang=1200.50"},
	} {
		t.Run(tc.name+" is an invalid_field", func(t *testing.T) {
			_, paramErr := parsePromptPayAmount(request(tc.query))
			if paramErr == nil {
				t.Fatal("expected an error")
			}
			if paramErr.code != apiCodeInvalidField {
				t.Fatalf("expected %s, got %s", apiCodeInvalidField, paramErr.code)
			}
			if paramErr.fields["amount_satang"] == "" {
				t.Fatalf("unexpected fields: %v", paramErr.fields)
			}
		})
	}
}

func TestPaymentDetailsFromEnv(t *testing.T) {
	t.Setenv("PROMPTPAY_ID", " 0812345678 ")
	t.Setenv("PROMPTPAY_NAME", "RAKA GADGET")
	t.Setenv("BANK_NAME", "KBank")
	t.Setenv("BANK_ACCOUNT", "xxx-x-x1234-5")
	t.Setenv("BANK_OWNER", "RAKA GADGET")

	details := paymentDetailsFromEnv()
	if details.PromptPayID != "0812345678" {
		t.Fatalf("unexpected promptpay id: %q", details.PromptPayID)
	}
	if details.PromptPayName != "RAKA GADGET" || details.BankName != "KBank" ||
		details.BankAccount != "xxx-x-x1234-5" || details.BankOwner != "RAKA GADGET" {
		t.Fatalf("unexpected details: %+v", details)
	}
	if details.Note != "" {
		t.Fatalf("an unset field must be empty, got %q", details.Note)
	}
}
