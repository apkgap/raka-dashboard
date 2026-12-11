package httpserver

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"strings"

	"github.com/jackc/pgx/v5"
)

// Payment settings live under one settings row so the shop can change bank
// details without a deploy. The environment variables are the bootstrap
// fallback for a shop that has never saved the row.
const paymentSettingsKey = "payment.promptpay"

// paymentDetailsPayload is GET /api/v1/settings/payment. Every field is always
// present; an unconfigured value is "" and the client hides that block instead
// of the server inventing a placeholder.
type paymentDetailsPayload struct {
	PromptPayID   string `json:"promptpay_id"`
	PromptPayName string `json:"promptpay_name"`
	BankName      string `json:"bank_name"`
	BankAccount   string `json:"bank_account"`
	BankOwner     string `json:"bank_owner"`
	Note          string `json:"note"`
}

// paymentDetails reads payment.promptpay and falls back to the environment only
// when the row does not exist. A row that exists but omits a key leaves that
// field "", because the shop chose the row's contents.
func (s *Server) paymentDetails(ctx context.Context) (paymentDetailsPayload, error) {
	var details paymentDetailsPayload
	var raw []byte

	err := s.pool.QueryRow(ctx,
		`SELECT value FROM settings WHERE key = $1`, paymentSettingsKey).Scan(&raw)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return paymentDetailsFromEnv(), nil
	case err != nil:
		return details, fmt.Errorf("load payment settings: %w", err)
	}

	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &details); err != nil {
			return details, fmt.Errorf("decode payment settings: %w", err)
		}
	}
	return details, nil
}

// paymentDetailsFromEnv is the fallback used when no settings row exists. Each
// variable is trimmed; an unset variable stays "".
func paymentDetailsFromEnv() paymentDetailsPayload {
	trimmed := func(key string) string { return strings.TrimSpace(os.Getenv(key)) }
	details := paymentDetailsPayload{
		PromptPayID:   trimmed("PROMPTPAY_ID"),
		PromptPayName: trimmed("PROMPTPAY_NAME"),
		BankName:      trimmed("BANK_NAME"),
		BankAccount:   trimmed("BANK_ACCOUNT"),
		BankOwner:     trimmed("BANK_OWNER"),
	}
	return details
}

func (s *Server) handlePaymentSettings(w http.ResponseWriter, r *http.Request) {
	details, err := s.paymentDetails(r.Context())
	if err != nil {
		s.salesFailure(w, "payment settings", err)
		return
	}
	writeData(w, http.StatusOK, details)
}
