package httpserver

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// ---------------------------------------------------------------------------
// Payloads
// ---------------------------------------------------------------------------

// customerMetaFieldPayload is one entry of GET /customers/meta-fields: the key
// registry that drives the customer form.
type customerMetaFieldPayload struct {
	Key         string   `json:"key"`
	LabelTH     string   `json:"label_th"`
	DataType    string   `json:"data_type"`
	Options     []string `json:"options"`
	IsRequired  bool     `json:"is_required"`
	SortRank    int16    `json:"sort_rank"`
	Description *string  `json:"description"`
}

// customerMetaValue is one answered meta field of a customer. Value stays raw so
// the scalar keeps its JSON type instead of arriving as a string.
type customerMetaValue struct {
	Key      string          `json:"key"`
	LabelTH  string          `json:"label_th"`
	DataType string          `json:"data_type"`
	Value    json.RawMessage `json:"value"`
}

type customerPayload struct {
	Customer *customerProfile `json:"customer"`
}

// customerAuditState is the before/after snapshot written to audit_log. Meta is
// keyed by field key, so a cleared field disappears from the snapshot.
type customerAuditState struct {
	Name         string                     `json:"name"`
	Phone        *string                    `json:"phone"`
	Email        *string                    `json:"email"`
	SocialName   *string                    `json:"social_name"`
	SocialURL    *string                    `json:"social_url"`
	SalesChannel *string                    `json:"sales_channel"`
	Flag         string                     `json:"flag"`
	Notes        *string                    `json:"notes"`
	Meta         map[string]json.RawMessage `json:"meta"`
}

func (f customerMetaField) payload() customerMetaFieldPayload {
	options := f.options
	if options == nil {
		options = []string{}
	}
	return customerMetaFieldPayload{
		Key:         f.key,
		LabelTH:     f.labelTH,
		DataType:    f.dataType,
		Options:     options,
		IsRequired:  f.isRequired,
		SortRank:    f.sortRank,
		Description: f.description,
	}
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

const customerMetaFieldSelect = `SELECT id, key, label_th, data_type, options,
       is_required, is_active, sort_rank, description
FROM customer_meta_fields
ORDER BY sort_rank, key`

const customerMetaValueSelect = `SELECT f.key, f.label_th, f.data_type, v.value::text
FROM customer_meta_values v
JOIN customer_meta_fields f ON f.id = v.field_id
WHERE v.customer_id = $1
ORDER BY f.sort_rank, f.key`

const customerAuditSelect = `SELECT name, phone, email::text, social_name, social_url,
       sales_channel, flag, notes
FROM customers
WHERE id = $1 AND deleted_at IS NULL`

func scanCustomerMetaField(row pgx.Rows) (customerMetaField, error) {
	var field customerMetaField
	err := row.Scan(&field.id, &field.key, &field.labelTH, &field.dataType, &field.options,
		&field.isRequired, &field.isActive, &field.sortRank, &field.description)
	return field, err
}

// loadMetaRegistry reads the whole registry, active or not: inactive fields must
// still be recognised so an old value is neither unknown nor unvalidated.
func (s *salesService) loadMetaRegistry(ctx context.Context, db dbHandle) (metaRegistry, error) {
	fields, err := collectRows(ctx, db, customerMetaFieldSelect, nil, scanCustomerMetaField)
	if err != nil {
		return metaRegistry{}, fmt.Errorf("load customer meta fields: %w", err)
	}
	return newMetaRegistry(fields), nil
}

// MetaFieldRegistry is the registry the write handlers validate against.
func (s *salesService) MetaFieldRegistry(ctx context.Context) (metaRegistry, error) {
	return s.loadMetaRegistry(ctx, s.pool)
}

// MetaFields is GET /customers/meta-fields: active fields only, sort_rank first.
func (s *salesService) MetaFields(ctx context.Context) ([]customerMetaFieldPayload, error) {
	registry, err := s.loadMetaRegistry(ctx, s.pool)
	if err != nil {
		return nil, err
	}

	active := registry.active()
	items := make([]customerMetaFieldPayload, 0, len(active))
	for _, field := range active {
		items = append(items, field.payload())
	}
	return items, nil
}

// customerMetaValues loads the answered fields of one customer, in registry
// order. A field without a row is simply not answered.
func (s *salesService) customerMetaValues(ctx context.Context, db dbHandle, id int64) ([]customerMetaValue, error) {
	values, err := collectRows(ctx, db, customerMetaValueSelect, []any{id}, func(row pgx.Rows) (customerMetaValue, error) {
		var item customerMetaValue
		var raw string
		if err := row.Scan(&item.Key, &item.LabelTH, &item.DataType, &raw); err != nil {
			return item, err
		}
		item.Value = json.RawMessage(raw)
		return item, nil
	})
	if err != nil {
		return nil, fmt.Errorf("customer %d meta values: %w", id, err)
	}
	return values, nil
}

// customerAuditState reads the snapshot audit_log records. forUpdate locks the
// customers row so concurrent patches serialize.
func (s *salesService) customerAuditState(ctx context.Context, db dbHandle, id int64, forUpdate bool) (*customerAuditState, error) {
	query := customerAuditSelect
	if forUpdate {
		query += " FOR UPDATE"
	}

	var state customerAuditState
	err := db.QueryRow(ctx, query, id).Scan(&state.Name, &state.Phone, &state.Email, &state.SocialName,
		&state.SocialURL, &state.SalesChannel, &state.Flag, &state.Notes)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errCustomerNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("customer %d audit state: %w", id, err)
	}

	values, err := s.customerMetaValues(ctx, db, id)
	if err != nil {
		return nil, err
	}
	state.Meta = make(map[string]json.RawMessage, len(values))
	for _, value := range values {
		state.Meta[value.Key] = value.Value
	}
	return &state, nil
}

