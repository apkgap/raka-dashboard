package httpserver

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"net/http"
	"os"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
)

// Payment settings live under one settings row so the shop can change bank
// details without a deploy. The environment variables are the bootstrap
// fallback for a shop that has never saved the row, and for any individual
// field the row still leaves empty.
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

// paymentDetails reads payment.promptpay and falls back to the environment for
// every field the row leaves empty. A missing row falls back to the environment
// wholesale.
func (s *Server) paymentDetails(ctx context.Context) (paymentDetailsPayload, error) {
	var raw []byte

	err := s.pool.QueryRow(ctx,
		`SELECT value FROM settings WHERE key = $1`, paymentSettingsKey).Scan(&raw)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return paymentDetailsFromEnv(), nil
	case err != nil:
		return paymentDetailsPayload{}, fmt.Errorf("load payment settings: %w", err)
	}

	values := map[string]string{}
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &values); err != nil {
			return paymentDetailsPayload{}, fmt.Errorf("decode payment settings: %w", err)
		}
	}
	return paymentDetailsFromMap(values), nil
}

// paymentDetailsFromEnv is the fallback used for a field the row does not hold.
// Each variable is trimmed; an unset variable stays "".
func paymentDetailsFromEnv() paymentDetailsPayload {
	trimmed := func(key string) string { return strings.TrimSpace(os.Getenv(key)) }
	return paymentDetailsPayload{
		PromptPayID:   trimmed("PROMPTPAY_ID"),
		PromptPayName: trimmed("PROMPTPAY_NAME"),
		BankName:      trimmed("BANK_NAME"),
		BankAccount:   trimmed("BANK_ACCOUNT"),
		BankOwner:     trimmed("BANK_OWNER"),
	}
}

// paymentDetailsFromMap overlays the stored row on the environment fallback: a
// field that is absent or blank in the row uses its environment value, while
// note has no environment source and stays empty when unset.
func paymentDetailsFromMap(values map[string]string) paymentDetailsPayload {
	env := paymentDetailsFromEnv()
	field := func(key, fallback string) string {
		if value, ok := values[key]; ok && strings.TrimSpace(value) != "" {
			return value
		}
		return fallback
	}
	return paymentDetailsPayload{
		PromptPayID:   field("promptpay_id", env.PromptPayID),
		PromptPayName: field("promptpay_name", env.PromptPayName),
		BankName:      field("bank_name", env.BankName),
		BankAccount:   field("bank_account", env.BankAccount),
		BankOwner:     field("bank_owner", env.BankOwner),
		Note:          values["note"],
	}
}

// paymentSettingsUpdate is the PATCH body. Every key is optional; an explicit
// null removes that key from the stored row.
type paymentSettingsUpdate struct {
	PromptPayID   optionalText `json:"promptpay_id"`
	PromptPayName optionalText `json:"promptpay_name"`
	BankName      optionalText `json:"bank_name"`
	BankAccount   optionalText `json:"bank_account"`
	BankOwner     optionalText `json:"bank_owner"`
	Note          optionalText `json:"note"`
}

// changes turns the parsed body into per-key writes: nil means "delete the
// key", a non-nil pointer means "store this trimmed value". Absent keys are
// left out so a jsonb merge keeps them. Invalid types and format problems are
// returned as per-field messages.
func (u paymentSettingsUpdate) changes() (map[string]*string, map[string]string) {
	changes := make(map[string]*string)
	problems := make(map[string]string)

	apply := func(key string, field optionalText, normalize func(string) (string, bool), invalidMessage string) {
		if !field.present {
			return
		}
		if field.null {
			changes[key] = nil
			return
		}
		if field.invalid {
			problems[key] = "must be a string"
			return
		}
		value := strings.TrimSpace(field.value)
		if normalize != nil {
			normalized, ok := normalize(value)
			if !ok {
				problems[key] = invalidMessage
				return
			}
			value = normalized
		}
		stored := value
		changes[key] = &stored
	}

	apply("promptpay_id", u.PromptPayID, normalizePaymentPromptPayID,
		"must be a Thai mobile number (10 digits starting with 0) or a 13-digit id")
	apply("promptpay_name", u.PromptPayName, nil, "")
	apply("bank_name", u.BankName, nil, "")
	apply("bank_account", u.BankAccount, normalizePaymentBankAccount,
		"must be at most 40 characters using digits, spaces and -")
	apply("bank_owner", u.BankOwner, nil, "")
	apply("note", u.Note, nil, "")

	return changes, problems
}

// normalizePaymentPromptPayID trims a promptpay id, drops separators, and keeps
// only a Thai mobile (10 digits starting with 0) or a 13-digit merchant id.
// Blank input is valid and stored as an empty value.
func normalizePaymentPromptPayID(raw string) (string, bool) {
	value := strings.TrimSpace(raw)
	if value == "" {
		return "", true
	}

	var digits strings.Builder
	for _, r := range value {
		switch {
		case r == '-' || r == ' ':
			continue
		case r >= '0' && r <= '9':
			digits.WriteRune(r)
		default:
			return "", false
		}
	}

	id := digits.String()
	switch {
	case len(id) == 10 && id[0] == '0':
		return id, true
	case len(id) == 13:
		return id, true
	}
	return "", false
}

