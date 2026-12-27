package httpserver

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
)

// The report endpoints read from the same base as the dedicated summary views
// (v_dashboard_totals, v_monthly_summary, ...): money stays in satang, cancelled
// and refunded orders never count, and the Bangkok sale day is the grouping key.
// The extra `$1 IS NULL` / `$2 IS NULL` guard makes one statement serve both the
// all-time call and the from/to call, so the two can never drift apart.

const closedStatuses = `status NOT IN ('cancelled', 'refunded')`

type reportSummary struct {
	OrdersCount          int64 `json:"orders_count"`
	QtyTotal             int64 `json:"qty_total"`
	RevenueSatang        int64 `json:"revenue_satang"`
	PaidSatang           int64 `json:"paid_satang"`
	CostSatang           int64 `json:"cost_satang"`
	ShippingPaidSatang   int64 `json:"shipping_paid_satang"`
	ShippingActualSatang int64 `json:"shipping_actual_satang"`
	FeesSatang           int64 `json:"fees_satang"`
	ProfitSatang         int64 `json:"profit_satang"`
	LegacyProfitSatang   int64 `json:"legacy_profit_satang"`
	MarginBP             int32 `json:"margin_bp"`
	LegacyMarginBP       int32 `json:"legacy_margin_bp"`
	CustomersCount       int64 `json:"customers_count"`
}

type monthlyPoint struct {
	Month          string `json:"month"`
	OrdersCount    int64  `json:"orders_count"`
	QtyTotal       int64  `json:"qty_total"`
	RevenueSatang  int64  `json:"revenue_satang"`
	PaidSatang     int64  `json:"paid_satang"`
	CostSatang     int64  `json:"cost_satang"`
	ProfitSatang   int64  `json:"profit_satang"`
	MarginBP       int32  `json:"margin_bp"`
	LegacyMarginBP int32  `json:"legacy_margin_bp"`
}

type productPoint struct {
	Category           string `json:"category"`
	Brand              string `json:"brand"`
	OrdersCount        int64  `json:"orders_count"`
	QtyTotal           int64  `json:"qty_total"`
	RevenueSatang      int64  `json:"revenue_satang"`
	CostSatang         int64  `json:"cost_satang"`
	ProfitSatang       int64  `json:"profit_satang"`
	LegacyProfitSatang int64  `json:"legacy_profit_satang"`
}

type channelPoint struct {
	ChannelCode   string `json:"channel_code"`
	ChannelLabel  string `json:"channel_label"`
	OrdersCount   int64  `json:"orders_count"`
	RevenueSatang int64  `json:"revenue_satang"`
}

type gradePoint struct {
	Dimension      string `json:"dimension"`
	GradeCode      string `json:"grade_code"`
	GradeLabel     string `json:"grade_label"`
	CustomersCount int64  `json:"customers_count"`
	RevenueSatang  int64  `json:"revenue_satang"`
}

type topCustomerPoint struct {
	ID             int64   `json:"id"`
	Slug           string  `json:"slug"`
	Name           string  `json:"name"`
	OrdersCount    int64   `json:"orders_count"`
	RevenueSatang  int64   `json:"revenue_satang"`
	PriceGradeCode *string `json:"price_grade_code"`
	TalkGradeCode  *string `json:"talk_grade_code"`
	LastPurchaseOn *string `json:"last_purchase_on"`
}

func (s *salesService) ReportSummary(ctx context.Context, window dateRange) (*reportSummary, error) {
	from, to := window.bounds()

	var summary reportSummary
	err := s.pool.QueryRow(ctx, `SELECT
       count(*)::bigint,
       COALESCE(SUM(qty_total), 0)::bigint,
       COALESCE(SUM(bargained_total_satang), 0)::bigint,
       COALESCE(SUM(paid_total_satang), 0)::bigint,
       COALESCE(SUM(cost_total_satang), 0)::bigint,
       COALESCE(SUM(shipping_paid_satang), 0)::bigint,
       COALESCE(SUM(shipping_actual_satang), 0)::bigint,
       COALESCE(SUM(fees_satang), 0)::bigint,
       COALESCE(SUM(profit_satang), 0)::bigint,
       COALESCE(SUM(legacy_profit_satang), 0)::bigint,
       CASE WHEN COALESCE(SUM(bargained_total_satang), 0) = 0 THEN 0
            ELSE (COALESCE(SUM(profit_satang), 0) * 10000 / SUM(bargained_total_satang)) END::int,
       CASE WHEN COALESCE(SUM(bargained_total_satang), 0) = 0 THEN 0
            ELSE (COALESCE(SUM(legacy_profit_satang), 0) * 10000 / SUM(bargained_total_satang)) END::int,
       count(DISTINCT customer_id)::bigint
FROM v_order_360
WHERE `+closedStatuses+`
  AND ($1::date IS NULL OR sale_day >= $1::date)
  AND ($2::date IS NULL OR sale_day <= $2::date)`, from, to).Scan(
		&summary.OrdersCount, &summary.QtyTotal, &summary.RevenueSatang, &summary.PaidSatang,
		&summary.CostSatang, &summary.ShippingPaidSatang, &summary.ShippingActualSatang, &summary.FeesSatang,
		&summary.ProfitSatang, &summary.LegacyProfitSatang,
		&summary.MarginBP, &summary.LegacyMarginBP, &summary.CustomersCount)
	if err != nil {
		return nil, fmt.Errorf("report summary: %w", err)
	}
	return &summary, nil
}

