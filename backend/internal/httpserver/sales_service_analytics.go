package httpserver

import (
	"context"
	"fmt"
	"net/http"

	"github.com/jackc/pgx/v5"
)

// Analytics endpoints behind the reports tabs. Every series answers a question
// the workbook could not: which condition combinations actually sell, how
// customers repeat, where the money lands. All of them take the same from/to
// window and the same closed-order rule as the other reports, so two tabs can
// never disagree about what counts as a sale.

// ---------------------------------------------------------------------------
// Matrix: one dimension down, months across
// ---------------------------------------------------------------------------

type matrixKey struct {
	Key   string `json:"key"`
	Label string `json:"label"`
}

type matrixCell struct {
	Row           string `json:"row"`
	Col           string `json:"col"`
	OrdersCount   int64  `json:"orders_count"`
	RevenueSatang int64  `json:"revenue_satang"`
}

type matrixPayload struct {
	Dimension string       `json:"dimension"`
	Rows      []matrixKey  `json:"rows"`
	Cols      []matrixKey  `json:"cols"`
	Cells     []matrixCell `json:"cells"`
}

var matrixDimensions = map[string]struct {
	column  string
	refKind string
}{
	"price_grade":   {"price_grade_code", "price"},
	"talk_grade":    {"talk_grade_code", "talk"},
	"urgency_grade": {"urgency_grade_code", "urgency"},
	"channel":       {"preferred_channel_code", "delivery"},
	"customer_type": {"customer_type_code", "customer_type"},
}

func (s *salesService) ReportMatrix(ctx context.Context, window dateRange, dimension string) (*matrixPayload, error) {
	spec, ok := matrixDimensions[dimension]
	if !ok {
		return nil, fmt.Errorf("unknown matrix dimension %q", dimension)
	}

	from, to := window.bounds()
	cells, err := collectRows(ctx, s.pool, `SELECT
       COALESCE(`+spec.column+`, 'unknown') AS row_key,
       to_char(sale_day, 'YYYY-MM') AS col_key,
       count(*)::bigint,
       COALESCE(SUM(bargained_total_satang), 0)::bigint
FROM v_order_360
WHERE `+closedStatuses+`
  AND ($1::date IS NULL OR sale_day >= $1::date)
  AND ($2::date IS NULL OR sale_day <= $2::date)
GROUP BY 1, 2
ORDER BY 2, 1`, []any{from, to},
		func(row pgx.Rows) (matrixCell, error) {
			var cell matrixCell
			err := row.Scan(&cell.Row, &cell.Col, &cell.OrdersCount, &cell.RevenueSatang)
			return cell, err
		})
	if err != nil {
		return nil, fmt.Errorf("matrix %s: %w", dimension, err)
	}

	labels, err := s.dimensionLabels(ctx, spec.refKind)
	if err != nil {
		return nil, err
	}

	cols, err := collectRows(ctx, s.pool, `SELECT DISTINCT to_char(sale_day, 'YYYY-MM')
FROM v_order_360
WHERE `+closedStatuses+`
  AND ($1::date IS NULL OR sale_day >= $1::date)
  AND ($2::date IS NULL OR sale_day <= $2::date)
ORDER BY 1`, []any{from, to},
		func(row pgx.Rows) (matrixKey, error) {
			var key matrixKey
			err := row.Scan(&key.Key)
			key.Label = key.Key
			return key, err
		})
	if err != nil {
		return nil, fmt.Errorf("matrix %s columns: %w", dimension, err)
	}

	seen := make(map[string]struct{}, len(cells))
	rows := make([]matrixKey, 0, 6)
	for _, cell := range cells {
		if _, ok := seen[cell.Row]; ok {
			continue
		}
		seen[cell.Row] = struct{}{}
		label := cell.Row
		if mapped, ok := labels[cell.Row]; ok {
			label = mapped
		}
		rows = append(rows, matrixKey{Key: cell.Row, Label: label})
	}

	return &matrixPayload{Dimension: dimension, Rows: rows, Cols: cols, Cells: cells}, nil
}