// normalizePaymentBankAccount trims a bank account and accepts at most 40
// characters drawn from digits, spaces and dashes. Blank input is valid.
func normalizePaymentBankAccount(raw string) (string, bool) {
	value := strings.TrimSpace(raw)
	if value == "" {
		return "", true
	}
	if utf8.RuneCountInString(value) > 40 {
		return "", false
	}
	for _, r := range value {
		if (r >= '0' && r <= '9') || r == '-' || r == ' ' {
			continue
		}
		return "", false
	}
	return value, true
}

func (s *Server) handlePaymentSettings(w http.ResponseWriter, r *http.Request) {
	details, err := s.paymentDetails(r.Context())
	if err != nil {
		s.salesFailure(w, "payment settings", err)
		return
	}
	writeData(w, http.StatusOK, details)
}

func (s *Server) handlePaymentSettingsUpdate(w http.ResponseWriter, r *http.Request) {
	var body paymentSettingsUpdate
	if err := decodeJSON(w, r, &body); err != nil {
		writeError(w, http.StatusBadRequest, apiCodeInvalidJSON,
			"request body must be a single JSON object")
		return
	}

	changes, problems := body.changes()
	if len(problems) > 0 {
		writeErrorFields(w, http.StatusBadRequest, apiCodeInvalidField,
			"one or more payment settings fields are invalid", problems)
		return
	}

	details, err := s.updatePaymentSettings(r.Context(), changes)
	if err != nil {
		s.salesFailure(w, "update payment settings", err)
		return
	}
	writeData(w, http.StatusOK, details)
}

// updatePaymentSettings merges the requested keys into the stored row and
// records the before/after snapshot in audit_log inside one transaction.
func (s *Server) updatePaymentSettings(ctx context.Context, changes map[string]*string) (paymentDetailsPayload, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return paymentDetailsPayload{}, fmt.Errorf("begin payment settings update: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var raw []byte
	err = tx.QueryRow(ctx,
		`SELECT value FROM settings WHERE key = $1 FOR UPDATE`, paymentSettingsKey).Scan(&raw)

	values := map[string]string{}
	var before any
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		// No row yet: the before snapshot is null so the audit trail shows the
		// row being created.
	case err != nil:
		return paymentDetailsPayload{}, fmt.Errorf("lock payment settings: %w", err)
	default:
		if len(raw) > 0 {
			if err := json.Unmarshal(raw, &values); err != nil {
				return paymentDetailsPayload{}, fmt.Errorf("decode payment settings: %w", err)
			}
		}
		before = clonePaymentValues(values)
	}

	for key, value := range changes {
		if value == nil {
			delete(values, key)
			continue
		}
		values[key] = *value
	}

	encoded, err := json.Marshal(values)
	if err != nil {
		return paymentDetailsPayload{}, fmt.Errorf("encode payment settings: %w", err)
	}

	actor := actorID(ctx)
	if _, err := tx.Exec(ctx, `INSERT INTO settings (key, value, updated_by, updated_at)
		VALUES ($1, $2::jsonb, $3, now())
		ON CONFLICT (key) DO UPDATE
		SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
		paymentSettingsKey, string(encoded), actor); err != nil {
		return paymentDetailsPayload{}, fmt.Errorf("upsert payment settings: %w", err)
	}

	if err := writePaymentSettingsAudit(ctx, tx, before, values, actor); err != nil {
		return paymentDetailsPayload{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return paymentDetailsPayload{}, fmt.Errorf("commit payment settings update: %w", err)
	}

	return paymentDetailsFromMap(values), nil
}

// clonePaymentValues copies a stored map so the audit "before" snapshot is not
// mutated by the merge that follows.
func clonePaymentValues(values map[string]string) map[string]string {
	clone := make(map[string]string, len(values))
	maps.Copy(clone, values)
	return clone
}

// writePaymentSettingsAudit appends the settings.payment row inside the update
// transaction. entity_id is the settings key so the trail points at the row.
func writePaymentSettingsAudit(ctx context.Context, tx pgx.Tx, before, after any, actor *int64) error {
	encode := func(value any) (any, error) {
		if value == nil {
			return nil, nil
		}
		encoded, err := json.Marshal(value)
		if err != nil {
			return nil, err
		}
		return string(encoded), nil
	}

	beforeJSON, err := encode(before)
	if err != nil {
		return fmt.Errorf("encode payment settings before: %w", err)
	}
	afterJSON, err := encode(after)
	if err != nil {
		return fmt.Errorf("encode payment settings after: %w", err)
	}

	if _, err := tx.Exec(ctx, `INSERT INTO audit_log (actor_id, action, entity, entity_id, before, after)
		VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)`,
		actor, "settings.payment", "settings", paymentSettingsKey, beforeJSON, afterJSON); err != nil {
		return fmt.Errorf("audit settings.payment: %w", err)
	}
	return nil
}
