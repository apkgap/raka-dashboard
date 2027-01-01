package httpserver

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// ---------------------------------------------------------------------------
// Order payloads
// ---------------------------------------------------------------------------

type orderSummary struct {
	ID                    int64   `json:"id"`
	OrderNo               string  `json:"order_no"`
	SaleDay               *string `json:"sale_day"`
	CustomerID            int64   `json:"customer_id"`
	CustomerSlug          string  `json:"customer_slug"`
	CustomerName          string  `json:"customer_name"`
	ChatName              *string `json:"chat_name"`
	PriceGradeCode        *string  `json:"price_grade_code"`
	TalkGradeCode         *string  `json:"talk_grade_code"`
	UrgencyGradeCode      *string  `json:"urgency_grade_code"`
	OverallGrade          *string  `json:"overall_grade"`
	OverallScore          *float64 `json:"overall_score"`
	OverallNote           *string  `json:"overall_note"`
	DeliveryChannelLabel  *string `json:"delivery_channel_label"`
	PreferredChannelCode  *string `json:"preferred_channel_code"`
	PreferredChannelLabel *string `json:"preferred_channel_label"`
	PaymentMethodLabel    *string `json:"payment_method_label"`
	SourceLabel           *string `json:"source_label"`
	QtyTotal              int64   `json:"qty_total"`
	RevenueSatang         int64   `json:"revenue_satang"`
	PaidSatang            int64   `json:"paid_satang"`
	CostSatang            int64   `json:"cost_satang"`
	ProfitSatang          int64   `json:"profit_satang"`
	Status                string  `json:"status"`
	PaymentStatus         string  `json:"payment_status"`
	IsPersonal            bool    `json:"is_personal"`
	CreatedByAI           bool    `json:"created_by_ai"`
}

type orderDetail struct {
	orderSummary
	SaleDate             string  `json:"sale_date"`
	DeliveryChannelCode  *string `json:"delivery_channel_code"`
	PaymentMethodCode    *string `json:"payment_method_code"`
	ShippingAddress          *string `json:"shipping_address"`
	IsInstallment            bool    `json:"is_installment"`
	InstallmentIntervalValue *int32  `json:"installment_interval_value"`
	InstallmentIntervalUnit  *string `json:"installment_interval_unit"`
	InstallmentCount         *int32  `json:"installment_count"`
	InstallmentDueDate       *string `json:"installment_due_date"`
	TrackingNo               *string `json:"tracking_no"`
	SettlementNote       *string `json:"settlement_note"`
	Notes                *string `json:"notes"`
	ExternalRef          *string `json:"external_ref"`
	ItemsSubtotalSatang  int64   `json:"items_subtotal_satang"`
	ShippingPaidSatang   int64   `json:"shipping_paid_satang"`
	ShippingActualSatang int64   `json:"shipping_actual_satang"`
	FeesSatang           int64   `json:"fees_satang"`
	DueTotalSatang       int64   `json:"due_total_satang"`
	LegacyProfitSatang   *int64  `json:"legacy_profit_satang"`
	ListPriceTotalSatang *int64  `json:"list_price_total_satang"`
	ListProfitSatang     *int64  `json:"list_profit_satang"`
	SourceSheet          *string `json:"source_sheet"`
	SourceRow            *int32  `json:"source_row"`
}

type orderDetailPayload struct {
	Order    *orderDetail    `json:"order"`
	Items    []orderItemLine `json:"items"`
	Payments []orderPayment  `json:"payments"`
}

type orderItemLine struct {
	ID              int64   `json:"id"`
	ProductID       *int64  `json:"product_id"`
	ProductSlug     *string `json:"product_slug"`
	Name            string  `json:"name"`
	SKU             *string `json:"sku"`
	Qty             int32   `json:"qty"`
	UnitPriceSatang int64   `json:"unit_price_satang"`
	UnitCostSatang  int64   `json:"unit_cost_satang"`
	LinePriceSatang int64   `json:"line_price_satang"`
	LineCostSatang  int64   `json:"line_cost_satang"`
	CostSource      string  `json:"cost_source"`
	Notes           *string `json:"notes"`
}