func (s *salesService) dimensionLabels(ctx context.Context, kind string) (map[string]string, error) {
	rows, err := s.pool.Query(ctx, `SELECT code, label_th FROM (
    SELECT code::text AS code, label_th FROM genders WHERE $1 = 'gender'
    UNION ALL SELECT code::text, label_th FROM price_grades WHERE $1 = 'price'
    UNION ALL SELECT code::text, label_th FROM urgency_grades WHERE $1 = 'urgency'
    UNION ALL SELECT code::text, label_th FROM talk_grades WHERE $1 = 'talk'
    UNION ALL SELECT code, label_th FROM customer_types WHERE $1 = 'customer_type'
    UNION ALL SELECT code, label_th FROM delivery_channels WHERE $1 = 'delivery'
    UNION ALL SELECT code, label_th FROM payment_methods WHERE $1 = 'payment'
    UNION ALL SELECT code, label_th FROM relationship_types WHERE $1 = 'relationship'
) labels`, kind)
	if err != nil {
		return nil, fmt.Errorf("dimension labels %s: %w", kind, err)
	}
	defer rows.Close()

	labels := make(map[string]string, 8)
	for rows.Next() {
		var code, label string
		if err := rows.Scan(&code, &label); err != nil {
			return nil, err
		}
		labels[code] = label
	}
	return labels, rows.Err()
}

// ---------------------------------------------------------------------------
// Customers: lifetime value, new vs repeat, count per month
// ---------------------------------------------------------------------------

type ltvBucket struct {
	Label         string `json:"label"`
	Count         int64  `json:"count"`
	RevenueSatang int64  `json:"revenue_satang"`
}

type newRepeatPoint struct {
	Month        string `json:"month"`
	NewCount     int64  `json:"new"`
	RepeatCount  int64  `json:"repeat"`
	CustomersMax int64  `json:"customers"`
}

type customersAnalytics struct {
	LTVBuckets   []ltvBucket      `json:"ltv_buckets"`
	NewVsRepeat  []newRepeatPoint `json:"new_vs_repeat"`
	RepeatCount  int64            `json:"repeat_customers"`
	OneTimeCount int64            `json:"one_time_customers"`
}

func (s *salesService) ReportCustomers(ctx context.Context, window dateRange) (*customersAnalytics, error) {
	from, to := window.bounds()

	buckets, err := collectRows(ctx, s.pool, `WITH per_customer AS (
    SELECT customer_id,
           SUM(bargained_total_satang)::bigint AS revenue_satang,
           count(*)::bigint AS orders_count
    FROM v_order_360
    WHERE `+closedStatuses+`
      AND ($1::date IS NULL OR sale_day >= $1::date)
      AND ($2::date IS NULL OR sale_day <= $2::date)
    GROUP BY 1
), bucketed AS (
    SELECT CASE
             WHEN revenue_satang < 100000 THEN '0–1,000'
             WHEN revenue_satang < 300000 THEN '1,000–3,000'
             WHEN revenue_satang < 500000 THEN '3,000–5,000'
             WHEN revenue_satang < 1000000 THEN '5,000–10,000'
             ELSE '10,000+'
           END AS label,
           revenue_satang,
           orders_count
    FROM per_customer
)
SELECT label,
       count(*)::bigint,
       COALESCE(SUM(revenue_satang), 0)::bigint
FROM bucketed
GROUP BY label
ORDER BY min(revenue_satang)`, []any{from, to},
		func(row pgx.Rows) (ltvBucket, error) {
			var bucket ltvBucket
			err := row.Scan(&bucket.Label, &bucket.Count, &bucket.RevenueSatang)
			return bucket, err
		})
	if err != nil {
		return nil, fmt.Errorf("customer ltv buckets: %w", err)
	}

	series, err := collectRows(ctx, s.pool, `WITH first_seen AS (
    SELECT customer_id, min(sale_day) AS first_day
    FROM v_order_360
    WHERE `+closedStatuses+`
    GROUP BY 1
), per_month AS (
    SELECT o.customer_id,
           to_char(o.sale_day, 'YYYY-MM') AS month,
           min(o.sale_day) AS first_in_month,
           (f.first_day >= date_trunc('month', min(o.sale_day))::date
            AND f.first_day < (date_trunc('month', min(o.sale_day)) + interval '1 month')::date) AS is_new
    FROM v_order_360 o
    JOIN first_seen f ON f.customer_id = o.customer_id
    WHERE `+closedStatuses+`
      AND ($1::date IS NULL OR o.sale_day >= $1::date)
      AND ($2::date IS NULL OR o.sale_day <= $2::date)
    GROUP BY 1, 2, f.first_day
)
SELECT month,
       count(*) FILTER (WHERE is_new)::bigint AS new_customers,
       count(*) FILTER (WHERE NOT is_new)::bigint AS repeat_customers,
       count(*)::bigint AS customers
FROM per_month
GROUP BY month
ORDER BY month`, []any{from, to},
		func(row pgx.Rows) (newRepeatPoint, error) {
			var point newRepeatPoint
			err := row.Scan(&point.Month, &point.NewCount, &point.RepeatCount, &point.CustomersMax)
			return point, err
		})
	if err != nil {
		return nil, fmt.Errorf("new vs repeat: %w", err)
	}

	var repeat, oneTime int64
	if err := s.pool.QueryRow(ctx, `SELECT
       count(*) FILTER (WHERE orders_count > 1)::bigint,
       count(*) FILTER (WHERE orders_count = 1)::bigint
FROM (
    SELECT customer_id, count(*)::bigint AS orders_count
    FROM v_order_360
    WHERE `+closedStatuses+`
      AND ($1::date IS NULL OR sale_day >= $1::date)
      AND ($2::date IS NULL OR sale_day <= $2::date)
    GROUP BY 1
) t`, from, to).Scan(&repeat, &oneTime); err != nil {
		return nil, fmt.Errorf("repeat counts: %w", err)
	}

	return &customersAnalytics{
		LTVBuckets:   buckets,
		NewVsRepeat:  series,
		RepeatCount:  repeat,
		OneTimeCount: oneTime,
	}, nil
}

