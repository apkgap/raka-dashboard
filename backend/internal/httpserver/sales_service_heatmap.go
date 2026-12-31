package httpserver

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// Sales heatmap: one endpoint that answers the sales screen's รายวัน /
// วันในสัปดาห์ / รายเดือน / รายปี filter from the same closed orders, so the
// four grains can never disagree about a total.
//
// Only one query runs — the per-Bangkok-sale-day counts and revenue — and every
// coarser grain is a fold over those days. That keeps the endpoint at one round
// trip whatever the grain, and it puts the fold somewhere a test can reach it
// without a database. Revenue is bargained_total_satang, the figure
// /reports/matrix and /reports/summary report, never what was paid.

const (
	heatmapGrainDay     = "day"
	heatmapGrainWeekday = "weekday"
	heatmapGrainMonth   = "month"
	heatmapGrainYear    = "year"
)

// heatmapGrainCodes fixes the order the invalid_code message lists the grains
// in. grain defaults to month.
var heatmapGrainCodes = []string{heatmapGrainDay, heatmapGrainWeekday, heatmapGrainMonth, heatmapGrainYear}

// heatmapWeekdayLabels is indexed 0=Monday..6=Sunday, matching both ISO dow-1
// and Go's (Weekday+6)%7. The labels live here so the client never keeps a
// second copy that can drift from the counts beside it.
var heatmapWeekdayLabels = [7]string{"จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."}

type heatmapTotal struct {
	OrdersCount   int64 `json:"orders_count"`
	RevenueSatang int64 `json:"revenue_satang"`
	ProfitSatang  int64 `json:"profit_satang"`
}

// heatmapCell is one square of the heatmap. Each grain carries its own key
// fields, so each grain has its own shape; the guard in assertTotals reads all
// four through this single pair instead of knowing the shapes. The interface is
// also why the cells marshal to their own JSON instead of a union of every
// grain's fields.
type heatmapCell interface {
	heatmapAmount() heatmapTotal
}

// heatmapDayCell is one calendar day that has sales. Days with no closed order
// are omitted rather than sent as zeros: the client already knows the window
// and fills the gaps itself.
type heatmapDayCell struct {
	Day           string `json:"day"`
	Weekday       int    `json:"weekday"`
	OrdersCount   int64  `json:"orders_count"`
	RevenueSatang int64  `json:"revenue_satang"`
	ProfitSatang  int64  `json:"profit_satang"`
	// Customers names the buyers of that day, busiest first, capped at five so a
	// tooltip stays readable. The count is what makes the name useful.
	Customers []heatmapBuyer `json:"customers,omitempty"`
}

type heatmapBuyer struct {
	Name          string `json:"name"`
	OrdersCount   int64  `json:"orders_count"`
	RevenueSatang int64  `json:"revenue_satang"`
}

func (c heatmapDayCell) heatmapAmount() heatmapTotal {
	return heatmapTotal{OrdersCount: c.OrdersCount, RevenueSatang: c.RevenueSatang, ProfitSatang: c.ProfitSatang}
}

// heatmapWeekdayCell is one column of the weekday view. Days is how many of
// that weekday fall inside the window, so the screen can show a per-day
// average. The seven columns are always present, zero-filled, so the client
// draws the same axis for an empty week as for a busy one.
type heatmapWeekdayCell struct {
	Weekday       int    `json:"weekday"`
	Label         string `json:"label"`
	OrdersCount   int64  `json:"orders_count"`
	RevenueSatang int64  `json:"revenue_satang"`
	ProfitSatang  int64  `json:"profit_satang"`
	Days          int    `json:"days"`
}

func (c heatmapWeekdayCell) heatmapAmount() heatmapTotal {
	return heatmapTotal{OrdersCount: c.OrdersCount, RevenueSatang: c.RevenueSatang, ProfitSatang: c.ProfitSatang}
}