type orderPayment struct {
	ID                 int64   `json:"id"`
	Direction          string  `json:"direction"`
	AmountSatang       int64   `json:"amount_satang"`
	Method             string  `json:"method"`
	PaymentMethodCode  *string `json:"payment_method_code"`
	PaymentMethodLabel *string `json:"payment_method_label"`
	PaidAt             *string `json:"paid_at"`
	Reference          *string `json:"reference"`
	Note               *string `json:"note"`
}

const orderSummarySelect = `SELECT v.id, v.order_no, to_char(v.sale_day, 'YYYY-MM-DD'), v.customer_id, c.slug, v.customer_name,
       v.chat_name, v.price_grade_code, v.talk_grade_code, v.urgency_grade_code,
       c.overall_grade, c.overall_score::float8, c.overall_note,
       v.delivery_channel_label, v.preferred_channel_code, v.preferred_channel_label,
       v.payment_method_label, v.source_label,
       v.qty_total, v.bargained_total_satang, v.paid_total_satang, v.cost_total_satang, v.profit_satang,
       v.status, v.payment_status, o.is_personal, o.created_by_ai
FROM v_order_360 v
JOIN orders o ON o.id = v.id
JOIN customers c ON c.id = v.customer_id`

func (s *salesService) scanOrderSummary(row pgx.Rows) (orderSummary, error) {
	var item orderSummary
	err := row.Scan(&item.ID, &item.OrderNo, &item.SaleDay, &item.CustomerID, &item.CustomerSlug, &item.CustomerName,
		&item.ChatName, &item.PriceGradeCode, &item.TalkGradeCode, &item.UrgencyGradeCode,
		&item.OverallGrade, &item.OverallScore, &item.OverallNote,
		&item.DeliveryChannelLabel, &item.PreferredChannelCode, &item.PreferredChannelLabel,
		&item.PaymentMethodLabel, &item.SourceLabel,
		&item.QtyTotal, &item.RevenueSatang, &item.PaidSatang, &item.CostSatang, &item.ProfitSatang,
		&item.Status, &item.PaymentStatus, &item.IsPersonal, &item.CreatedByAI)
	return item, err
}

