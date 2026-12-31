package httpserver

import (
	"context"
	"fmt"
	"net/http"

	"github.com/jackc/pgx/v5"
)

// Activity answers "when does this shop sell", which the workbook never asked:
// the sheet records a date per sale but no time, so both heatmaps read the
// stored sale_date in Bangkok time.
//
// by_day feeds the calendar heatmap, by_weekday_hour feeds the weekday x hour
// heatmap. Weekdays are 0=Monday..6=Sunday so the client never has to rebase
// Postgres' 0=Sunday.

type activityDayPoint struct {
	Day           string `json:"day"`
	OrdersCount   int64  `json:"orders_count"`
	RevenueSatang int64  `json:"revenue_satang"`
	ProfitSatang  int64  `json:"profit_satang"`
}

type weekdayHourPoint struct {
	Weekday       int   `json:"weekday"`
	Hour          int   `json:"hour"`
	OrdersCount   int64 `json:"orders_count"`
	RevenueSatang int64 `json:"revenue_satang"`
}

type activityReport struct {
	ByDay         []activityDayPoint `json:"by_day"`
	ByWeekdayHour []weekdayHourPoint `json:"by_weekday_hour"`
	// HasTimeData is false when every sale sits at midnight, which is what an
	// import without a clock time looks like. The hourly heatmap is noise in
	// that case, so the client hides it instead of drawing a fake pattern.
	HasTimeData bool `json:"has_time_data"`
}

func (s *salesService) ReportActivity(ctx context.Context, window dateRange) (*activityReport, error) {
	from, to := window.bounds()

	days, err := collectRows(ctx, s.pool, `SELECT
       (sale_day)::text,
       count(*)::bigint,
       COALESCE(SUM(bargained_total_satang), 0)::bigint,
       COALESCE(SUM(profit_satang), 0)::bigint
FROM v_order_360
WHERE `+closedStatuses+`
  AND ($1::date IS NULL OR sale_day >= $1::date)
  AND ($2::date IS NULL OR sale_day <= $2::date)
GROUP BY sale_day
ORDER BY sale_day`, []any{from, to},
		func(row pgx.Rows) (activityDayPoint, error) {
			var item activityDayPoint
			err := row.Scan(&item.Day, &item.OrdersCount, &item.RevenueSatang, &item.ProfitSatang)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("report activity by day: %w", err)
	}

	buckets, err := collectRows(ctx, s.pool, `SELECT
       ((EXTRACT(DOW FROM sale_date AT TIME ZONE 'Asia/Bangkok')::int + 6) % 7) AS weekday,
       EXTRACT(HOUR FROM sale_date AT TIME ZONE 'Asia/Bangkok')::int AS hour,
       count(*)::bigint,
       COALESCE(SUM(bargained_total_satang), 0)::bigint
FROM orders
WHERE `+closedStatuses+`
  AND ($1::date IS NULL OR (sale_date AT TIME ZONE 'Asia/Bangkok')::date >= $1::date)
  AND ($2::date IS NULL OR (sale_date AT TIME ZONE 'Asia/Bangkok')::date <= $2::date)
GROUP BY 1, 2
ORDER BY 1, 2`, []any{from, to},
		func(row pgx.Rows) (weekdayHourPoint, error) {
			var item weekdayHourPoint
			err := row.Scan(&item.Weekday, &item.Hour, &item.OrdersCount, &item.RevenueSatang)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("report activity by weekday and hour: %w", err)
	}

	hasTimeData := false
	for _, bucket := range buckets {
		if bucket.Hour != 0 {
			hasTimeData = true
			break
		}
	}

	return &activityReport{ByDay: days, ByWeekdayHour: buckets, HasTimeData: hasTimeData}, nil
}

func (s *Server) handleReportActivity(w http.ResponseWriter, r *http.Request) {
	window, ok, paramErr := s.reportWindow(r)
	if !ok {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	report, err := s.sales.ReportActivity(r.Context(), window)
	if err != nil {
		s.salesFailure(w, "report activity", err)
		return
	}
	writeData(w, http.StatusOK, report)
}