// ---------------------------------------------------------------------------
// Payment methods
// ---------------------------------------------------------------------------

type paymentPoint struct {
	Code          string `json:"code"`
	Label         string `json:"label"`
	OrdersCount   int64  `json:"orders_count"`
	RevenueSatang int64  `json:"revenue_satang"`
}

func (s *salesService) ReportPaymentMethods(ctx context.Context, window dateRange) ([]paymentPoint, error) {
	from, to := window.bounds()
	return collectRows(ctx, s.pool, `SELECT
       COALESCE(pm.code, 'unknown'),
       COALESCE(pm.label_th, 'ไม่ระบุ'),
       count(*)::bigint,
       COALESCE(SUM(o.bargained_total_satang), 0)::bigint
FROM orders o
LEFT JOIN payment_methods pm ON pm.id = o.payment_method_id
WHERE `+closedStatuses+`
  AND ($1::date IS NULL OR (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date >= $1::date)
  AND ($2::date IS NULL OR (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date <= $2::date)
GROUP BY 1, 2
ORDER BY 3 DESC`, []any{from, to},
		func(row pgx.Rows) (paymentPoint, error) {
			var point paymentPoint
			err := row.Scan(&point.Code, &point.Label, &point.OrdersCount, &point.RevenueSatang)
			return point, err
		})
}

// ---------------------------------------------------------------------------
// Product scatter: units, revenue, cost, profit per catalog product
// ---------------------------------------------------------------------------

type productScatterPoint struct {
	ProductID     *int64 `json:"product_id"`
	Name          string `json:"name"`
	Category      string `json:"category"`
	Units         int64  `json:"units"`
	RevenueSatang int64  `json:"revenue_satang"`
	CostSatang    int64  `json:"cost_satang"`
	ProfitSatang  int64  `json:"profit_satang"`
	OrdersCount   int64  `json:"orders_count"`
	MarginBP      int32  `json:"margin_bp"`
}

func (s *salesService) ReportProductScatter(ctx context.Context, window dateRange) ([]productScatterPoint, error) {
	from, to := window.bounds()
	return collectRows(ctx, s.pool, `SELECT
       oi.product_id,
       min(oi.name_snapshot),
       COALESCE(min(pr.category), min(oi.category_snapshot), 'ไม่ระบุ'),
       SUM(oi.qty)::bigint,
       SUM(oi.line_price_satang)::bigint,
       SUM(oi.line_cost_satang)::bigint,
       (SUM(oi.line_price_satang) - SUM(oi.line_cost_satang))::bigint,
       count(DISTINCT o.id)::bigint,
       CASE WHEN SUM(oi.line_price_satang) = 0 THEN 0
            ELSE ((SUM(oi.line_price_satang) - SUM(oi.line_cost_satang)) * 10000
                  / SUM(oi.line_price_satang))::int END
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
LEFT JOIN products pr ON pr.id = oi.product_id
WHERE o.status NOT IN ('cancelled', 'refunded')
  AND ($1::date IS NULL OR (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date >= $1::date)
  AND ($2::date IS NULL OR (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date <= $2::date)
GROUP BY oi.product_id, lower(btrim(oi.name_snapshot))
ORDER BY 5 DESC
LIMIT 200`, []any{from, to},
		func(row pgx.Rows) (productScatterPoint, error) {
			var point productScatterPoint
			err := row.Scan(&point.ProductID, &point.Name, &point.Category, &point.Units,
				&point.RevenueSatang, &point.CostSatang, &point.ProfitSatang,
				&point.OrdersCount, &point.MarginBP)
			return point, err
		})
}