func (s *salesService) orderListWhere(params orderListParams) (string, []any) {
	clauses := make([]string, 0, 8)
	args := make([]any, 0, 9)

	add := func(clause string, value any) {
		args = append(args, value)
		clauses = append(clauses, fmt.Sprintf(clause, len(args)))
	}

	if params.query != "" {
		args = append(args, params.query)
		placeholder := len(args)
		clauses = append(clauses, fmt.Sprintf(
			`(v.order_no ILIKE '%%' || $%d || '%%' OR COALESCE(v.chat_name, '') ILIKE '%%' || $%d || '%%'`+
				` OR v.customer_name ILIKE '%%' || $%d || '%%')`,
			placeholder, placeholder, placeholder))
	}

	if params.window.from != nil {
		add(`v.sale_day >= $%d::date`, params.window.from.Format("2006-01-02"))
	}
	if params.window.to != nil {
		add(`v.sale_day <= $%d::date`, params.window.to.Format("2006-01-02"))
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
	if params.channel != "" {
		// The channel reports and the matrix group by the channel the customer
		// asked for; filtering by the shipped channel here made the list and the
		// chart disagree on 23 orders.
		add(`v.preferred_channel_code = $%d`, params.channel)
	}
	if params.source != "" {
		add(`v.source_code = $%d`, params.source)
	}
	if params.status != "" {
		add(`v.status = $%d`, params.status)
	}
	if params.createdByAI != nil {
		add(`o.created_by_ai = $%d`, *params.createdByAI)
	}

	if len(clauses) == 0 {
		return "", args
	}
	return " WHERE " + strings.Join(clauses, " AND "), args
}

func (s *salesService) Orders(ctx context.Context, params orderListParams) (*pagePayload[orderSummary], error) {
	where, args := s.orderListWhere(params)

	var total int64
	if err := s.pool.QueryRow(ctx, `SELECT count(*) FROM v_order_360 v JOIN orders o ON o.id = v.id`+where, args...).Scan(&total); err != nil {
		return nil, fmt.Errorf("count orders: %w", err)
	}

	orderBy := "v.sale_date " + sqlDir(params.dir, "DESC") + ", v.id DESC"
	switch params.sort {
	case "order_no":
		orderBy = "v.order_no " + sqlDir(params.dir, "DESC") + ", v.id DESC"
	case "customer":
		orderBy = "v.customer_name " + sqlDir(params.dir, "ASC") + ", v.sale_date DESC, v.id DESC"
	case "overall_grade":
		orderBy = "c.overall_score " + sqlDir(params.dir, "DESC") + " NULLS LAST, v.sale_date DESC, v.id DESC"
	case "price_grade":
		orderBy = "v.price_grade_code " + sqlDir(params.dir, "ASC") + " NULLS LAST, v.sale_date DESC, v.id DESC"
	case "talk_grade":
		orderBy = "v.talk_grade_code " + sqlDir(params.dir, "ASC") + " NULLS LAST, v.sale_date DESC, v.id DESC"
	case "urgency_grade":
		orderBy = "v.urgency_grade_code " + sqlDir(params.dir, "ASC") + " NULLS LAST, v.sale_date DESC, v.id DESC"
	case "qty":
		orderBy = "v.qty_total " + sqlDir(params.dir, "DESC") + ", v.sale_date DESC, v.id DESC"
	case "revenue":
		orderBy = "v.bargained_total_satang " + sqlDir(params.dir, "DESC") + ", v.sale_date DESC, v.id DESC"
	case "profit":
		orderBy = "v.profit_satang " + sqlDir(params.dir, "DESC") + ", v.sale_date DESC, v.id DESC"
	case "status":
		orderBy = "v.status " + sqlDir(params.dir, "ASC") + ", v.sale_date DESC, v.id DESC"
	}

	query := orderSummarySelect + where +
		fmt.Sprintf(" ORDER BY %s LIMIT $%d OFFSET $%d", orderBy, len(args)+1, len(args)+2)
	pageArgs := append(append([]any{}, args...), params.limit, (params.page-1)*params.limit)

	items, err := collectRows(ctx, s.pool, query, pageArgs, s.scanOrderSummary)
	if err != nil {
		return nil, fmt.Errorf("list orders: %w", err)
	}

	return &pagePayload[orderSummary]{
		Items: items,
		Page:  params.page,
		Limit: params.limit,
		Total: total,
	}, nil
}

func (s *salesService) ResolveOrderID(ctx context.Context, ref string) (int64, error) {
	ref = strings.TrimSpace(ref)
	if ref == "" {
		return 0, errOrderNotFound
	}
	var id int64
	if err := s.pool.QueryRow(ctx, `SELECT id FROM orders WHERE order_no = $1`, ref).Scan(&id); err == nil {
		return id, nil
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return 0, fmt.Errorf("resolve order_no %q: %w", ref, err)
	}
	return 0, errOrderNotFound
}

func (s *salesService) Order(ctx context.Context, id int64) (*orderDetailPayload, error) {
	var detail orderDetail
	err := s.pool.QueryRow(ctx, `SELECT v.id, v.order_no, to_char(v.sale_day, 'YYYY-MM-DD'),
       to_char(o.sale_date AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD"T"HH24:MI'),
       v.customer_id, c.slug, v.customer_name,
       v.chat_name, v.price_grade_code, v.talk_grade_code, v.urgency_grade_code,
       c.overall_grade, c.overall_score::float8, c.overall_note,
       dc.code, v.delivery_channel_label, v.preferred_channel_code, v.preferred_channel_label,
       pm.code, v.payment_method_label, v.source_label,
       v.qty_total, v.bargained_total_satang, v.paid_total_satang, v.cost_total_satang, v.profit_satang,
       v.status, v.payment_status, o.is_personal, o.created_by_ai, o.shipping_address,
       o.is_installment, o.installment_interval_value, o.installment_interval_unit, o.installment_count, to_char(o.installment_due_date, 'YYYY-MM-DD'),
       v.tracking_no, v.settlement_note, v.notes, v.external_ref,
       v.items_subtotal_satang, v.shipping_paid_satang, v.shipping_actual_satang, v.fees_satang,
       v.due_total_satang, v.legacy_profit_satang, v.list_price_total_satang, v.list_profit_satang,
       v.source_sheet, v.source_row
FROM v_order_360 v
JOIN orders o ON o.id = v.id
JOIN customers c ON c.id = v.customer_id
LEFT JOIN delivery_channels dc ON dc.id = o.delivery_channel_id
LEFT JOIN payment_methods pm ON pm.id = o.payment_method_id
WHERE v.id = $1`, id).Scan(
		&detail.ID, &detail.OrderNo, &detail.SaleDay, &detail.SaleDate,
		&detail.CustomerID, &detail.CustomerSlug, &detail.CustomerName,
		&detail.ChatName, &detail.PriceGradeCode, &detail.TalkGradeCode, &detail.UrgencyGradeCode,
		&detail.OverallGrade, &detail.OverallScore, &detail.OverallNote,
		&detail.DeliveryChannelCode, &detail.DeliveryChannelLabel, &detail.PreferredChannelCode, &detail.PreferredChannelLabel,
		&detail.PaymentMethodCode, &detail.PaymentMethodLabel, &detail.SourceLabel,
		&detail.QtyTotal, &detail.RevenueSatang, &detail.PaidSatang, &detail.CostSatang, &detail.ProfitSatang,
		&detail.Status, &detail.PaymentStatus, &detail.IsPersonal, &detail.CreatedByAI, &detail.ShippingAddress,
		&detail.IsInstallment, &detail.InstallmentIntervalValue, &detail.InstallmentIntervalUnit, &detail.InstallmentCount, &detail.InstallmentDueDate,
		&detail.TrackingNo, &detail.SettlementNote, &detail.Notes,
		&detail.ExternalRef, &detail.ItemsSubtotalSatang, &detail.ShippingPaidSatang,
		&detail.ShippingActualSatang, &detail.FeesSatang, &detail.DueTotalSatang,
		&detail.LegacyProfitSatang, &detail.ListPriceTotalSatang, &detail.ListProfitSatang,
		&detail.SourceSheet, &detail.SourceRow,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errOrderNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("order %d: %w", id, err)
	}

	items, err := collectRows(ctx, s.pool,
		`SELECT oi.id, oi.product_id, p.slug, oi.name_snapshot, oi.sku_snapshot, oi.qty,
		        oi.unit_price_satang, oi.unit_cost_satang, oi.line_price_satang, oi.line_cost_satang,
		        oi.cost_source, oi.notes
		 FROM order_items oi
		 LEFT JOIN products p ON p.id = oi.product_id
		 WHERE oi.order_id = $1 ORDER BY oi.id`, []any{id},
		func(row pgx.Rows) (orderItemLine, error) {
			var item orderItemLine
			err := row.Scan(&item.ID, &item.ProductID, &item.ProductSlug, &item.Name, &item.SKU, &item.Qty,
				&item.UnitPriceSatang, &item.UnitCostSatang, &item.LinePriceSatang, &item.LineCostSatang,
				&item.CostSource, &item.Notes)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("order %d items: %w", id, err)
	}

	payments, err := collectRows(ctx, s.pool,
		`SELECT p.id, p.direction, p.amount_satang, p.method, pm.code, pm.label_th,
		        p.paid_at, p.reference, p.note
		 FROM payments p
		 LEFT JOIN payment_methods pm ON pm.id = p.payment_method_id
		 WHERE p.order_id = $1 ORDER BY p.paid_at, p.id`, []any{id},
		func(row pgx.Rows) (orderPayment, error) {
			var item orderPayment
			var paidAt time.Time
			err := row.Scan(&item.ID, &item.Direction, &item.AmountSatang, &item.Method,
				&item.PaymentMethodCode, &item.PaymentMethodLabel, &paidAt, &item.Reference, &item.Note)
			if err != nil {
				return item, err
			}
			item.PaidAt = s.formatTimestamp(&paidAt)
			return item, nil
		})
	if err != nil {
		return nil, fmt.Errorf("order %d payments: %w", id, err)
	}

	return &orderDetailPayload{Order: &detail, Items: items, Payments: payments}, nil
}

// ---------------------------------------------------------------------------
// Dispositions
// ---------------------------------------------------------------------------

type dispositionItem struct {
	ID            int64   `json:"id"`
	OccurredOn    *string `json:"occurred_on"`
	PeriodText    *string `json:"period_text"`
	RawChatName   string  `json:"raw_chat_name"`
	CustomerID    *int64  `json:"customer_id"`
	CustomerSlug  *string `json:"customer_slug"`
	CustomerName  *string `json:"customer_name"`
	ChatThreadID  *int64  `json:"chat_thread_id"`
	TypeCode      string  `json:"type_code"`
	TypeLabel     string  `json:"type_label"`
	Detail        string  `json:"detail"`
	AmountSatang  *int64  `json:"amount_satang"`
	SourceLabel   string  `json:"source_label"`
	LinkedOrderID *int64  `json:"linked_order_id"`
}

const dispositionSelect = `SELECT d.id, to_char(d.occurred_on, 'YYYY-MM-DD'), d.period_text, d.raw_chat_name,
       t.customer_id, c.slug, c.name, d.chat_thread_id, dt.code, dt.label_th, d.detail,
       d.amount_satang, ss.label_th, d.linked_order_id
FROM order_dispositions d
JOIN disposition_types dt ON dt.id = d.disposition_type_id
JOIN sales_sources ss ON ss.id = d.source_id
LEFT JOIN chat_threads t ON t.id = d.chat_thread_id
LEFT JOIN customers c ON c.id = t.customer_id`

func scanDisposition(row pgx.Rows) (dispositionItem, error) {
	var item dispositionItem
	err := row.Scan(&item.ID, &item.OccurredOn, &item.PeriodText, &item.RawChatName,
		&item.CustomerID, &item.CustomerSlug, &item.CustomerName, &item.ChatThreadID, &item.TypeCode, &item.TypeLabel,
		&item.Detail, &item.AmountSatang, &item.SourceLabel, &item.LinkedOrderID)
	return item, err
}

func (s *salesService) dispositionListWhere(params dispositionListParams) (string, []any) {
	clauses := make([]string, 0, 3)
	args := make([]any, 0, 3)

	add := func(clause string, value any) {
		args = append(args, value)
		clauses = append(clauses, fmt.Sprintf(clause, len(args)))
	}

	if params.dispositionType != "" {
		add(`dt.code = $%d`, params.dispositionType)
	}
	if params.window.from != nil {
		add(`d.occurred_on >= $%d::date`, params.window.from.Format("2006-01-02"))
	}
	if params.window.to != nil {
		add(`d.occurred_on <= $%d::date`, params.window.to.Format("2006-01-02"))
	}

	if len(clauses) == 0 {
		return "", args
	}
	return " WHERE " + strings.Join(clauses, " AND "), args
}

func (s *salesService) Dispositions(ctx context.Context, params dispositionListParams) (*pagePayload[dispositionItem], error) {
	where, args := s.dispositionListWhere(params)

	var total int64
	countQuery := `SELECT count(*) FROM order_dispositions d
		JOIN disposition_types dt ON dt.id = d.disposition_type_id` + where
	if err := s.pool.QueryRow(ctx, countQuery, args...).Scan(&total); err != nil {
		return nil, fmt.Errorf("count dispositions: %w", err)
	}

	orderBy := "d.occurred_on " + sqlDir(params.dir, "DESC") + " NULLS LAST, d.id DESC"
	switch params.sort {
	case "chat_name":
		orderBy = "d.raw_chat_name " + sqlDir(params.dir, "ASC") + ", d.id DESC"
	case "customer":
		orderBy = "c.name " + sqlDir(params.dir, "ASC") + " NULLS LAST, d.id DESC"
	case "type":
		orderBy = "dt.label_th " + sqlDir(params.dir, "ASC") + ", d.id DESC"
	case "amount":
		orderBy = "d.amount_satang " + sqlDir(params.dir, "DESC") + " NULLS LAST, d.id DESC"
	}

	query := dispositionSelect + where +
		fmt.Sprintf(" ORDER BY %s LIMIT $%d OFFSET $%d", orderBy, len(args)+1, len(args)+2)
	pageArgs := append(append([]any{}, args...), params.limit, (params.page-1)*params.limit)

	items, err := collectRows(ctx, s.pool, query, pageArgs, scanDisposition)
	if err != nil {
		return nil, fmt.Errorf("list dispositions: %w", err)
	}

	return &pagePayload[dispositionItem]{
		Items: items,
		Page:  params.page,
		Limit: params.limit,
		Total: total,
	}, nil
}

// ---------------------------------------------------------------------------
// Operations: reconciliations and data quality
// ---------------------------------------------------------------------------

type reconciliationItem struct {
	SheetName  string `json:"sheet_name"`
	Metric     string `json:"metric"`
	ExcelValue int64  `json:"excel_value"`
	DBValue    int64  `json:"db_value"`
	Matches    bool   `json:"matches"`
}

type reconciliationsPayload struct {
	ImportID   int64                `json:"import_id"`
	SourceName string               `json:"source_name"`
	CreatedAt  *string              `json:"created_at"`
	AllMatch   bool                 `json:"all_match"`
	Items      []reconciliationItem `json:"items"`
}

func (s *salesService) Reconciliations(ctx context.Context) (*reconciliationsPayload, error) {
	payload := &reconciliationsPayload{Items: make([]reconciliationItem, 0)}

	var importID int64
	var sourceName string
	var createdAt time.Time
	err := s.pool.QueryRow(ctx,
		`SELECT id, source_name, created_at FROM workbook_imports ORDER BY id DESC LIMIT 1`).
		Scan(&importID, &sourceName, &createdAt)
	if errors.Is(err, pgx.ErrNoRows) {
		payload.AllMatch = true
		return payload, nil
	}
	if err != nil {
		return nil, fmt.Errorf("latest workbook import: %w", err)
	}

	items, err := collectRows(ctx, s.pool,
		`SELECT sheet_name, metric, excel_value, db_value, matches
		 FROM workbook_reconciliations WHERE import_id = $1
		 ORDER BY sheet_name, metric`, []any{importID},
		func(row pgx.Rows) (reconciliationItem, error) {
			var item reconciliationItem
			err := row.Scan(&item.SheetName, &item.Metric, &item.ExcelValue, &item.DBValue, &item.Matches)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("reconciliations for import %d: %w", importID, err)
	}

	payload.ImportID = importID
	payload.SourceName = sourceName
	payload.CreatedAt = s.formatTimestamp(&createdAt)
	payload.Items = items
	payload.AllMatch = true
	for _, item := range items {
		if !item.Matches {
			payload.AllMatch = false
			break
		}
	}

	return payload, nil
}

type dataQualityItem struct {
	Issue     string  `json:"issue"`
	EntityID  *string `json:"entity_id"`
	Reference *string `json:"reference"`
	Detail    *string `json:"detail"`
	// OrderID is the order a row sits on, when there is one, so the screen can
	// open it instead of printing an id nobody can click.
	OrderID *string `json:"order_id"`
}

type dataQualityPayload struct {
	Items  []dataQualityItem `json:"items"`
	Counts map[string]int64  `json:"counts"`
}

func (s *salesService) DataQuality(ctx context.Context) (*dataQualityPayload, error) {
	items, err := collectRows(ctx, s.pool,
		`SELECT issue, entity_id, reference, detail, order_id FROM v_data_quality ORDER BY issue, entity_id`, nil,
		func(row pgx.Rows) (dataQualityItem, error) {
			var item dataQualityItem
			err := row.Scan(&item.Issue, &item.EntityID, &item.Reference, &item.Detail, &item.OrderID)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("data quality: %w", err)
	}

	counts := make(map[string]int64, len(items))
	for _, item := range items {
		counts[item.Issue]++
	}

	return &dataQualityPayload{Items: items, Counts: counts}, nil
}
