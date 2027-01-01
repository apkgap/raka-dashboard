package httpserver

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
)

// Sentinel failures a handler turns into a contract error code. Everything else
// is a 500.
var (
	errCustomerNotFound  = errors.New("customer not found")
	errCustomerHasOrders = errors.New("customer still owns orders")
	errOrderNotFound     = errors.New("order not found")
	errMergeHasOrders    = errors.New("customer still owns orders")
)

// unknownCodeError reports a dimension code that has no row in its table.
type unknownCodeError struct {
	field string
	code  string
}

func (e *unknownCodeError) Error() string {
	return fmt.Sprintf("%s code %q is not a known dimension value", e.field, e.code)
}

// dbHandle is satisfied by both *pgxpool.Pool and pgx.Tx, so the read helpers
// work inside and outside a transaction.
type dbHandle interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}

// salesService holds the ad-hoc SQL for customers, orders, dispositions, reports
// and operations. sqlc is not used for this surface, mirroring
// workbook_handlers.go.
type salesService struct {
	pool *pgxpool.Pool
	loc  *time.Location
}

func newSalesService(pool *pgxpool.Pool) *salesService {
	return &salesService{pool: pool, loc: bangkokLocation()}
}

// bangkokLocation is the reporting timezone. time/tzdata is linked by
// report_handlers.go, so the fixed zone is only a defensive fallback.
func bangkokLocation() *time.Location {
	loc, err := time.LoadLocation("Asia/Bangkok")
	if err != nil {
		return time.FixedZone("ICT", 7*60*60)
	}
	return loc
}

func (s *salesService) formatTimestamp(value *time.Time) *string {
	if value == nil {
		return nil
	}
	formatted := value.In(s.loc).Format(time.RFC3339)
	return &formatted
}

func collectRows[T any](ctx context.Context, db dbHandle, query string, args []any, scan func(pgx.Rows) (T, error)) ([]T, error) {
	rows, err := db.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]T, 0)
	for rows.Next() {
		item, err := scan(rows)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return items, nil
}

// actorID is the audit_log actor: the logged-in user, or NULL when the request
// somehow reached the service without one.
func actorID(ctx context.Context) *int64 {
	user, ok := auth.UserFromContext(ctx)
	if !ok || user == nil {
		return nil
	}
	id := user.ID
	return &id
}

// writeAudit appends one audit_log row inside the caller's transaction. before
// is nil for actions that only add something.
func writeAudit(ctx context.Context, tx pgx.Tx, action, entity string, entityID int64, before, after any, actor *int64) error {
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
		return fmt.Errorf("encode %s before: %w", action, err)
	}
	afterJSON, err := encode(after)
	if err != nil {
		return fmt.Errorf("encode %s after: %w", action, err)
	}

	if _, err := tx.Exec(ctx, `INSERT INTO audit_log (actor_id, action, entity, entity_id, before, after)
		VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)`,
		actor, action, entity, strconv.FormatInt(entityID, 10), beforeJSON, afterJSON); err != nil {
		return fmt.Errorf("audit %s: %w", action, err)
	}
	return nil
}

// ---------------------------------------------------------------------------
// Payloads
// ---------------------------------------------------------------------------

type pagePayload[T any] struct {
	Items []T   `json:"items"`
	Page  int   `json:"page"`
	Limit int   `json:"limit"`
	Total int64 `json:"total"`
}

type itemsPayload[T any] struct {
	Items []T `json:"items"`
}

type dimensionsPayload struct {
	Genders           []genderDimension           `json:"genders"`
	PriceGrades       []priceGradeDimension       `json:"price_grades"`
	UrgencyGrades     []urgencyGradeDimension     `json:"urgency_grades"`
	TalkGrades        []talkGradeDimension        `json:"talk_grades"`
	CustomerTypes     []customerTypeDimension     `json:"customer_types"`
	RelationshipTypes []relationshipTypeDimension `json:"relationship_types"`
	DeliveryChannels  []deliveryChannelDimension  `json:"delivery_channels"`
	PaymentMethods    []paymentMethodDimension    `json:"payment_methods"`
	SalesSources      []salesSourceDimension      `json:"sales_sources"`
	DispositionTypes  []dispositionTypeDimension  `json:"disposition_types"`
}

type genderDimension struct {
	ID       int16  `json:"id"`
	Code     string `json:"code"`
	LabelTH  string `json:"label_th"`
	SortRank int16  `json:"sort_rank"`
}