// ---------------------------------------------------------------------------
// Conversion: closed orders against dispositions
// ---------------------------------------------------------------------------

type dispositionPoint struct {
	Code  string `json:"code"`
	Label string `json:"label"`
	Count int64  `json:"count"`
}

type conversionPayload struct {
	Orders        int64              `json:"orders"`
	Dispositions  int64              `json:"dispositions"`
	ConversionBP  int32              `json:"conversion_bp"`
	ByDisposition []dispositionPoint `json:"by_disposition"`
}

func (s *salesService) ReportConversion(ctx context.Context, window dateRange) (*conversionPayload, error) {
	from, to := window.bounds()

	var orders, dispositions int64
	if err := s.pool.QueryRow(ctx, `SELECT
       (SELECT count(*) FROM v_order_360
         WHERE `+closedStatuses+`
           AND ($1::date IS NULL OR sale_day >= $1::date)
           AND ($2::date IS NULL OR sale_day <= $2::date)),
       (SELECT count(*) FROM order_dispositions d
         WHERE ($1::date IS NULL OR d.occurred_on >= $1::date)
           AND ($2::date IS NULL OR d.occurred_on <= $2::date))`,
		from, to).Scan(&orders, &dispositions); err != nil {
		return nil, fmt.Errorf("conversion totals: %w", err)
	}

	byType, err := collectRows(ctx, s.pool, `SELECT
       dt.code, dt.label_th, count(*)::bigint
FROM order_dispositions d
JOIN disposition_types dt ON dt.id = d.disposition_type_id
WHERE ($1::date IS NULL OR d.occurred_on >= $1::date)
  AND ($2::date IS NULL OR d.occurred_on <= $2::date)
GROUP BY 1, 2
ORDER BY 3 DESC`, []any{from, to},
		func(row pgx.Rows) (dispositionPoint, error) {
			var point dispositionPoint
			err := row.Scan(&point.Code, &point.Label, &point.Count)
			return point, err
		})
	if err != nil {
		return nil, fmt.Errorf("conversion by type: %w", err)
	}

	var bp int32
	if total := orders + dispositions; total > 0 {
		bp = int32(orders * 10000 / total)
	}

	return &conversionPayload{
		Orders:        orders,
		Dispositions:  dispositions,
		ConversionBP:  bp,
		ByDisposition: byType,
	}, nil
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

func (s *Server) handleReportMatrix(w http.ResponseWriter, r *http.Request) {
	window, ok, paramErr := s.reportWindow(r)
	if !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	dimension := r.URL.Query().Get("rows")
	if dimension == "" {
		dimension = "channel"
	}
	if _, known := matrixDimensions[dimension]; !known {
		writeError(w, http.StatusBadRequest, apiCodeInvalidCode,
			"rows must be one of: price_grade, talk_grade, urgency_grade, channel, customer_type")
		return
	}

	payload, err := s.sales.ReportMatrix(r.Context(), window, dimension)
	if err != nil {
		s.salesFailure(w, "report matrix", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}

func (s *Server) handleReportCustomers(w http.ResponseWriter, r *http.Request) {
	window, ok, paramErr := s.reportWindow(r)
	if !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	payload, err := s.sales.ReportCustomers(r.Context(), window)
	if err != nil {
		s.salesFailure(w, "report customers", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}

func (s *Server) handleReportPaymentMethods(w http.ResponseWriter, r *http.Request) {
	window, ok, paramErr := s.reportWindow(r)
	if !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	items, err := s.sales.ReportPaymentMethods(r.Context(), window)
	if err != nil {
		s.salesFailure(w, "report payment methods", err)
		return
	}
	writeData(w, http.StatusOK, itemsPayload[paymentPoint]{Items: items})
}

func (s *Server) handleReportProductScatter(w http.ResponseWriter, r *http.Request) {
	window, ok, paramErr := s.reportWindow(r)
	if !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	items, err := s.sales.ReportProductScatter(r.Context(), window)
	if err != nil {
		s.salesFailure(w, "report product scatter", err)
		return
	}
	writeData(w, http.StatusOK, itemsPayload[productScatterPoint]{Items: items})
}

func (s *Server) handleReportConversion(w http.ResponseWriter, r *http.Request) {
	window, ok, paramErr := s.reportWindow(r)
	if !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	payload, err := s.sales.ReportConversion(r.Context(), window)
	if err != nil {
		s.salesFailure(w, "report conversion", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}
