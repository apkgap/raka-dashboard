package httpserver

import (
	"context"
	"fmt"
	"net/http"
	"sort"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
)

// The two "mix" aggregates behind the customer and product screens. Each one
// answers the count question of a single screen in one call, so the browser
// never has to page through a list to add up what it already knows:
//
//   - customer-mix counts customers per condition (gender, type, relationship,
//     preferred channel, price grade) and adds the lifetime revenue of each
//     group inside the window;
//   - product-mix counts products by catalog state and by the fixed price
//     histogram.
//
// Counts are always counts of the thing named by the key - customers, not
// orders; products, not sale lines. The revenue subquery is aggregated per
// customer before it is joined, so one customer with ten orders can never turn
// into ten counted customers.

const (
	unknownGroupCode  = "unknown"
	unknownGroupLabel = "ไม่ระบุ"
)

// ---------------------------------------------------------------------------
// Group shape shared by every breakdown
// ---------------------------------------------------------------------------

// mixGroup is one row of a customer breakdown: the code the dimension table
// uses, its Thai label, how many customers fall in it and what they spent
// inside the window.
type mixGroup struct {
	Code          string `json:"code"`
	Label         string `json:"label"`
	Customers     int64  `json:"customers"`
	RevenueSatang int64  `json:"revenue_satang"`
}

// mixGroupList is the one place a breakdown gets its final shape, so every
// chart is built the same way:
//
//   - a missing value is the group code "unknown" labelled ไม่ระบุ, never a
//     dropped row: the gap is information a chart should draw;
//   - the unknown group is always present, even when nothing is unknown, so a
//     screen can rely on the bucket existing and show 0 instead of guessing;
//   - the biggest groups come first, ties broken by code, and the unknown group
//     is pinned last like the "other" bucket of a chart;
//   - the result is never nil, so the JSON is [] and not null.
func mixGroupList(groups []mixGroup) []mixGroup {
	shaped := make([]mixGroup, 0, len(groups)+1)
	seenUnknown := false

	for _, group := range groups {
		if group.Code == "" {
			group.Code = unknownGroupCode
		}
		if group.Code == unknownGroupCode {
			group.Label = unknownGroupLabel
			seenUnknown = true
		}
		shaped = append(shaped, group)
	}

	if !seenUnknown {
		shaped = append(shaped, mixGroup{Code: unknownGroupCode, Label: unknownGroupLabel})
	}

	sort.SliceStable(shaped, func(i, j int) bool {
		if (shaped[i].Code == unknownGroupCode) != (shaped[j].Code == unknownGroupCode) {
			// The unknown group sorts after every known one.
			return shaped[j].Code == unknownGroupCode
		}
		if shaped[i].Customers != shaped[j].Customers {
			return shaped[i].Customers > shaped[j].Customers
		}
		return shaped[i].Code < shaped[j].Code
	})
	return shaped
}

// ---------------------------------------------------------------------------
// Customer mix
// ---------------------------------------------------------------------------

type customerMixPayload struct {
	TotalCustomers int64      `json:"total_customers"`
	WithOrders     int64      `json:"with_orders"`
	ByGender       []mixGroup `json:"by_gender"`
	ByType         []mixGroup `json:"by_type"`
	ByRelationship []mixGroup `json:"by_relationship"`
	ByChannel      []mixGroup `json:"by_channel"`
	ByPriceGrade   []mixGroup `json:"by_price_grade"`
}

// mixRow is one row of the UNION ALL below: which breakdown the row belongs to
// plus the group it counts.
type mixRow struct {
	Dimension     string
	Code          string
	Label         string
	Customers     int64
	RevenueSatang int64
}