type priceGradeDimension struct {
	ID                    int16   `json:"id"`
	Code                  string  `json:"code"`
	LabelTH               string  `json:"label_th"`
	Description           *string `json:"description"`
	RoundsMin             *int16  `json:"rounds_min"`
	RoundsMax             *int16  `json:"rounds_max"`
	TypicalDiscountSatang *int64  `json:"typical_discount_satang"`
	MinMarginPct          float64 `json:"min_margin_pct"`
	Severity              int16   `json:"severity"`
}

type urgencyGradeDimension struct {
	ID       int16  `json:"id"`
	Code     string `json:"code"`
	LabelTH  string `json:"label_th"`
	SLAHours int16  `json:"sla_hours"`
	Severity int16  `json:"severity"`
}

type talkGradeDimension struct {
	ID                 int16  `json:"id"`
	Code               string `json:"code"`
	LabelTH            string `json:"label_th"`
	RiskLevel          string `json:"risk_level"`
	RequiresPrepayment bool   `json:"requires_prepayment"`
	Severity           int16  `json:"severity"`
}

type customerTypeDimension struct {
	ID         int16  `json:"id"`
	Code       string `json:"code"`
	LabelTH    string `json:"label_th"`
	IsReseller bool   `json:"is_reseller"`
	IsRepeat   bool   `json:"is_repeat"`
}

type relationshipTypeDimension struct {
	ID      int16  `json:"id"`
	Code    string `json:"code"`
	LabelTH string `json:"label_th"`
}

type deliveryChannelDimension struct {
	ID            int16  `json:"id"`
	Code          string `json:"code"`
	LabelTH       string `json:"label_th"`
	NeedsTracking bool   `json:"needs_tracking"`
}

type paymentMethodDimension struct {
	ID      int16  `json:"id"`
	Code    string `json:"code"`
	LabelTH string `json:"label_th"`
	Kind    string `json:"kind"`
}

type salesSourceDimension struct {
	ID      int16  `json:"id"`
	Code    string `json:"code"`
	LabelTH string `json:"label_th"`
}

type dispositionTypeDimension struct {
	ID         int16  `json:"id"`
	Code       string `json:"code"`
	LabelTH    string `json:"label_th"`
	IsNegative bool   `json:"is_negative"`
}

type customerListItem struct {
	ID                    int64   `json:"id"`
	Slug                  string  `json:"slug"`
	Name                  string  `json:"name"`
	Phone                 *string `json:"phone"`
	GenderLabel           *string `json:"gender_label"`
	PriceGradeCode        *string `json:"price_grade_code"`
	PriceGradeLabel       *string `json:"price_grade_label"`
	TalkGradeCode         *string `json:"talk_grade_code"`
	TalkGradeLabel        *string `json:"talk_grade_label"`
	UrgencyGradeCode      *string  `json:"urgency_grade_code"`
	UrgencyGradeLabel     *string  `json:"urgency_grade_label"`
	OverallGrade          *string  `json:"overall_grade"`
	OverallScore          *float64 `json:"overall_score"`
	OverallNote           *string  `json:"overall_note"`
	CustomerTypeLabel     *string  `json:"customer_type_label"`
	PreferredChannelLabel *string `json:"preferred_channel_label"`
	OrdersCount           int64   `json:"orders_count"`
	RevenueSatang         int64   `json:"revenue_satang"`
	LastPurchaseOn        *string `json:"last_purchase_on"`
	Flag                  string  `json:"flag"`
	DispositionsCount     int64   `json:"dispositions_count"`
	CreatedByAI           bool    `json:"created_by_ai"`
}