// heatmapMonthCell is one month that has sales.
type heatmapMonthCell struct {
	Year          int    `json:"year"`
	Month         int    `json:"month"`
	Label         string `json:"label"`
	OrdersCount   int64  `json:"orders_count"`
	RevenueSatang int64  `json:"revenue_satang"`
	ProfitSatang  int64  `json:"profit_satang"`
}

func (c heatmapMonthCell) heatmapAmount() heatmapTotal {
	return heatmapTotal{OrdersCount: c.OrdersCount, RevenueSatang: c.RevenueSatang, ProfitSatang: c.ProfitSatang}
}

// heatmapYearCell is one year that has sales.
type heatmapYearCell struct {
	Year          int   `json:"year"`
	OrdersCount   int64 `json:"orders_count"`
	RevenueSatang int64 `json:"revenue_satang"`
	ProfitSatang  int64 `json:"profit_satang"`
}

func (c heatmapYearCell) heatmapAmount() heatmapTotal {
	return heatmapTotal{OrdersCount: c.OrdersCount, RevenueSatang: c.RevenueSatang, ProfitSatang: c.ProfitSatang}
}

type heatmapPayload struct {
	Grain string        `json:"grain"`
	From  string        `json:"from"`
	To    string        `json:"to"`
	Total heatmapTotal  `json:"total"`
	Cells []heatmapCell `json:"cells"`
}

// heatmapRow is one sale day as the single query returns it, and the unit every
// grain folds.
type heatmapRow struct {
	Day           string
	OrdersCount   int64
	RevenueSatang int64
	ProfitSatang  int64
}

// ---------------------------------------------------------------------------
// Fold
// ---------------------------------------------------------------------------

// heatmapDayKey splits the YYYY-MM-DD the query formats into the parts every
// grain groups by. A date is read as a plain calendar day: no zone conversion
// happens here, because sale_day is already a Bangkok day.
func heatmapDayKey(day string) (year, month, weekday int, ok bool) {
	parsed, err := time.Parse("2006-01-02", day)
	if err != nil {
		return 0, 0, 0, false
	}
	return parsed.Year(), int(parsed.Month()), (int(parsed.Weekday()) + 6) % 7, true
}