func (s *salesService) ReportMonthly(ctx context.Context, window dateRange) ([]monthlyPoint, error) {
	from, to := window.bounds()

	items, err := collectRows(ctx, s.pool, `SELECT
       to_char(sale_day, 'YYYY-MM'),
       count(*)::bigint,
       COALESCE(SUM(qty_total), 0)::bigint,
       COALESCE(SUM(bargained_total_satang), 0)::bigint,
       COALESCE(SUM(paid_total_satang), 0)::bigint,
       COALESCE(SUM(cost_total_satang), 0)::bigint,
       COALESCE(SUM(profit_satang), 0)::bigint,
       CASE WHEN COALESCE(SUM(bargained_total_satang), 0) = 0 THEN 0
            ELSE (COALESCE(SUM(profit_satang), 0) * 10000 / SUM(bargained_total_satang)) END::int,
       CASE WHEN COALESCE(SUM(bargained_total_satang), 0) = 0 THEN 0
            ELSE (COALESCE(SUM(legacy_profit_satang), 0) * 10000 / SUM(bargained_total_satang)) END::int
FROM v_order_360
WHERE `+closedStatuses+`
  AND ($1::date IS NULL OR sale_day >= $1::date)
  AND ($2::date IS NULL OR sale_day <= $2::date)
GROUP BY 1
ORDER BY 1`, []any{from, to},
		func(row pgx.Rows) (monthlyPoint, error) {
			var item monthlyPoint
			err := row.Scan(&item.Month, &item.OrdersCount, &item.QtyTotal, &item.RevenueSatang,
				&item.PaidSatang, &item.CostSatang, &item.ProfitSatang, &item.MarginBP,
				&item.LegacyMarginBP)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("report monthly: %w", err)
	}
	return items, nil
}

func (s *salesService) ReportProducts(ctx context.Context, window dateRange) ([]productPoint, error) {
	from, to := window.bounds()

	items, err := collectRows(ctx, s.pool, `WITH per_item AS (
    SELECT o.id AS order_id,
           COALESCE(pr.category, NULLIF(btrim(oi.category_snapshot), ''), 'ไม่ระบุ') AS category,
           COALESCE(pr.brand, NULLIF(btrim(oi.brand_snapshot), ''), 'ไม่ระบุ') AS brand,
           oi.qty,
           oi.line_price_satang,
           oi.line_cost_satang,
           oi.line_price_satang - oi.line_cost_satang AS line_profit_satang,
           ROUND(oi.line_price_satang::numeric
                 * COALESCE(o.legacy_profit_satang, 0)
                 / NULLIF(o.bargained_total_satang, 0)) AS line_legacy_profit_satang
    FROM v_order_360 o
    JOIN order_items oi ON oi.order_id = o.id
    LEFT JOIN products pr ON pr.id = oi.product_id
    WHERE o.status NOT IN ('cancelled', 'refunded')
      AND ($1::date IS NULL OR o.sale_day >= $1::date)
      AND ($2::date IS NULL OR o.sale_day <= $2::date)
)
SELECT category, brand,
       count(DISTINCT order_id)::bigint,
       COALESCE(SUM(qty), 0)::bigint,
       COALESCE(SUM(line_price_satang), 0)::bigint,
       COALESCE(SUM(line_cost_satang), 0)::bigint,
       COALESCE(SUM(line_profit_satang), 0)::bigint,
       COALESCE(SUM(line_legacy_profit_satang), 0)::bigint
FROM per_item
GROUP BY category, brand
ORDER BY 5 DESC, category, brand`, []any{from, to},
		func(row pgx.Rows) (productPoint, error) {
			var item productPoint
			err := row.Scan(&item.Category, &item.Brand, &item.OrdersCount, &item.QtyTotal,
				&item.RevenueSatang, &item.CostSatang, &item.ProfitSatang, &item.LegacyProfitSatang)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("report products: %w", err)
	}
	return items, nil
}

func (s *salesService) ReportChannels(ctx context.Context, window dateRange) ([]channelPoint, error) {
	from, to := window.bounds()

	items, err := collectRows(ctx, s.pool, `SELECT
       COALESCE(preferred_channel_code, 'unknown'),
       COALESCE(preferred_channel_label, 'ไม่ระบุ'),
       count(*)::bigint,
       COALESCE(SUM(bargained_total_satang), 0)::bigint
FROM v_order_360
WHERE `+closedStatuses+`
  AND ($1::date IS NULL OR sale_day >= $1::date)
  AND ($2::date IS NULL OR sale_day <= $2::date)
GROUP BY 1, 2
ORDER BY 3 DESC, 1`, []any{from, to},
		func(row pgx.Rows) (channelPoint, error) {
			var item channelPoint
			err := row.Scan(&item.ChannelCode, &item.ChannelLabel, &item.OrdersCount, &item.RevenueSatang)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("report channels: %w", err)
	}
	return items, nil
}

func (s *salesService) ReportGrades(ctx context.Context, window dateRange) ([]gradePoint, error) {
	from, to := window.bounds()

	items, err := collectRows(ctx, s.pool, `WITH customer_revenue AS (
    SELECT customer_id, SUM(bargained_total_satang)::bigint AS revenue_satang
    FROM v_order_360
    WHERE `+closedStatuses+`
      AND ($1::date IS NULL OR sale_day >= $1::date)
      AND ($2::date IS NULL OR sale_day <= $2::date)
    GROUP BY customer_id
)
SELECT 'price'::text AS dimension, pg.code, pg.label_th,
       count(c.id)::bigint, COALESCE(SUM(cr.revenue_satang), 0)::bigint
FROM price_grades pg
LEFT JOIN customers c ON c.price_grade_id = pg.id AND c.deleted_at IS NULL
LEFT JOIN customer_revenue cr ON cr.customer_id = c.id
GROUP BY pg.code, pg.label_th, pg.severity
UNION ALL
SELECT 'urgency', ug.code, ug.label_th,
       count(c.id)::bigint, COALESCE(SUM(cr.revenue_satang), 0)::bigint
FROM urgency_grades ug
LEFT JOIN customers c ON c.urgency_grade_id = ug.id AND c.deleted_at IS NULL
LEFT JOIN customer_revenue cr ON cr.customer_id = c.id
GROUP BY ug.code, ug.label_th, ug.severity
UNION ALL
SELECT 'talk', tg.code, tg.label_th,
       count(c.id)::bigint, COALESCE(SUM(cr.revenue_satang), 0)::bigint
FROM talk_grades tg
LEFT JOIN customers c ON c.talk_grade_id = tg.id AND c.deleted_at IS NULL
LEFT JOIN customer_revenue cr ON cr.customer_id = c.id
GROUP BY tg.code, tg.label_th, tg.severity
UNION ALL
SELECT 'price', 'unknown', 'ไม่ระบุ', count(c.id)::bigint, COALESCE(SUM(cr.revenue_satang), 0)::bigint
FROM customers c LEFT JOIN customer_revenue cr ON cr.customer_id = c.id
WHERE c.deleted_at IS NULL AND c.price_grade_id IS NULL
UNION ALL
SELECT 'urgency', 'unknown', 'ไม่ระบุ', count(c.id)::bigint, COALESCE(SUM(cr.revenue_satang), 0)::bigint
FROM customers c LEFT JOIN customer_revenue cr ON cr.customer_id = c.id
WHERE c.deleted_at IS NULL AND c.urgency_grade_id IS NULL
UNION ALL
SELECT 'talk', 'unknown', 'ไม่ระบุ', count(c.id)::bigint, COALESCE(SUM(cr.revenue_satang), 0)::bigint
FROM customers c LEFT JOIN customer_revenue cr ON cr.customer_id = c.id
WHERE c.deleted_at IS NULL AND c.talk_grade_id IS NULL
ORDER BY 1, 2`, []any{from, to},
		func(row pgx.Rows) (gradePoint, error) {
			var item gradePoint
			err := row.Scan(&item.Dimension, &item.GradeCode, &item.GradeLabel,
				&item.CustomersCount, &item.RevenueSatang)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("report grades: %w", err)
	}
	return items, nil
}

func (s *salesService) ReportTopCustomers(ctx context.Context, window dateRange) ([]topCustomerPoint, error) {
	from, to := window.bounds()

	items, err := collectRows(ctx, s.pool, `WITH customer_stats AS (
    SELECT customer_id,
           count(*)::bigint AS orders_count,
           COALESCE(SUM(bargained_total_satang), 0)::bigint AS revenue_satang,
           MAX(sale_day) AS last_purchase_on
    FROM v_order_360
    WHERE `+closedStatuses+`
      AND ($1::date IS NULL OR sale_day >= $1::date)
      AND ($2::date IS NULL OR sale_day <= $2::date)
    GROUP BY customer_id
)
SELECT c.id, cs.slug, c.name, s.orders_count, s.revenue_satang,
       c.price_grade_code, c.talk_grade_code, to_char(s.last_purchase_on, 'YYYY-MM-DD')
FROM customer_stats s
JOIN v_customer_360 c ON c.id = s.customer_id
JOIN customers cs ON cs.id = c.id
ORDER BY s.revenue_satang DESC, c.id
LIMIT 10`, []any{from, to},
		func(row pgx.Rows) (topCustomerPoint, error) {
			var item topCustomerPoint
			err := row.Scan(&item.ID, &item.Slug, &item.Name, &item.OrdersCount, &item.RevenueSatang,
				&item.PriceGradeCode, &item.TalkGradeCode, &item.LastPurchaseOn)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("report top customers: %w", err)
	}
	return items, nil
}