type customerProfile struct {
	ID                    int64   `json:"id"`
	Slug                  string  `json:"slug"`
	Name                  string  `json:"name"`
	Phone                 *string `json:"phone"`
	Email                 *string `json:"email"`
	SocialName            *string `json:"social_name"`
	SocialURL             *string `json:"social_url"`
	SalesChannel          *string `json:"sales_channel"`
	Flag                  string  `json:"flag"`
	FlagNote              *string `json:"flag_note"`
	Notes                 *string `json:"notes"`
	TraitsSource          *string `json:"traits_source"`
	TraitsUpdatedAt       *string `json:"traits_updated_at"`
	GenderCode            *string `json:"gender_code"`
	GenderLabel           *string `json:"gender_label"`
	PriceGradeCode        *string `json:"price_grade_code"`
	PriceGradeLabel       *string `json:"price_grade_label"`
	UrgencyGradeCode      *string `json:"urgency_grade_code"`
	UrgencyGradeLabel     *string `json:"urgency_grade_label"`
	TalkGradeCode         *string  `json:"talk_grade_code"`
	TalkGradeLabel        *string  `json:"talk_grade_label"`
	OverallGrade          *string  `json:"overall_grade"`
	OverallScore          *float64 `json:"overall_score"`
	OverallNote           *string  `json:"overall_note"`
	CustomerTypeCode      *string  `json:"customer_type_code"`
	CustomerTypeLabel     *string `json:"customer_type_label"`
	RelationshipCode      *string `json:"relationship_code"`
	RelationshipLabel     *string `json:"relationship_label"`
	PreferredChannelCode  *string `json:"preferred_channel_code"`
	PreferredChannelLabel *string `json:"preferred_channel_label"`
	PreferredPaymentCode  *string `json:"preferred_payment_code"`
	PreferredPaymentLabel *string `json:"preferred_payment_label"`
	OrdersCount           int64   `json:"orders_count"`
	QtyTotal              int64   `json:"qty_total"`
	RevenueSatang         int64   `json:"revenue_satang"`
	PaidSatang            int64   `json:"paid_satang"`
	CostSatang            int64   `json:"cost_satang"`
	ProfitSatang          int64   `json:"profit_satang"`
	AverageOrderSatang    int64   `json:"average_order_satang"`
	LastPurchaseOn        *string `json:"last_purchase_on"`
	DispositionsCount     int64   `json:"dispositions_count"`
	ChatThreadsCount      int64   `json:"chat_threads_count"`
	CreatedByAI           bool    `json:"created_by_ai"`
	CreatedAt             *string `json:"created_at"`
	UpdatedAt             *string `json:"updated_at"`
	// Meta holds one entry per answered custom field, in registry order. The
	// array is always present so a client can render the form without a nil check.
	Meta []customerMetaValue `json:"meta"`
}

type customerOrderSummary struct {
	orderSummary
	Items []orderItemLine `json:"items"`
}

type customerDetailPayload struct {
	Customer     *customerProfile       `json:"customer"`
	Orders       []customerOrderSummary `json:"orders"`
	ChatThreads  []chatThreadSummary    `json:"chat_threads"`
	Dispositions []dispositionItem      `json:"dispositions"`
}

type chatThreadSummary struct {
	ID          int64   `json:"id"`
	Platform    string  `json:"platform"`
	DisplayName string  `json:"display_name"`
	ExternalRef *string `json:"external_ref"`
	FirstSeenOn *string `json:"first_seen_on"`
	LastSeenOn  *string `json:"last_seen_on"`
	IsPrimary   bool    `json:"is_primary"`
}

type mergeResult struct {
	MovedThreads      int64 `json:"moved_threads"`
	MovedDispositions int64 `json:"moved_dispositions"`
}

// ---------------------------------------------------------------------------
// Dimensions
// ---------------------------------------------------------------------------

