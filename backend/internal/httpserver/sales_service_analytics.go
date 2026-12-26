package httpserver

import (
	"context"
	"fmt"
	"net/http"
	"sort"
	"strings"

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

// What one heatmap square counts. Most dimensions count closed orders, so their
// squares add up to the order count of the window. A dimension aggregated over
// order lines - a product category, because one order can hold two mice - would
// overstate the sales if a client labelled its axis "orders": a square there
// counts the distinct orders that contain the category, while its revenue is the
// sum of those lines. The payload says which one it is so the client can label
// the axis honestly.
const (
	matrixUnitOrders     = "orders"
	matrixUnitOrderLines = "order_lines"
)

type matrixPayload struct {
	Dimension string       `json:"dimension"`
	Unit      string       `json:"unit"`
	Rows      []matrixKey  `json:"rows"`
	Cols      []matrixKey  `json:"cols"`
	Cells     []matrixCell `json:"cells"`
}

// matrixDimension is one axis of the heatmap: how the row key is read off a
// sale, which label table names the codes, and what a square counts.
type matrixDimension struct {
	column  string // v_order_360 column holding the code; empty when rowExpr is set
	rowExpr string // SQL expression resolving the row key, blank mapped to 'unknown'
	refKind string // dimensionLabels kind for the label lookup
	unit    string // matrixUnitOrders or matrixUnitOrderLines
}

var matrixDimensions = map[string]matrixDimension{
	"price_grade":   {column: "price_grade_code", refKind: "price", unit: matrixUnitOrders},
	"talk_grade":    {column: "talk_grade_code", refKind: "talk", unit: matrixUnitOrders},
	"urgency_grade": {column: "urgency_grade_code", refKind: "urgency", unit: matrixUnitOrders},
	"channel":       {column: "preferred_channel_code", refKind: "delivery", unit: matrixUnitOrders},
	"customer_type": {column: "customer_type_code", refKind: "customer_type", unit: matrixUnitOrders},
	// The rail the money arrived on, not the coarse mechanism: one row per bank
	// account / cash drawer / group admin the shop actually reconciles against.
	"payment_method": {rowExpr: matrixPaymentRowKey, refKind: "payment_method", unit: matrixUnitOrders},
	// A catalog category, counted by sale line: see matrixLineCells for the rule.
	"product_category": {rowExpr: matrixProductCategoryRowKey, refKind: "product_category", unit: matrixUnitOrderLines},
}

// matrixDimensionOrder is the order the accepted dimensions are announced in,
// so an invalid `rows` value gets a stable, complete message.
var matrixDimensionOrder = []string{
	"price_grade", "talk_grade", "urgency_grade", "channel", "customer_type",
	"payment_method", "product_category",
}

// matrixPaymentRowKey names the payment rail of one sale. v_order_360 already
// joins payment_methods for the order, so the code is the one the payments
// list and the payment-methods report use. An imported order that never got a
// rail falls back to the coarse payments.method of its first incoming coin, and
// an order with no coin at all is the unknown row instead of a dropped sale.
const matrixPaymentRowKey = `COALESCE(
           NULLIF(btrim(v.payment_method_code), ''),
           (SELECT p.method FROM payments p
             WHERE p.order_id = v.id
             ORDER BY (p.direction = 'in') DESC, p.paid_at, p.id
             LIMIT 1),
           'unknown')`

// matrixProductCategoryRowKey names the category of one sale line: the catalog
// product when the line still points at one, else the category the workbook
// printed on the line itself, else unknown.
const matrixProductCategoryRowKey = `COALESCE(
           NULLIF(btrim(pr.category), ''),
           NULLIF(btrim(oi.category_snapshot), ''),
           'unknown')`

// matrixRowKey returns the SQL expression that resolves one row key for the
// dimension, so the label lookup and the query can never disagree about what a
// code is.
func matrixRowKey(dimension string) string {
	spec, ok := matrixDimensions[dimension]
	if !ok {
		return ""
	}
	if spec.rowExpr != "" {
		return spec.rowExpr
	}
	return `COALESCE(` + spec.column + `, 'unknown')`
}

func matrixColExpr(column, grain string) string {
	switch grain {
	case "day":
		return "to_char(" + column + ", 'YYYY-MM-DD')"
	case "week":
		return "to_char(date_trunc('week', " + column + ")::date, 'YYYY-MM-DD')"
	case "year":
		return "to_char(" + column + ", 'YYYY')"
	default:
		return "to_char(" + column + ", 'YYYY-MM')"
	}
}

func isValidMatrixGrain(grain string) bool {
	switch grain {
	case "day", "week", "month", "year":
		return true
	default:
		return false
	}
}

// matrixOrderQuery is the heatmap for a dimension read off a single order: one
// closed sale per row, time buckets across, so every square already has its own
// count and no post-processing is needed.
func matrixOrderQuery(rowKey, grain string) string {
	return `SELECT
       ` + rowKey + ` AS row_key,
       ` + matrixColExpr("sale_day", grain) + ` AS col_key,
       count(*)::bigint,
       COALESCE(SUM(bargained_total_satang), 0)::bigint
FROM v_order_360 v
WHERE ` + closedStatuses + `
  AND ($1::date IS NULL OR sale_day >= $1::date)
  AND ($2::date IS NULL OR sale_day <= $2::date)
GROUP BY 1, 2
ORDER BY 2, 1`
}

// matrixLineQuery reads one row per sale line for the dimensions that can hit
// the same order more than once. It stops at the line so the fold in Go can
// count the order ids itself; the closed-sale rule is the shared constant, so
// this heatmap cannot count a sale the other reports threw away. The CTE keeps
// that constant unambiguous: products has its own status column.
func matrixLineQuery(rowKey, grain string) string {
	return `WITH closed_sales AS (
    SELECT id, (sale_date AT TIME ZONE 'Asia/Bangkok')::date AS sale_day
    FROM orders WHERE ` + closedStatuses + `
)
SELECT
       o.id,
       ` + matrixColExpr("o.sale_day", grain) + ` AS col_key,
       ` + rowKey + ` AS row_key,
       oi.line_price_satang::bigint
FROM order_items oi
JOIN closed_sales o ON o.id = oi.order_id
LEFT JOIN products pr ON pr.id = oi.product_id
WHERE ($1::date IS NULL OR o.sale_day >= $1::date)
  AND ($2::date IS NULL OR o.sale_day <= $2::date)
ORDER BY 2, 3, 1`
}

// matrixLine is one sale line cut down to what the heatmap needs: which order
// and month it belongs to, the row it lands in, and what the line was worth.
type matrixLine struct {
	OrderID         int64
	Col             string
	Row             string
	LinePriceSatang int64
}

// matrixLineCells folds sale lines into heatmap cells.
//
// The rule is the one that makes this dimension honest: a square counts orders,
// not lines. An order with two lines of the same category in the same month is
// one order in that square - both line prices add to its revenue, but it is
// counted once. A fold that counted rows would report two sales where the shop
// made one. A blank row key is folded into the concrete unknown row so the gap
// is drawn instead of disappearing.
func matrixLineCells(lines []matrixLine) []matrixCell {
	type tally struct {
		orders  map[int64]struct{}
		revenue int64
	}

	tallies := make(map[string]*tally, len(lines))
	for _, line := range lines {
		if strings.TrimSpace(line.Row) == "" {
			line.Row = unknownGroupCode
		}
		key := line.Col + "\x00" + line.Row
		cell, ok := tallies[key]
		if !ok {
			cell = &tally{orders: make(map[int64]struct{}, 1)}
			tallies[key] = cell
		}
		cell.orders[line.OrderID] = struct{}{}
		cell.revenue += line.LinePriceSatang
	}

	cells := make([]matrixCell, 0, len(tallies))
	for key, cell := range tallies {
		col, row, _ := strings.Cut(key, "\x00")
		cells = append(cells, matrixCell{
			Row:           row,
			Col:           col,
			OrdersCount:   int64(len(cell.orders)),
			RevenueSatang: cell.revenue,
		})
	}
	// Same order as the SQL path: month across, row down, so the payload of
	// every dimension reads the same way.
	sort.SliceStable(cells, func(i, j int) bool {
		if cells[i].Col != cells[j].Col {
			return cells[i].Col < cells[j].Col
		}
		return cells[i].Row < cells[j].Row
	})
	return cells
}

// matrixCellsFromLines runs the line query and folds its lines into cells. The
// fold is where an order is counted once, so it happens in Go where it is
// testable without a database.
func (s *salesService) matrixCellsFromLines(ctx context.Context, rowKey, grain string, from, to any) ([]matrixCell, error) {
	lines, err := collectRows(ctx, s.pool, matrixLineQuery(rowKey, grain), []any{from, to},
		func(row pgx.Rows) (matrixLine, error) {
			var line matrixLine
			err := row.Scan(&line.OrderID, &line.Col, &line.Row, &line.LinePriceSatang)
			return line, err
		})
	if err != nil {
		return nil, err
	}
	return matrixLineCells(lines), nil
}

func (s *salesService) ReportMatrix(ctx context.Context, window dateRange, dimension string) (*matrixPayload, error) {
	return s.ReportMatrixGrain(ctx, window, dimension, "month")
}

func (s *salesService) ReportMatrixGrain(ctx context.Context, window dateRange, dimension, grain string) (*matrixPayload, error) {
	spec, ok := matrixDimensions[dimension]
	if !ok {
		return nil, fmt.Errorf("unknown matrix dimension %q", dimension)
	}
	if !isValidMatrixGrain(grain) {
		grain = "month"
	}

	from, to := window.bounds()
	rowKey := matrixRowKey(dimension)

	var cells []matrixCell
	var err error
	if spec.unit == matrixUnitOrderLines {
		cells, err = s.matrixCellsFromLines(ctx, rowKey, grain, from, to)
	} else {
		cells, err = collectRows(ctx, s.pool, matrixOrderQuery(rowKey, grain), []any{from, to},
			func(row pgx.Rows) (matrixCell, error) {
				var cell matrixCell
				err := row.Scan(&cell.Row, &cell.Col, &cell.OrdersCount, &cell.RevenueSatang)
				return cell, err
			})
	}
	if err != nil {
		return nil, fmt.Errorf("matrix %s: %w", dimension, err)
	}

	labels, err := s.dimensionLabels(ctx, spec.refKind)
	if err != nil {
		return nil, err
	}

	cols, err := collectRows(ctx, s.pool, `SELECT DISTINCT `+matrixColExpr("sale_day", grain)+`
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

	return &matrixPayload{
		Dimension: dimension,
		Unit:      spec.unit,
		Rows:      rows,
		Cols:      cols,
		Cells:     cells,
	}, nil
}

// dimensionLabels names the codes of one dimension. Every kind lives in this
// single UNION so a screen never pays for a second round trip, and so a code
// added to a table shows up in every report that prints it.
func (s *salesService) dimensionLabels(ctx context.Context, kind string) (map[string]string, error) {
	rows, err := s.pool.Query(ctx, `SELECT code, label_th FROM (
    SELECT code::text AS code, label_th FROM genders WHERE $1 = 'gender'
    UNION ALL SELECT code::text, label_th FROM price_grades WHERE $1 = 'price'
    UNION ALL SELECT code::text, label_th FROM urgency_grades WHERE $1 = 'urgency'
    UNION ALL SELECT code::text, label_th FROM talk_grades WHERE $1 = 'talk'
    UNION ALL SELECT code, label_th FROM customer_types WHERE $1 = 'customer_type'
    UNION ALL SELECT code, label_th FROM delivery_channels WHERE $1 = 'delivery'
    UNION ALL SELECT code, label_th FROM payment_methods WHERE $1 IN ('payment', 'payment_method')
    UNION ALL SELECT code, label_th FROM (VALUES
        ('installment'::text, 'ผ่อนชำระ'::text),
        ('legacy'::text, 'ข้อมูลเดิม'::text)
    ) AS coarse_payments(code, label_th) WHERE $1 = 'payment_method'
    UNION ALL SELECT code, label_th FROM (VALUES
        ('mouse'::text, 'เมาส์'::text),
        ('keyboard'::text, 'คีย์บอร์ด'::text),
        ('keycap'::text, 'คีย์แคป'::text),
        ('headset'::text, 'หูฟัง'::text),
        ('mousepad'::text, 'แผ่นรองเมาส์ / สาย'::text),
        ('accessory'::text, 'จอ / สาย / อุปกรณ์เสริม'::text)
    ) AS product_categories(code, label_th) WHERE $1 = 'product_category'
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
			"rows must be one of: "+strings.Join(matrixDimensionOrder, ", "))
		return
	}

	grain := r.URL.Query().Get("grain")
	if grain == "" {
		grain = "month"
	}
	if !isValidMatrixGrain(grain) {
		writeError(w, http.StatusBadRequest, apiCodeInvalidCode,
			"grain must be one of: day, week, month, year")
		return
	}

	payload, err := s.sales.ReportMatrixGrain(r.Context(), window, dimension, grain)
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