// customerMixQuery counts the live customers of every dimension in one pass.
//
// The revenue CTE is grouped by customer_id first, so the LEFT JOIN adds at
// most one row per customer and count(DISTINCT c.id) can never be inflated by
// the join. The window filters the revenue only: a customer is counted for who
// they are, not for what they bought, which is why a customer with no closed
// order in the window still appears with revenue 0.
func customerMixQuery() string {
	return `WITH rev AS (
    SELECT o.customer_id, SUM(o.bargained_total_satang)::bigint AS revenue_satang
    FROM v_order_360 o
    WHERE ` + closedStatuses + `
      AND ($1::date IS NULL OR o.sale_day >= $1::date)
      AND ($2::date IS NULL OR o.sale_day <= $2::date)
    GROUP BY 1
), live AS (
    SELECT c.id,
           c.gender_id,
           c.customer_type_id,
           c.relationship_id,
           c.preferred_channel_id,
           c.price_grade_id,
           COALESCE(rev.revenue_satang, 0)::bigint AS revenue_satang
    FROM customers c
    LEFT JOIN rev ON rev.customer_id = c.id
    WHERE c.deleted_at IS NULL
)
SELECT 'gender'::text, COALESCE(g.code::text, 'unknown'), COALESCE(g.label_th, 'ไม่ระบุ'),
       count(DISTINCT l.id)::bigint, COALESCE(SUM(l.revenue_satang), 0)::bigint
FROM live l LEFT JOIN genders g ON g.id = l.gender_id
GROUP BY 1, 2, 3
UNION ALL
SELECT 'type', COALESCE(ct.code, 'unknown'), COALESCE(ct.label_th, 'ไม่ระบุ'),
       count(DISTINCT l.id)::bigint, COALESCE(SUM(l.revenue_satang), 0)::bigint
FROM live l LEFT JOIN customer_types ct ON ct.id = l.customer_type_id
GROUP BY 1, 2, 3
UNION ALL
SELECT 'relationship', COALESCE(rt.code, 'unknown'), COALESCE(rt.label_th, 'ไม่ระบุ'),
       count(DISTINCT l.id)::bigint, COALESCE(SUM(l.revenue_satang), 0)::bigint
FROM live l LEFT JOIN relationship_types rt ON rt.id = l.relationship_id
GROUP BY 1, 2, 3
UNION ALL
SELECT 'channel', COALESCE(dc.code, 'unknown'), COALESCE(dc.label_th, 'ไม่ระบุ'),
       count(DISTINCT l.id)::bigint, COALESCE(SUM(l.revenue_satang), 0)::bigint
FROM live l LEFT JOIN delivery_channels dc ON dc.id = l.preferred_channel_id
GROUP BY 1, 2, 3
UNION ALL
SELECT 'price_grade', COALESCE(pg.code::text, 'unknown'), COALESCE(pg.label_th, 'ไม่ระบุ'),
       count(DISTINCT l.id)::bigint, COALESCE(SUM(l.revenue_satang), 0)::bigint
FROM live l LEFT JOIN price_grades pg ON pg.id = l.price_grade_id
GROUP BY 1, 2, 3
ORDER BY 1, 4 DESC, 2`
}