func (s *salesService) Dimensions(ctx context.Context) (*dimensionsPayload, error) {
	payload := &dimensionsPayload{}

	genders, err := collectRows(ctx, s.pool,
		`SELECT id, code, label_th, sort_rank FROM genders ORDER BY sort_rank, code`, nil,
		func(row pgx.Rows) (genderDimension, error) {
			var item genderDimension
			err := row.Scan(&item.ID, &item.Code, &item.LabelTH, &item.SortRank)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("genders: %w", err)
	}
	payload.Genders = genders

	priceGrades, err := collectRows(ctx, s.pool,
		`SELECT id, code, label_th, description, rounds_min, rounds_max,
		        typical_discount_satang, min_margin_pct::float8, severity
		 FROM price_grades ORDER BY severity, code`, nil,
		func(row pgx.Rows) (priceGradeDimension, error) {
			var item priceGradeDimension
			err := row.Scan(&item.ID, &item.Code, &item.LabelTH, &item.Description, &item.RoundsMin,
				&item.RoundsMax, &item.TypicalDiscountSatang, &item.MinMarginPct, &item.Severity)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("price grades: %w", err)
	}
	payload.PriceGrades = priceGrades

	urgencyGrades, err := collectRows(ctx, s.pool,
		`SELECT id, code, label_th, sla_hours, severity FROM urgency_grades ORDER BY severity, code`, nil,
		func(row pgx.Rows) (urgencyGradeDimension, error) {
			var item urgencyGradeDimension
			err := row.Scan(&item.ID, &item.Code, &item.LabelTH, &item.SLAHours, &item.Severity)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("urgency grades: %w", err)
	}
	payload.UrgencyGrades = urgencyGrades

	talkGrades, err := collectRows(ctx, s.pool,
		`SELECT id, code, label_th, risk_level, requires_prepayment, severity
		 FROM talk_grades ORDER BY severity, code`, nil,
		func(row pgx.Rows) (talkGradeDimension, error) {
			var item talkGradeDimension
			err := row.Scan(&item.ID, &item.Code, &item.LabelTH, &item.RiskLevel, &item.RequiresPrepayment, &item.Severity)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("talk grades: %w", err)
	}
	payload.TalkGrades = talkGrades

	customerTypes, err := collectRows(ctx, s.pool,
		`SELECT id, code, label_th, is_reseller, is_repeat FROM customer_types ORDER BY sort_rank, code`, nil,
		func(row pgx.Rows) (customerTypeDimension, error) {
			var item customerTypeDimension
			err := row.Scan(&item.ID, &item.Code, &item.LabelTH, &item.IsReseller, &item.IsRepeat)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("customer types: %w", err)
	}
	payload.CustomerTypes = customerTypes

	relationshipTypes, err := collectRows(ctx, s.pool,
		`SELECT id, code, label_th FROM relationship_types ORDER BY sort_rank, code`, nil,
		func(row pgx.Rows) (relationshipTypeDimension, error) {
			var item relationshipTypeDimension
			err := row.Scan(&item.ID, &item.Code, &item.LabelTH)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("relationship types: %w", err)
	}
	payload.RelationshipTypes = relationshipTypes

	deliveryChannels, err := collectRows(ctx, s.pool,
		`SELECT id, code, label_th, needs_tracking FROM delivery_channels ORDER BY sort_rank, code`, nil,
		func(row pgx.Rows) (deliveryChannelDimension, error) {
			var item deliveryChannelDimension
			err := row.Scan(&item.ID, &item.Code, &item.LabelTH, &item.NeedsTracking)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("delivery channels: %w", err)
	}
	payload.DeliveryChannels = deliveryChannels

	paymentMethods, err := collectRows(ctx, s.pool,
		`SELECT id, code, label_th, kind FROM payment_methods ORDER BY sort_rank, code`, nil,
		func(row pgx.Rows) (paymentMethodDimension, error) {
			var item paymentMethodDimension
			err := row.Scan(&item.ID, &item.Code, &item.LabelTH, &item.Kind)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("payment methods: %w", err)
	}
	payload.PaymentMethods = paymentMethods

	salesSources, err := collectRows(ctx, s.pool,
		`SELECT id, code, label_th FROM sales_sources ORDER BY sort_rank, code`, nil,
		func(row pgx.Rows) (salesSourceDimension, error) {
			var item salesSourceDimension
			err := row.Scan(&item.ID, &item.Code, &item.LabelTH)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("sales sources: %w", err)
	}
	payload.SalesSources = salesSources

	dispositionTypes, err := collectRows(ctx, s.pool,
		`SELECT id, code, label_th, is_negative FROM disposition_types ORDER BY sort_rank, code`, nil,
		func(row pgx.Rows) (dispositionTypeDimension, error) {
			var item dispositionTypeDimension
			err := row.Scan(&item.ID, &item.Code, &item.LabelTH, &item.IsNegative)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("disposition types: %w", err)
	}
	payload.DispositionTypes = dispositionTypes

	return payload, nil
}

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------

const customerProfileSelect = `SELECT v.id, c.slug, v.name, v.phone, v.email::text, v.social_name, v.social_url,
       c.sales_channel, c.overall_grade, c.overall_score::float8, c.overall_note,
       v.flag, v.flag_note, v.notes, v.traits_source, v.traits_updated_at,
       v.gender_code, v.gender_label,
       v.price_grade_code, v.price_grade_label,
       v.urgency_grade_code, v.urgency_grade_label,
       v.talk_grade_code, v.talk_grade_label,
       v.customer_type_code, v.customer_type_label,
       v.relationship_code, v.relationship_label,
       v.preferred_channel_code, v.preferred_channel_label,
       v.preferred_payment_code, v.preferred_payment_label,
       v.orders_count, v.qty_total, v.revenue_satang, v.paid_satang, v.cost_satang, v.profit_satang,
       v.average_order_satang, to_char(v.last_purchase_on, 'YYYY-MM-DD'),
       v.dispositions_count, v.chat_threads_count, c.created_by_ai, v.created_at, v.updated_at
FROM v_customer_360 v
JOIN customers c ON c.id = v.id`

func (s *salesService) scanCustomerProfile(row pgx.Row) (*customerProfile, error) {
	var profile customerProfile
	var traitsUpdatedAt *time.Time
	var createdAt, updatedAt time.Time

	err := row.Scan(
		&profile.ID, &profile.Slug, &profile.Name, &profile.Phone, &profile.Email, &profile.SocialName, &profile.SocialURL,
		&profile.SalesChannel, &profile.OverallGrade, &profile.OverallScore, &profile.OverallNote,
		&profile.Flag, &profile.FlagNote, &profile.Notes, &profile.TraitsSource, &traitsUpdatedAt,
		&profile.GenderCode, &profile.GenderLabel,
		&profile.PriceGradeCode, &profile.PriceGradeLabel,
		&profile.UrgencyGradeCode, &profile.UrgencyGradeLabel,
		&profile.TalkGradeCode, &profile.TalkGradeLabel,
		&profile.CustomerTypeCode, &profile.CustomerTypeLabel,
		&profile.RelationshipCode, &profile.RelationshipLabel,
		&profile.PreferredChannelCode, &profile.PreferredChannelLabel,
		&profile.PreferredPaymentCode, &profile.PreferredPaymentLabel,
		&profile.OrdersCount, &profile.QtyTotal, &profile.RevenueSatang, &profile.PaidSatang,
		&profile.CostSatang, &profile.ProfitSatang, &profile.AverageOrderSatang, &profile.LastPurchaseOn,
		&profile.DispositionsCount, &profile.ChatThreadsCount, &profile.CreatedByAI, &createdAt, &updatedAt,
	)
	if err != nil {
		return nil, err
	}

	profile.TraitsUpdatedAt = s.formatTimestamp(traitsUpdatedAt)
	profile.CreatedAt = s.formatTimestamp(&createdAt)
	profile.UpdatedAt = s.formatTimestamp(&updatedAt)
	return &profile, nil
}

func (s *salesService) ResolveCustomerID(ctx context.Context, ref string) (int64, error) {
	ref = strings.TrimSpace(ref)
	if ref == "" {
		return 0, errCustomerNotFound
	}
	var id int64
	err := s.pool.QueryRow(ctx, `SELECT id FROM customers WHERE slug = $1 AND deleted_at IS NULL`, ref).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, errCustomerNotFound
	}
	if err != nil {
		return 0, fmt.Errorf("resolve customer slug %q: %w", ref, err)
	}
	return id, nil
}

func (s *salesService) customerProfileByID(ctx context.Context, db dbHandle, id int64) (*customerProfile, error) {
	profile, err := s.scanCustomerProfile(db.QueryRow(ctx, customerProfileSelect+` WHERE v.id = $1`, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errCustomerNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("customer %d: %w", id, err)
	}

	// The profile is the one place meta travels with: the detail endpoint, the
	// create/update responses and PATCH /customers/{id}/traits all use it.
	meta, err := s.customerMetaValues(ctx, db, id)
	if err != nil {
		return nil, err
	}
	profile.Meta = meta

	return profile, nil
}

func (s *salesService) customerListWhere(params customerListParams) (string, []any) {
	clauses := make([]string, 0, 6)
	args := make([]any, 0, 7)

	add := func(clause string, value any) {
		args = append(args, value)
		clauses = append(clauses, fmt.Sprintf(clause, len(args)))
	}

	if params.query != "" {
		add(`v.name ILIKE '%%' || $%d || '%%'`, params.query)
	}
	if params.priceGrade != "" {
		add(`v.price_grade_code = $%d`, params.priceGrade)
	}
	if params.talkGrade != "" {
		add(`v.talk_grade_code = $%d`, params.talkGrade)
	}
	if params.urgencyGrade != "" {
		add(`v.urgency_grade_code = $%d`, params.urgencyGrade)
	}
	if params.customerType != "" {
		add(`v.customer_type_code = $%d`, params.customerType)
	}
	if params.channel != "" {
		add(`v.preferred_channel_code = $%d`, params.channel)
	}
	if params.createdByAI != nil {
		add(`c.created_by_ai = $%d`, *params.createdByAI)
	}

	if len(clauses) == 0 {
		return "", args
	}
	return " WHERE " + strings.Join(clauses, " AND "), args
}

func (s *salesService) Customers(ctx context.Context, params customerListParams) (*pagePayload[customerListItem], error) {
	where, args := s.customerListWhere(params)

	var total int64
	if err := s.pool.QueryRow(ctx, `SELECT count(*) FROM v_customer_360 v JOIN customers c ON c.id = v.id`+where, args...).Scan(&total); err != nil {
		return nil, fmt.Errorf("count customers: %w", err)
	}

	orderBy := "v.revenue_satang " + sqlDir(params.dir, "DESC") + ", v.name ASC, v.id ASC"
	switch params.sort {
	case "orders":
		orderBy = "v.orders_count " + sqlDir(params.dir, "DESC") + ", v.revenue_satang DESC, v.id ASC"
	case "recent":
		orderBy = "v.last_purchase_on " + sqlDir(params.dir, "DESC") + " NULLS LAST, v.name ASC, v.id ASC"
	case "name":
		orderBy = "v.name " + sqlDir(params.dir, "ASC") + ", v.id ASC"
	case "overall_grade":
		orderBy = "c.overall_score " + sqlDir(params.dir, "DESC") + " NULLS LAST, v.revenue_satang DESC, v.id ASC"
	case "price_grade":
		orderBy = "v.price_grade_code " + sqlDir(params.dir, "ASC") + " NULLS LAST, v.revenue_satang DESC, v.id ASC"
	case "talk_grade":
		orderBy = "v.talk_grade_code " + sqlDir(params.dir, "ASC") + " NULLS LAST, v.revenue_satang DESC, v.id ASC"
	case "urgency_grade":
		orderBy = "v.urgency_grade_code " + sqlDir(params.dir, "ASC") + " NULLS LAST, v.revenue_satang DESC, v.id ASC"
	}

	query := `SELECT v.id, c.slug, v.name, v.phone, v.gender_label,
       v.price_grade_code, v.price_grade_label, v.talk_grade_code, v.talk_grade_label,
       v.urgency_grade_code, v.urgency_grade_label, c.overall_grade, c.overall_score::float8, c.overall_note,
       v.customer_type_label, v.preferred_channel_label,
       v.orders_count, v.revenue_satang, to_char(v.last_purchase_on, 'YYYY-MM-DD'),
       v.flag, v.dispositions_count, c.created_by_ai
FROM v_customer_360 v
JOIN customers c ON c.id = v.id` + where + " ORDER BY " + orderBy +
		fmt.Sprintf(" LIMIT $%d OFFSET $%d", len(args)+1, len(args)+2)

	pageArgs := append(append([]any{}, args...), params.limit, (params.page-1)*params.limit)

	items, err := collectRows(ctx, s.pool, query, pageArgs, func(row pgx.Rows) (customerListItem, error) {
		var item customerListItem
		err := row.Scan(&item.ID, &item.Slug, &item.Name, &item.Phone, &item.GenderLabel,
			&item.PriceGradeCode, &item.PriceGradeLabel, &item.TalkGradeCode, &item.TalkGradeLabel,
			&item.UrgencyGradeCode, &item.UrgencyGradeLabel, &item.OverallGrade, &item.OverallScore, &item.OverallNote,
			&item.CustomerTypeLabel, &item.PreferredChannelLabel,
			&item.OrdersCount, &item.RevenueSatang, &item.LastPurchaseOn,
			&item.Flag, &item.DispositionsCount, &item.CreatedByAI)
		return item, err
	})
	if err != nil {
		return nil, fmt.Errorf("list customers: %w", err)
	}

	return &pagePayload[customerListItem]{
		Items: items,
		Page:  params.page,
		Limit: params.limit,
		Total: total,
	}, nil
}

func (s *salesService) Customer(ctx context.Context, id int64) (*customerDetailPayload, error) {
	profile, err := s.customerProfileByID(ctx, s.pool, id)
	if err != nil {
		return nil, err
	}

	rawOrders, err := collectRows(ctx, s.pool,
		orderSummarySelect+` WHERE v.customer_id = $1 ORDER BY v.sale_date DESC, v.id DESC LIMIT 100`, []any{id},
		s.scanOrderSummary)
	if err != nil {
		return nil, fmt.Errorf("customer %d orders: %w", id, err)
	}

	orders := make([]customerOrderSummary, len(rawOrders))
	orderIndex := make(map[int64]int, len(rawOrders))
	orderIDs := make([]int64, len(rawOrders))
	for i, o := range rawOrders {
		orders[i] = customerOrderSummary{
			orderSummary: o,
			Items:        []orderItemLine{},
		}
		orderIndex[o.ID] = i
		orderIDs[i] = o.ID
	}

	if len(orderIDs) > 0 {
		itemRows, err := s.pool.Query(ctx, `
			SELECT oi.id, oi.order_id, oi.product_id, p.slug, oi.name_snapshot, oi.sku_snapshot, oi.qty,
			       oi.unit_price_satang, oi.unit_cost_satang, oi.line_price_satang, oi.line_cost_satang,
			       oi.cost_source, oi.notes
			FROM order_items oi
			LEFT JOIN products p ON p.id = oi.product_id
			WHERE oi.order_id = ANY($1)
			ORDER BY oi.id
		`, orderIDs)
		if err != nil {
			return nil, fmt.Errorf("customer %d order items: %w", id, err)
		}
		defer itemRows.Close()

		for itemRows.Next() {
			var orderID int64
			var item orderItemLine
			if err := itemRows.Scan(
				&item.ID, &orderID, &item.ProductID, &item.ProductSlug, &item.Name, &item.SKU, &item.Qty,
				&item.UnitPriceSatang, &item.UnitCostSatang, &item.LinePriceSatang, &item.LineCostSatang,
				&item.CostSource, &item.Notes,
			); err != nil {
				return nil, fmt.Errorf("scan customer %d order item: %w", id, err)
			}
			if idx, ok := orderIndex[orderID]; ok {
				orders[idx].Items = append(orders[idx].Items, item)
			}
		}
		if err := itemRows.Err(); err != nil {
			return nil, fmt.Errorf("iterate customer %d order items: %w", id, err)
		}
	}

	threads, err := collectRows(ctx, s.pool,
		`SELECT id, platform, display_name, external_ref,
		        to_char(first_seen_on, 'YYYY-MM-DD'), to_char(last_seen_on, 'YYYY-MM-DD'), is_primary
		 FROM chat_threads WHERE customer_id = $1 ORDER BY is_primary DESC, last_seen_on DESC NULLS LAST, id`,
		[]any{id},
		func(row pgx.Rows) (chatThreadSummary, error) {
			var item chatThreadSummary
			err := row.Scan(&item.ID, &item.Platform, &item.DisplayName, &item.ExternalRef,
				&item.FirstSeenOn, &item.LastSeenOn, &item.IsPrimary)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("customer %d chat threads: %w", id, err)
	}

	dispositions, err := collectRows(ctx, s.pool,
		dispositionSelect+` WHERE t.customer_id = $1 ORDER BY d.occurred_on DESC NULLS LAST, d.id DESC`,
		[]any{id}, scanDisposition)
	if err != nil {
		return nil, fmt.Errorf("customer %d dispositions: %w", id, err)
	}

	return &customerDetailPayload{
		Customer:     profile,
		Orders:       orders,
		ChatThreads:  threads,
		Dispositions: dispositions,
	}, nil
}

// traitCodes carries the customer's current condition codes, used for the
// audit_log before/after payload.
type traitCodes struct {
	gender       *string
	priceGrade   *string
	urgencyGrade *string
	talkGrade    *string
	customerType *string
	relationship *string
	channel      *string
	payment      *string
}

func (c traitCodes) auditMap() map[string]*string {
	return map[string]*string{
		"gender_code":            c.gender,
		"price_grade_code":       c.priceGrade,
		"urgency_grade_code":     c.urgencyGrade,
		"talk_grade_code":        c.talkGrade,
		"customer_type_code":     c.customerType,
		"relationship_code":      c.relationship,
		"preferred_channel_code": c.channel,
		"preferred_payment_code": c.payment,
	}
}

func (c *traitCodes) set(key string, value *string) {
	switch key {
	case "gender_code":
		c.gender = value
	case "price_grade_code":
		c.priceGrade = value
	case "urgency_grade_code":
		c.urgencyGrade = value
	case "talk_grade_code":
		c.talkGrade = value
	case "customer_type_code":
		c.customerType = value
	case "relationship_code":
		c.relationship = value
	case "preferred_channel_code":
		c.channel = value
	case "preferred_payment_code":
		c.payment = value
	}
}

const traitCodesSelect = `SELECT g.code, pg.code, ug.code, tg.code, ct.code, rt.code, dc.code, pm.code
FROM customers c
LEFT JOIN genders g ON g.id = c.gender_id
LEFT JOIN price_grades pg ON pg.id = c.price_grade_id
LEFT JOIN urgency_grades ug ON ug.id = c.urgency_grade_id
LEFT JOIN talk_grades tg ON tg.id = c.talk_grade_id
LEFT JOIN customer_types ct ON ct.id = c.customer_type_id
LEFT JOIN relationship_types rt ON rt.id = c.relationship_id
LEFT JOIN delivery_channels dc ON dc.id = c.preferred_channel_id
LEFT JOIN payment_methods pm ON pm.id = c.preferred_payment_method_id
WHERE c.id = $1 AND c.deleted_at IS NULL`

// UpdateTraits writes the manual condition change and the audit row in one
// transaction, then returns the refreshed customer profile.
func (s *salesService) UpdateTraits(ctx context.Context, id int64, patch traitsPatch, actor *int64) (*customerProfile, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin traits update: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var current traitCodes
	err = tx.QueryRow(ctx, traitCodesSelect, id).Scan(
		&current.gender, &current.priceGrade, &current.urgencyGrade, &current.talkGrade,
		&current.customerType, &current.relationship, &current.channel, &current.payment,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errCustomerNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("read customer %d traits: %w", id, err)
	}

	updated := current
	assignments := make([]string, 0, 10)
	args := make([]any, 0, 10)

	for _, field := range patch.fields() {
		if !field.value.set {
			continue
		}

		if !field.value.valid {
			assignments = append(assignments, field.column+" = NULL")
			updated.set(field.key, nil)
			continue
		}

		var dimensionID int16
		// field.dimension comes from the fixed traitField table, never from input.
		err := tx.QueryRow(ctx, "SELECT id FROM "+field.dimension+" WHERE code = $1", field.value.value).Scan(&dimensionID)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, &unknownCodeError{field: field.key, code: field.value.value}
		}
		if err != nil {
			return nil, fmt.Errorf("resolve %s code: %w", field.key, err)
		}

		args = append(args, dimensionID)
		assignments = append(assignments, fmt.Sprintf("%s = $%d", field.column, len(args)))
		code := field.value.value
		updated.set(field.key, &code)
	}

	assignments = append(assignments, "traits_source = 'manual'", "traits_updated_at = now()")
	args = append(args, id)

	query := "UPDATE customers SET " + strings.Join(assignments, ", ") +
		fmt.Sprintf(" WHERE id = $%d AND deleted_at IS NULL", len(args))
	tag, err := tx.Exec(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("update customer %d traits: %w", id, err)
	}
	if tag.RowsAffected() != 1 {
		return nil, errCustomerNotFound
	}

	beforeJSON, err := json.Marshal(current.auditMap())
	if err != nil {
		return nil, fmt.Errorf("encode traits before: %w", err)
	}
	afterJSON, err := json.Marshal(updated.auditMap())
	if err != nil {
		return nil, fmt.Errorf("encode traits after: %w", err)
	}

	if _, err := tx.Exec(ctx, `INSERT INTO audit_log (actor_id, action, entity, entity_id, before, after)
		VALUES ($1, 'customer.traits', 'customer', $2, $3::jsonb, $4::jsonb)`,
		actor, strconv.FormatInt(id, 10), string(beforeJSON), string(afterJSON)); err != nil {
		return nil, fmt.Errorf("audit customer %d traits: %w", id, err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit customer %d traits: %w", id, err)
	}

	return s.customerProfileByID(ctx, s.pool, id)
}

// MergeCustomers moves the chat threads (and with them the dispositions that
// hang off a thread) to the surviving customer, then soft-deletes the source.
func (s *salesService) MergeCustomers(ctx context.Context, fromID, toID int64, actor *int64) (*mergeResult, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin merge: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var live int
	if err := tx.QueryRow(ctx,
		`SELECT count(*) FROM customers WHERE id IN ($1, $2) AND deleted_at IS NULL`,
		fromID, toID).Scan(&live); err != nil {
		return nil, fmt.Errorf("read merge customers: %w", err)
	}
	if live != 2 {
		return nil, errCustomerNotFound
	}

	var hasOrders bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM orders WHERE customer_id = $1)`, fromID).Scan(&hasOrders); err != nil {
		return nil, fmt.Errorf("check merge orders: %w", err)
	}
	if hasOrders {
		return nil, errMergeHasOrders
	}

	// order_dispositions are linked through chat_threads only, so the thread move
	// below also transfers them; the count is what changed hands.
	var movedDispositions int64
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM order_dispositions d
		JOIN chat_threads t ON t.id = d.chat_thread_id
		WHERE t.customer_id = $1`, fromID).Scan(&movedDispositions); err != nil {
		return nil, fmt.Errorf("count merge dispositions: %w", err)
	}

	moved, err := tx.Exec(ctx, `UPDATE chat_threads SET customer_id = $1 WHERE customer_id = $2`, toID, fromID)
	if err != nil {
		return nil, fmt.Errorf("move chat threads: %w", err)
	}

	tag, err := tx.Exec(ctx, `UPDATE customers SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL`, fromID)
	if err != nil {
		return nil, fmt.Errorf("soft delete customer %d: %w", fromID, err)
	}
	if tag.RowsAffected() != 1 {
		return nil, errCustomerNotFound
	}

	result := &mergeResult{MovedThreads: moved.RowsAffected(), MovedDispositions: movedDispositions}

	beforeJSON, err := json.Marshal(map[string]int64{"from_id": fromID, "to_id": toID})
	if err != nil {
		return nil, fmt.Errorf("encode merge before: %w", err)
	}
	afterJSON, err := json.Marshal(map[string]int64{
		"moved_threads":      result.MovedThreads,
		"moved_dispositions": result.MovedDispositions,
	})
	if err != nil {
		return nil, fmt.Errorf("encode merge after: %w", err)
	}

	if _, err := tx.Exec(ctx, `INSERT INTO audit_log (actor_id, action, entity, entity_id, before, after)
		VALUES ($1, 'customer.merge', 'customer', $2, $3::jsonb, $4::jsonb)`,
		actor, strconv.FormatInt(fromID, 10), string(beforeJSON), string(afterJSON)); err != nil {
		return nil, fmt.Errorf("audit customer %d merge: %w", fromID, err)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit merge: %w", err)
	}

	return result, nil
}
