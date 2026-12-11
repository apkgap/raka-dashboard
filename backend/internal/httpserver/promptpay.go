package httpserver

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"
)

// PromptPay rides on an EMVCo merchant-presented QR. The merchant account
// template is tag 29; sub-tag 00 names the PromptPay AID and sub-tag 01 carries
// the merchant id (a mobile number is rewritten to the 0066 country prefix).
const (
	promptPayAID       = "A000000677010111"
	promptPayCountry   = "TH"
	promptPayCurrency  = "764"
	promptPayMaxAmount = 100000000 // 1,000,000.00 THB, the contract ceiling
)

// promptPayQRPayload is GET /api/v1/payments/promptpay. ref is accepted on the
// query string for the caller's own correlation but is not part of the EMVCo
// payload the example response pins.
type promptPayQRPayload struct {
	Payload      string `json:"payload"`
	AmountSatang int64  `json:"amount_satang"`
}

// promptPayField renders one EMVCo data object: a two-digit tag, a two-digit
// byte length and the value.
func promptPayField(tag, value string) string {
	return tag + fmt.Sprintf("%02d", len(value)) + value
}

// normalizePromptPayID turns the configured id into the 13-digit merchant id
// sub-tag 01 expects. A Thai mobile number (10 digits, leading 0) becomes
// 0066 followed by the last 9 digits; an already-13-digit id is kept as-is.
func normalizePromptPayID(raw string) (string, bool) {
	var digits strings.Builder
	for _, r := range raw {
		if r >= '0' && r <= '9' {
			digits.WriteRune(r)
		}
	}
	id := digits.String()

	switch {
	case len(id) == 10 && id[0] == '0':
		return "0066" + id[1:], true
	case len(id) == 13:
		return id, true
	}
	return "", false
}

// promptPayCRC16 is CRC16-CCITT (poly 0x1021, init 0xFFFF, no reflection, no
// final xor). EMVCo runs it over the payload including the literal "6304" tag.
func promptPayCRC16(data []byte) uint16 {
	crc := uint16(0xFFFF)
	for _, b := range data {
		crc ^= uint16(b) << 8
		for bit := 0; bit < 8; bit++ {
			if crc&0x8000 != 0 {
				crc = (crc << 1) ^ 0x1021
			} else {
				crc <<= 1
			}
		}
	}
	return crc
}

// buildPromptPayPayload assembles the dynamic PromptPay QR payload in EMVCo
// field order: format indicator, point of initiation, merchant account,
// currency, amount, country and finally the CRC.
func buildPromptPayPayload(promptPayID string, amountSatang int64) (string, error) {
	merchantID, ok := normalizePromptPayID(promptPayID)
	if !ok {
		return "", fmt.Errorf("promptpay id %q is not a mobile number or 13-digit merchant id", promptPayID)
	}

	amount := fmt.Sprintf("%d.%02d", amountSatang/100, amountSatang%100)
	merchantAccount := promptPayField("00", promptPayAID) + promptPayField("01", merchantID)

	var payload strings.Builder
	payload.WriteString(promptPayField("00", "01")) // payload format indicator
	payload.WriteString(promptPayField("01", "12")) // dynamic QR: one amount
	payload.WriteString(promptPayField("29", merchantAccount))
	payload.WriteString(promptPayField("53", promptPayCurrency))
	payload.WriteString(promptPayField("54", amount))
	payload.WriteString(promptPayField("58", promptPayCountry))

	body := payload.String()
	crc := promptPayCRC16([]byte(body + "6304"))
	return body + "6304" + fmt.Sprintf("%04X", crc), nil
}

// parsePromptPayAmount reads amount_satang from the query string and enforces
// the contract window 1..100000000 satang.
func parsePromptPayAmount(r *http.Request) (int64, *requestError) {
	raw := strings.TrimSpace(r.URL.Query().Get("amount_satang"))
	if raw == "" {
		return 0, &requestError{
			code:    apiCodeInvalidField,
			message: "amount_satang is required",
			fields:  map[string]string{"amount_satang": "is required"},
		}
	}

	amount, err := strconv.ParseInt(raw, 10, 64)
	if err != nil {
		return 0, &requestError{
			code:    apiCodeInvalidField,
			message: "amount_satang must be an integer number of satang",
			fields:  map[string]string{"amount_satang": "must be an integer number of satang"},
		}
	}
	if amount < 1 || amount > promptPayMaxAmount {
		return 0, &requestError{
			code:    apiCodeInvalidField,
			message: "amount_satang must be between 1 and 100000000",
			fields:  map[string]string{"amount_satang": "must be between 1 and 100000000"},
		}
	}
	return amount, nil
}

func (s *Server) handlePromptPayQR(w http.ResponseWriter, r *http.Request) {
	amount, paramErr := parsePromptPayAmount(r)
	if paramErr != nil {
		writeRequestError(w, paramErr)
		return
	}

	details, err := s.paymentDetails(r.Context())
	if err != nil {
		s.salesFailure(w, "promptpay qr", err)
		return
	}
	if strings.TrimSpace(details.PromptPayID) == "" {
		writeError(w, http.StatusBadRequest, apiCodeInvalidCode,
			"promptpay_id is not configured")
		return
	}

	payload, err := buildPromptPayPayload(details.PromptPayID, amount)
	if err != nil {
		writeError(w, http.StatusBadRequest, apiCodeInvalidCode,
			"promptpay_id must be a mobile number or a 13-digit merchant id")
		return
	}

	writeData(w, http.StatusOK, promptPayQRPayload{Payload: payload, AmountSatang: amount})
}