// writeCustomerMeta applies the plan inside the caller's transaction: null
// deletes the row, a value upserts it on (customer_id, field_id).
func writeCustomerMeta(ctx context.Context, tx pgx.Tx, customerID int64, plan customerMetaPlan, actor *int64) error {
	if plan.clearAll {
		if _, err := tx.Exec(ctx,
			`DELETE FROM customer_meta_values WHERE customer_id = $1`, customerID); err != nil {
			return fmt.Errorf("clear customer %d meta: %w", customerID, err)
		}
	}

	for _, write := range plan.writes {
		if write.null {
			if _, err := tx.Exec(ctx,
				`DELETE FROM customer_meta_values WHERE customer_id = $1 AND field_id = $2`,
				customerID, write.fieldID); err != nil {
				return fmt.Errorf("clear customer %d meta %q: %w", customerID, write.key, err)
			}
			continue
		}

		if _, err := tx.Exec(ctx, `INSERT INTO customer_meta_values (customer_id, field_id, value, updated_by)
			VALUES ($1, $2, $3::jsonb, $4)
			ON CONFLICT (customer_id, field_id) DO UPDATE
			SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
			customerID, write.fieldID, string(write.value), actor); err != nil {
			return fmt.Errorf("write customer %d meta %q: %w", customerID, write.key, err)
		}
	}
	return nil
}

// ---------------------------------------------------------------------------
// Create / update / delete
// ---------------------------------------------------------------------------

// CreateCustomer inserts the customer, writes its meta values and records the
// audit row in one transaction, then returns the same customer object
// GET /customers/{id} answers with.
func (s *salesService) CreateCustomer(ctx context.Context, fields customerFields, registry metaRegistry, actor *int64) (*customerProfile, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin customer create: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var id int64
	err = tx.QueryRow(ctx, `INSERT INTO customers (
        name, phone, email, social_name, social_url, sales_channel, notes, flag
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING id`,
		fields.Name.trimmed(), fields.phoneValue(), fields.emailValue(), fields.SocialName.trimmed(),
		fields.SocialURL.trimmed(), fields.SalesChannel.trimmed(), fields.Notes.trimmed(),
		fields.flagValue()).Scan(&id)
	if err != nil {
		return nil, fmt.Errorf("insert customer: %w", err)
	}

	if err := writeCustomerMeta(ctx, tx, id, fields.metaPlan(registry), actor); err != nil {
		return nil, err
	}

	after, err := s.customerAuditState(ctx, tx, id, false)
	if err != nil {
		return nil, err
	}
	if err := writeAudit(ctx, tx, "customer.create", "customer", id, nil, after, actor); err != nil {
		return nil, err
	}

	profile, err := s.customerProfileByID(ctx, tx, id)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit customer create: %w", err)
	}
	return profile, nil
}

// UpdateCustomer applies a partial customer patch. An empty patch returns the
// current customer without writing an audit row.
func (s *salesService) UpdateCustomer(ctx context.Context, id int64, fields customerFields, registry metaRegistry, actor *int64) (*customerProfile, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin customer update: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	before, err := s.customerAuditState(ctx, tx, id, true)
	if err != nil {
		return nil, err
	}

	assignments := make([]string, 0, 8)
	args := make([]any, 0, 9)

	set := func(column string, value any) {
		args = append(args, value)
		assignments = append(assignments, fmt.Sprintf("%s = $%d", column, len(args)))
	}

	if fields.Name.present {
		set("name", fields.Name.trimmed())
	}
	if fields.Phone.present {
		set("phone", fields.phoneValue())
	}
	if fields.Email.present {
		set("email", fields.emailValue())
	}
	if fields.SocialName.present {
		set("social_name", fields.SocialName.trimmed())
	}
	if fields.SocialURL.present {
		set("social_url", fields.SocialURL.trimmed())
	}
	if fields.SalesChannel.present {
		set("sales_channel", fields.SalesChannel.trimmed())
	}
	if fields.Notes.present {
		set("notes", fields.Notes.trimmed())
	}
	if fields.Flag.present {
		set("flag", fields.flagValue())
	}

	plan := fields.metaPlan(registry)

	if len(assignments) > 0 {
		query := "UPDATE customers SET " + strings.Join(assignments, ", ") +
			fmt.Sprintf(" WHERE id = $%d AND deleted_at IS NULL", len(args)+1)
		tag, err := tx.Exec(ctx, query, append(args, id)...)
		if err != nil {
			return nil, fmt.Errorf("update customer %d: %w", id, err)
		}
		if tag.RowsAffected() != 1 {
			return nil, errCustomerNotFound
		}
	}

	if err := writeCustomerMeta(ctx, tx, id, plan, actor); err != nil {
		return nil, err
	}

	after, err := s.customerAuditState(ctx, tx, id, false)
	if err != nil {
		return nil, err
	}

	changed := len(assignments) > 0 || !plan.empty()

	if changed {
		if err := writeAudit(ctx, tx, "customer.update", "customer", id, before, after, actor); err != nil {
			return nil, err
		}
	}

	profile, err := s.customerProfileByID(ctx, tx, id)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit customer %d update: %w", id, err)
	}
	return profile, nil
}

// DeleteCustomer soft-deletes the customer. A customer that owns orders keeps
// its row, because order history must keep its owner.
func (s *salesService) DeleteCustomer(ctx context.Context, id int64, actor *int64) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin customer delete: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	before, err := s.customerAuditState(ctx, tx, id, true)
	if err != nil {
		return err
	}

	var hasOrders bool
	if err := tx.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM orders WHERE customer_id = $1)`, id).Scan(&hasOrders); err != nil {
		return fmt.Errorf("check customer %d orders: %w", id, err)
	}
	if hasOrders {
		return errCustomerHasOrders
	}

	var deletedAt time.Time
	err = tx.QueryRow(ctx,
		`UPDATE customers SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING deleted_at`,
		id).Scan(&deletedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return errCustomerNotFound
	}
	if err != nil {
		return fmt.Errorf("soft delete customer %d: %w", id, err)
	}

	after := map[string]*string{"deleted_at": s.formatTimestamp(&deletedAt)}
	if err := writeAudit(ctx, tx, "customer.delete", "customer", id, before, after, actor); err != nil {
		return err
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit customer %d delete: %w", id, err)
	}
	return nil
}