func (s *salesService) ReportCustomerMix(ctx context.Context, window dateRange) (*customerMixPayload, error) {
	from, to := window.bounds()

	rows, err := collectRows(ctx, s.pool, customerMixQuery(), []any{from, to},
		func(row pgx.Rows) (mixRow, error) {
			var item mixRow
			err := row.Scan(&item.Dimension, &item.Code, &item.Label, &item.Customers, &item.RevenueSatang)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("customer mix: %w", err)
	}

	byDimension := make(map[string][]mixGroup, 5)
	for _, row := range rows {
		byDimension[row.Dimension] = append(byDimension[row.Dimension], mixGroup{
			Code:          row.Code,
			Label:         row.Label,
			Customers:     row.Customers,
			RevenueSatang: row.RevenueSatang,
		})
	}

	// with_orders counts the live customers that own at least one closed order
	// in the window, so it is directly comparable with total_customers.
	var total, withOrders int64
	if err := s.pool.QueryRow(ctx, `SELECT
       count(*)::bigint,
       count(*) FILTER (WHERE EXISTS (
           SELECT 1 FROM v_order_360 o
           WHERE o.customer_id = c.id
             AND `+closedStatuses+`
             AND ($1::date IS NULL OR o.sale_day >= $1::date)
             AND ($2::date IS NULL OR o.sale_day <= $2::date)
       ))::bigint
FROM customers c
WHERE c.deleted_at IS NULL`, from, to).Scan(&total, &withOrders); err != nil {
		return nil, fmt.Errorf("customer mix totals: %w", err)
	}

	return &customerMixPayload{
		TotalCustomers: total,
		WithOrders:     withOrders,
		ByGender:       mixGroupList(byDimension["gender"]),
		ByType:         mixGroupList(byDimension["type"]),
		ByRelationship: mixGroupList(byDimension["relationship"]),
		ByChannel:      mixGroupList(byDimension["channel"]),
		ByPriceGrade:   mixGroupList(byDimension["price_grade"]),
	}, nil
}

// ---------------------------------------------------------------------------
// Product mix
// ---------------------------------------------------------------------------

// priceBucket is one bar of the fixed price histogram: the label prints baht,
// the count is how many products land in that step.
type priceBucket struct {
	Label string `json:"label"`
	Count int64  `json:"count"`
}

// The price histogram is fixed on purpose: 500-baht steps up to 5,000 baht, then
// everything above. Fixed edges mean two runs, and two screens, can compare
// bars without agreeing on a bin first. Every edge is stored in satang like
// every other money value; only the label is printed in baht.
const (
	priceBucketStepSatang = 50000  // 500 บาท
	priceBucketTopSatang  = 500000 // 5,000 บาท
)

// priceBucketCount is the ten steps plus the open-ended 5,000+ bucket.
const priceBucketCount = int(priceBucketTopSatang/priceBucketStepSatang) + 1

// priceBucketLabels is built once: "0–500", "500–1,000", ... "4,500–5,000",
// "5,000+". The dash is an en dash to match the other Thai money labels.
var priceBucketLabels = buildPriceBucketLabels()

func buildPriceBucketLabels() []string {
	labels := make([]string, priceBucketCount)
	for i := range priceBucketCount - 1 {
		labels[i] = bahtLabel(int64(i)*priceBucketStepSatang) + "–" +
			bahtLabel(int64(i+1)*priceBucketStepSatang)
	}
	labels[priceBucketCount-1] = bahtLabel(priceBucketTopSatang) + "+"
	return labels
}

// bahtLabel prints satang as whole baht with thousands separators. A satang
// remainder never exists on a bucket edge, so it is dropped rather than shown.
func bahtLabel(satang int64) string {
	digits := strconv.FormatInt(satang/100, 10)
	if len(digits) <= 3 {
		return digits
	}

	var builder strings.Builder
	lead := len(digits) % 3
	if lead > 0 {
		builder.WriteString(digits[:lead])
	}
	for i := lead; i < len(digits); i += 3 {
		if builder.Len() > 0 {
			builder.WriteByte(',')
		}
		builder.WriteString(digits[i : i+3])
	}
	return builder.String()
}

// priceBucketIndex is the inverse of the label list: the first bucket starts at
// 0 and is closed on the left, the last bucket owns everything from 5,000 baht
// up. A value below 0 cannot exist (products.price_satang is checked) but would
// land in the first bucket instead of out of range.
func priceBucketIndex(satang int64) int {
	if satang <= 0 {
		return 0
	}
	index := int(satang / priceBucketStepSatang)
	if index >= priceBucketCount {
		return priceBucketCount - 1
	}
	return index
}

// priceBuckets bins values into the fixed steps, always returning every bucket
// so the payload keeps the same shape for every run. Every value lands in
// exactly one bucket, which the test asserts as a sum.
func priceBuckets(values []int64) []priceBucket {
	buckets := make([]priceBucket, priceBucketCount)
	for i, label := range priceBucketLabels {
		buckets[i].Label = label
	}
	for _, value := range values {
		buckets[priceBucketIndex(value)].Count++
	}
	return buckets
}

type productMixPayload struct {
	TotalProducts  int64         `json:"total_products"`
	Active         int64         `json:"active"`
	Archived       int64         `json:"archived"`
	WithImage      int64         `json:"with_image"`
	WithSpec       int64         `json:"with_spec"`
	CostUnknown    int64         `json:"cost_unknown"`
	StockUntracked int64         `json:"stock_untracked"`
	ByCategory     []facetValue  `json:"by_category"`
	PriceBuckets   []priceBucket `json:"price_buckets"`
}

// ReportProductMix describes the catalog as it is now: how much of it is
// archived, illustrated, specified, costed and stock-counted, split by
// category, plus the fixed price histogram. It reads products only, so it takes
// no window - see handleReportProductMix for why it still validates from/to.
func (s *salesService) ReportProductMix(ctx context.Context) (*productMixPayload, error) {
	payload := &productMixPayload{
		ByCategory:   make([]facetValue, 0),
		PriceBuckets: make([]priceBucket, 0),
	}

	if err := s.pool.QueryRow(ctx, `SELECT
       count(*)::bigint,
       count(*) FILTER (WHERE status = 'active')::bigint,
       count(*) FILTER (WHERE status = 'archived')::bigint,
       count(*) FILTER (WHERE image_path IS NOT NULL AND btrim(image_path) <> '')::bigint,
       count(*) FILTER (WHERE spec <> '{}'::jsonb)::bigint,
       count(*) FILTER (WHERE cost_source = 'unknown')::bigint,
       count(*) FILTER (WHERE NOT stock_tracked)::bigint
FROM products
WHERE deleted_at IS NULL`).Scan(
		&payload.TotalProducts, &payload.Active, &payload.Archived, &payload.WithImage,
		&payload.WithSpec, &payload.CostUnknown, &payload.StockUntracked); err != nil {
		return nil, fmt.Errorf("product mix totals: %w", err)
	}

	byCategory, err := collectRows(ctx, s.pool, `SELECT
       COALESCE(NULLIF(btrim(category), ''), 'ไม่ระบุ'),
       count(*)::bigint
FROM products
WHERE deleted_at IS NULL
GROUP BY 1
ORDER BY 2 DESC, 1`,
		nil,
		func(row pgx.Rows) (facetValue, error) {
			var item facetValue
			err := row.Scan(&item.Value, &item.Count)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("product mix categories: %w", err)
	}
	payload.ByCategory = byCategory

	prices, err := collectRows(ctx, s.pool, `SELECT price_satang
FROM products
WHERE deleted_at IS NULL`, nil,
		func(row pgx.Rows) (int64, error) {
			var price int64
			err := row.Scan(&price)
			return price, err
		})
	if err != nil {
		return nil, fmt.Errorf("product mix prices: %w", err)
	}
	payload.PriceBuckets = priceBuckets(prices)

	return payload, nil
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

func (s *Server) handleReportCustomerMix(w http.ResponseWriter, r *http.Request) {
	window, ok, paramErr := s.reportWindow(r)
	if !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	payload, err := s.sales.ReportCustomerMix(r.Context(), window)
	if err != nil {
		s.salesFailure(w, "report customer mix", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}

// handleReportProductMix keeps the from/to window of the other reports so the
// three stats calls take the same parameters and fail the same way on a
// malformed date. The catalog counts themselves are a snapshot of the current
// products, so there is nothing to window: an archived product is archived
// today no matter which dates the screen is showing.
func (s *Server) handleReportProductMix(w http.ResponseWriter, r *http.Request) {
	if _, ok, paramErr := s.reportWindow(r); !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	payload, err := s.sales.ReportProductMix(r.Context())
	if err != nil {
		s.salesFailure(w, "report product mix", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}