// heatmapDayCells passes the daily rows through: the query already returned one
// row per day, so the day grain is a rename, not an aggregate.
// heatmapBuyers returns, per Bangkok sale day, the customers who bought that day.
// One query for the whole window keeps it at a single round trip.
func (s *salesService) heatmapBuyers(ctx context.Context, from, to any) (map[string][]heatmapBuyer, error) {
	rows, err := collectRows(ctx, s.pool, `SELECT day::text, name, orders, revenue FROM (
    SELECT (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date AS day,
           c.name,
           count(*)::bigint AS orders,
           COALESCE(SUM(o.bargained_total_satang), 0)::bigint AS revenue,
           row_number() OVER (
             PARTITION BY (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date
             ORDER BY count(*) DESC, SUM(o.bargained_total_satang) DESC, c.name
           ) AS rn
    FROM orders o
    JOIN customers c ON c.id = o.customer_id
    WHERE o.status NOT IN ('cancelled', 'refunded')
      AND ($1::date IS NULL OR (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date >= $1::date)
      AND ($2::date IS NULL OR (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date <= $2::date)
    GROUP BY 1, 2
) ranked WHERE rn <= 5 ORDER BY day, rn`, []any{from, to},
		func(row pgx.Rows) (struct {
			Day   string
			Buyer heatmapBuyer
		}, error) {
			var item struct {
				Day   string
				Buyer heatmapBuyer
			}
			err := row.Scan(&item.Day, &item.Buyer.Name, &item.Buyer.OrdersCount, &item.Buyer.RevenueSatang)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("heatmap buyers: %w", err)
	}
	buyers := make(map[string][]heatmapBuyer, len(rows))
	for _, item := range rows {
		buyers[item.Day] = append(buyers[item.Day], item.Buyer)
	}
	return buyers, nil
}

// attachBuyers fills the day cells' customer list.
func attachBuyers(cells []heatmapCell, buyers map[string][]heatmapBuyer) {
	for i, cell := range cells {
		day, ok := cell.(heatmapDayCell)
		if !ok {
			continue
		}
		day.Customers = buyers[day.Day]
		cells[i] = day
	}
}

func heatmapDayCells(rows []heatmapRow) []heatmapCell {
	cells := make([]heatmapCell, 0, len(rows))
	for _, row := range rows {
		_, _, weekday, ok := heatmapDayKey(row.Day)
		if !ok {
			// The query formats the day itself; an unparsable one is a bug,
			// and the totals guard below turns it into a 500 rather than a
			// silently short heatmap.
			continue
		}
		cells = append(cells, heatmapDayCell{
			Day:           row.Day,
			Weekday:       weekday,
			OrdersCount:   row.OrdersCount,
			RevenueSatang: row.RevenueSatang,
			ProfitSatang:  row.ProfitSatang,
		})
	}
	return cells
}

// heatmapMonthCells folds the days into months. Rows arrive ordered by day, so
// the months come out ordered too without a second sort.
func heatmapMonthCells(rows []heatmapRow) []heatmapCell {
	cells := make([]heatmapCell, 0, len(rows))
	index := make(map[string]int, len(rows))
	for _, row := range rows {
		year, month, _, ok := heatmapDayKey(row.Day)
		if !ok {
			continue
		}
		label := fmt.Sprintf("%04d-%02d", year, month)
		if at, seen := index[label]; seen {
			cell := cells[at].(heatmapMonthCell)
			cell.OrdersCount += row.OrdersCount
			cell.RevenueSatang += row.RevenueSatang
			cell.ProfitSatang += row.ProfitSatang
			cells[at] = cell
			continue
		}
		index[label] = len(cells)
		cells = append(cells, heatmapMonthCell{
			Year:          year,
			Month:         month,
			Label:         label,
			OrdersCount:   row.OrdersCount,
			RevenueSatang: row.RevenueSatang,
			ProfitSatang:  row.ProfitSatang,
		})
	}
	return cells
}

// heatmapYearCells folds the days into years, ordered like the month fold.
func heatmapYearCells(rows []heatmapRow) []heatmapCell {
	cells := make([]heatmapCell, 0, len(rows))
	index := make(map[int]int, len(rows))
	for _, row := range rows {
		year, _, _, ok := heatmapDayKey(row.Day)
		if !ok {
			continue
		}
		if at, seen := index[year]; seen {
			cell := cells[at].(heatmapYearCell)
			cell.OrdersCount += row.OrdersCount
			cell.RevenueSatang += row.RevenueSatang
			cell.ProfitSatang += row.ProfitSatang
			cells[at] = cell
			continue
		}
		index[year] = len(cells)
		cells = append(cells, heatmapYearCell{
			Year:          year,
			OrdersCount:   row.OrdersCount,
			RevenueSatang: row.RevenueSatang,
			ProfitSatang:  row.ProfitSatang,
		})
	}
	return cells
}

// heatmapWeekdayCells folds the days into the fixed seven weekday columns.
// days[i] is how many of weekday i the window spans; it is what makes the
// column average honest, so it comes from the calendar, not from the orders.
func heatmapWeekdayCells(rows []heatmapRow, days [7]int) []heatmapCell {
	var buckets [7]heatmapWeekdayCell
	for weekday := range buckets {
		buckets[weekday] = heatmapWeekdayCell{
			Weekday: weekday,
			Label:   heatmapWeekdayLabels[weekday],
			Days:    days[weekday],
		}
	}
	for _, row := range rows {
		_, _, weekday, ok := heatmapDayKey(row.Day)
		if !ok {
			continue
		}
		buckets[weekday].OrdersCount += row.OrdersCount
		buckets[weekday].RevenueSatang += row.RevenueSatang
		buckets[weekday].ProfitSatang += row.ProfitSatang
	}

	cells := make([]heatmapCell, len(buckets))
	for weekday := range buckets {
		cells[weekday] = buckets[weekday]
	}
	return cells
}

// heatmapSpan resolves the calendar the weekday view counts down. An open bound
// has no calendar meaning, so it is closed with the first/last sale day the
// window actually contains: the average is then "per this weekday in the span
// this report covers", which is what the screen claims. A window with no data
// and no bounds resolves to nothing.
func heatmapSpan(window dateRange, rows []heatmapRow, loc *time.Location) (time.Time, time.Time) {
	var from, to time.Time
	if window.from != nil {
		from = *window.from
	} else if len(rows) > 0 {
		from, _ = time.ParseInLocation("2006-01-02", rows[0].Day, loc)
	}
	if window.to != nil {
		to = *window.to
	} else if len(rows) > 0 {
		to, _ = time.ParseInLocation("2006-01-02", rows[len(rows)-1].Day, loc)
	}
	return from, to
}

// heatmapWeekdayDays counts, per weekday, how many such days fall inside the
// window. Both ends are inclusive, mirroring the from/to of the query.
func heatmapWeekdayDays(window dateRange, rows []heatmapRow, loc *time.Location) [7]int {
	var days [7]int
	from, to := heatmapSpan(window, rows, loc)
	if from.IsZero() || to.IsZero() || to.Before(from) {
		return days
	}
	// Bangkok keeps no DST, so stepping one calendar day at a time is exact.
	for day := from; !day.After(to); day = day.AddDate(0, 0, 1) {
		days[(int(day.Weekday())+6)%7]++
	}
	return days
}

// heatmapTotalOf is the figure every grain's cells must add up to. It is folded
// from the source rows, never from the cells, so the guard below is a real
// check that the fold lost nothing.
func heatmapTotalOf(rows []heatmapRow) heatmapTotal {
	var total heatmapTotal
	for _, row := range rows {
		total.OrdersCount += row.OrdersCount
		total.RevenueSatang += row.RevenueSatang
		total.ProfitSatang += row.ProfitSatang
	}
	return total
}

// assertTotals is the single guard for the heatmap contract: whatever the
// grain, the squares the screen draws must add up to the total it labels, and
// the weekday view must carry all seven columns. A fold that drops or
// double-counts an order fails here, as a 500, instead of shipping a heatmap
// whose squares disagree with its own total.
func (p *heatmapPayload) assertTotals() error {
	var sum heatmapTotal
	for _, cell := range p.Cells {
		amount := cell.heatmapAmount()
		sum.OrdersCount += amount.OrdersCount
		sum.RevenueSatang += amount.RevenueSatang
		sum.ProfitSatang += amount.ProfitSatang
	}
	if sum != p.Total {
		return fmt.Errorf("heatmap %s: cells sum to %d orders / %d satang / %d profit, total is %d / %d / %d",
			p.Grain, sum.OrdersCount, sum.RevenueSatang, sum.ProfitSatang, p.Total.OrdersCount, p.Total.RevenueSatang, p.Total.ProfitSatang)
	}
	if p.Grain == heatmapGrainWeekday && len(p.Cells) != 7 {
		return fmt.Errorf("heatmap weekday: expected 7 cells, got %d", len(p.Cells))
	}
	return nil
}

// heatmapBound echoes one requested bound, and "" when the request left it
// open, so the payload names the window the client asked for.
func heatmapBound(value *time.Time) string {
	if value == nil {
		return ""
	}
	return value.Format("2006-01-02")
}

// heatmapPayloadFrom folds rows into the requested grain. It is the only place
// that turns rows into the payload, so the invariant check runs on every
// response of every grain.
func heatmapPayloadFrom(grain string, window dateRange, rows []heatmapRow, loc *time.Location) (*heatmapPayload, error) {
	payload := &heatmapPayload{
		Grain: grain,
		From:  heatmapBound(window.from),
		To:    heatmapBound(window.to),
		Total: heatmapTotalOf(rows),
	}

	switch grain {
	case heatmapGrainDay:
		payload.Cells = heatmapDayCells(rows)
	case heatmapGrainWeekday:
		payload.Cells = heatmapWeekdayCells(rows, heatmapWeekdayDays(window, rows, loc))
	case heatmapGrainMonth:
		payload.Cells = heatmapMonthCells(rows)
	case heatmapGrainYear:
		payload.Cells = heatmapYearCells(rows)
	default:
		return nil, fmt.Errorf("unknown heatmap grain %q", grain)
	}

	// cells is [] (not null) even for an empty window: the client iterates it.
	if payload.Cells == nil {
		payload.Cells = []heatmapCell{}
	}
	if err := payload.assertTotals(); err != nil {
		return nil, err
	}
	return payload, nil
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

// heatmapRows is the one query behind all four grains: closed orders grouped by
// Bangkok sale day. The date is formatted in SQL so the fold never depends on
// how a driver decodes a date.
func (s *salesService) heatmapRows(ctx context.Context, window dateRange) ([]heatmapRow, error) {
	from, to := window.bounds()
	return collectRows(ctx, s.pool, `SELECT
       to_char(sale_day, 'YYYY-MM-DD'),
       count(*)::bigint,
       COALESCE(SUM(bargained_total_satang), 0)::bigint,
       COALESCE(SUM(profit_satang), 0)::bigint
FROM v_order_360
WHERE `+closedStatuses+`
  AND ($1::date IS NULL OR sale_day >= $1::date)
  AND ($2::date IS NULL OR sale_day <= $2::date)
GROUP BY 1
ORDER BY 1`, []any{from, to},
		func(row pgx.Rows) (heatmapRow, error) {
			var item heatmapRow
			err := row.Scan(&item.Day, &item.OrdersCount, &item.RevenueSatang, &item.ProfitSatang)
			return item, err
		})
}

func (s *salesService) ReportSalesHeatmap(ctx context.Context, window dateRange, grain string) (*heatmapPayload, error) {
	rows, err := s.heatmapRows(ctx, window)
	if err != nil {
		return nil, fmt.Errorf("sales heatmap %s: %w", grain, err)
	}
	payload, err := heatmapPayloadFrom(grain, window, rows, s.loc)
	if err != nil {
		return nil, fmt.Errorf("sales heatmap %s: %w", grain, err)
	}

	// Only the day view names buyers: a month cell would need a top-5 of the
	// whole month, which is not what the tooltip is for.
	if grain == heatmapGrainDay {
		from, to := window.bounds()
		buyers, err := s.heatmapBuyers(ctx, from, to)
		if err != nil {
			return nil, err
		}
		attachBuyers(payload.Cells, buyers)
	}
	return payload, nil
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

type heatmapParams struct {
	window dateRange
	grain  string
}

func parseHeatmapParams(values url.Values, loc *time.Location) (heatmapParams, *requestError) {
	params := heatmapParams{grain: heatmapGrainMonth}

	var err *requestError
	if params.window, err = parseDateRange(values, loc); err != nil {
		return params, err
	}
	if grain := strings.TrimSpace(values.Get("grain")); grain != "" {
		if !containsCode(heatmapGrainCodes, grain) {
			return params, invalidCode("grain", heatmapGrainCodes)
		}
		params.grain = grain
	}
	return params, nil
}

func (s *Server) handleReportSalesHeatmap(w http.ResponseWriter, r *http.Request) {
	params, paramErr := parseHeatmapParams(r.URL.Query(), s.sales.loc)
	if paramErr != nil {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	payload, err := s.sales.ReportSalesHeatmap(r.Context(), params.window, params.grain)
	if err != nil {
		s.salesFailure(w, "report sales heatmap", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}
