package httpserver

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

// Histogram: the distribution of one money column over the closed orders of a
// window. The bin edges are computed here, not in the browser, so the sales tab,
// the overview card and the data table all draw the same buckets for the same
// request. Binning is integer arithmetic over satang, so a bin edge never moves
// because of float rounding.

const (
	histogramMetricOrderTotal  = "order_total"
	histogramMetricOrderProfit = "order_profit"
)

// histogramMetricCodes fixes the order the error message lists the metrics in.
var histogramMetricCodes = []string{histogramMetricOrderTotal, histogramMetricOrderProfit}

// histogramMetricExpr maps a metric to the v_order_360 expression it reads. The
// binning below never learns which metric it is binning.
var histogramMetricExpr = map[string]string{
	histogramMetricOrderTotal:  `(bargained_total_satang + shipping_paid_satang)::bigint`,
	histogramMetricOrderProfit: `profit_satang::bigint`,
}

const (
	histogramDefaultBins = 12
	histogramMinBins     = 2
	histogramMaxBins     = 50
)

// histogramBin is one bucket. from is inclusive, to is exclusive, except in the
// last bin which is inclusive of max_satang.
type histogramBin struct {
	FromSatang int64 `json:"from_satang"`
	ToSatang   int64 `json:"to_satang"`
	Count      int64 `json:"count"`
}

type histogramPayload struct {
	Metric    string         `json:"metric"`
	Bins      int            `json:"bins"`
	MinSatang int64          `json:"min_satang"`
	MaxSatang int64          `json:"max_satang"`
	Total     int64          `json:"total"`
	Items     []histogramBin `json:"items"`
}

// ---------------------------------------------------------------------------
// Binning
// ---------------------------------------------------------------------------

// histogramBins returns the bin edges and the per-bin counts for values.
//
// Edges are equal-width in satang: edge[i] = min + i*(max-min)/bins with
// integer division, so edge[0] is exactly min, edge[len(edges)-1] is exactly
// max, and every bin covers [edge[i], edge[i+1]). The last bin also owns max.
// Integer division leaves the last bin at most one satang narrower than the
// others; no value is ever lost to the rounding.
//
// Two degenerate spans cannot be drawn as equal-width bins, so the bin count is
// clamped rather than emitting empty buckets:
//   - all values equal (span 0) becomes one bin [min, max];
//   - a span smaller than the requested bin count keeps one bin per satang.
//
// The returned bin count can therefore be smaller than bins; the payload reports
// the count it actually returned in "bins".
func histogramBins(values []int64, bins int) ([]int64, []int64) {
	if len(values) == 0 {
		return []int64{}, []int64{}
	}
	if bins < 1 {
		bins = 1
	}

	min, max := values[0], values[0]
	for _, value := range values[1:] {
		if value < min {
			min = value
		}
		if value > max {
			max = value
		}
	}

	span := max - min
	binCount := bins
	if span == 0 {
		binCount = 1
	} else if int64(binCount) > span {
		binCount = int(span)
	}

	// Values are satang, so span*bins stays far below the int64 ceiling for any
	// real order book; the multiply is exact, which floor division needs.
	edges := make([]int64, binCount+1)
	for i := 0; i <= binCount; i++ {
		edges[i] = min + span*int64(i)/int64(binCount)
	}
	edges[binCount] = max

	counts := make([]int64, binCount)
	for _, value := range values {
		// The first bin whose exclusive upper edge is above value. sort.Search
		// bails out at binCount for value == max, which is the last bin's job.
		index := sort.Search(binCount, func(i int) bool { return value < edges[i+1] })
		if index == binCount {
			index = binCount - 1
		}
		counts[index]++
	}
	return edges, counts
}

// histogramPayloadFrom bins values and fills the response shape. It is the only
// place that turns counts into the payload, so the invariant check below runs on
// every response.
func histogramPayloadFrom(metric string, bins int, values []int64) *histogramPayload {
	edges, counts := histogramBins(values, bins)

	payload := &histogramPayload{
		Metric: metric,
		Bins:   len(counts),
		Total:  int64(len(values)),
		Items:  make([]histogramBin, 0, len(counts)),
	}
	if len(counts) > 0 {
		payload.MinSatang = edges[0]
		payload.MaxSatang = edges[len(edges)-1]
	}
	for i, count := range counts {
		payload.Items = append(payload.Items, histogramBin{
			FromSatang: edges[i],
			ToSatang:   edges[i+1],
			Count:      count,
		})
	}
	return payload
}

// assertCounts is the single guard for the histogram contract: the parts a chart
// draws must add up to the total it labels. A binning change that drops or
// double-counts an order fails here, as a 500, instead of shipping a chart whose
// bars disagree with its own total. It also proves the bins span [min, max].
func (p *histogramPayload) assertCounts() error {
	var sum int64
	for _, item := range p.Items {
		if item.ToSatang < item.FromSatang {
			return fmt.Errorf("histogram %s: bin [%d, %d) is inverted", p.Metric, item.FromSatang, item.ToSatang)
		}
		sum += item.Count
	}
	if sum != p.Total {
		return fmt.Errorf("histogram %s: bin counts sum to %d, total is %d", p.Metric, sum, p.Total)
	}
	if len(p.Items) > 0 {
		first := p.Items[0].FromSatang
		last := p.Items[len(p.Items)-1].ToSatang
		if first != p.MinSatang || last != p.MaxSatang {
			return fmt.Errorf("histogram %s: bins cover [%d, %d], expected [%d, %d]",
				p.Metric, first, last, p.MinSatang, p.MaxSatang)
		}
	}
	return nil
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

func (s *salesService) ReportHistogram(ctx context.Context, window dateRange, metric string, bins int) (*histogramPayload, error) {
	expr, ok := histogramMetricExpr[metric]
	if !ok {
		return nil, fmt.Errorf("unknown histogram metric %q", metric)
	}

	from, to := window.bounds()
	values, err := collectRows(ctx, s.pool, `SELECT `+expr+`
FROM v_order_360
WHERE `+closedStatuses+`
  AND ($1::date IS NULL OR sale_day >= $1::date)
  AND ($2::date IS NULL OR sale_day <= $2::date)`, []any{from, to},
		func(row pgx.Rows) (int64, error) {
			var value int64
			err := row.Scan(&value)
			return value, err
		})
	if err != nil {
		return nil, fmt.Errorf("histogram %s: %w", metric, err)
	}

	payload := histogramPayloadFrom(metric, bins, values)
	if err := payload.assertCounts(); err != nil {
		return nil, err
	}
	return payload, nil
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

type histogramParams struct {
	window dateRange
	metric string
	bins   int
}

func parseHistogramParams(values url.Values, loc *time.Location) (histogramParams, *requestError) {
	params := histogramParams{metric: histogramMetricOrderTotal, bins: histogramDefaultBins}

	var err *requestError
	if params.window, err = parseDateRange(values, loc); err != nil {
		return params, err
	}
	if metric := strings.TrimSpace(values.Get("metric")); metric != "" {
		if !containsCode(histogramMetricCodes, metric) {
			return params, invalidCode("metric", histogramMetricCodes)
		}
		params.metric = metric
	}
	if raw := strings.TrimSpace(values.Get("bins")); raw != "" {
		bins, convErr := strconv.Atoi(raw)
		if convErr != nil || bins < histogramMinBins || bins > histogramMaxBins {
			return params, &requestError{
				code:    apiCodeInvalidCode,
				message: "bins must be an integer from 2 to 50",
			}
		}
		params.bins = bins
	}
	return params, nil
}

func (s *Server) handleReportHistogram(w http.ResponseWriter, r *http.Request) {
	params, paramErr := parseHistogramParams(r.URL.Query(), s.sales.loc)
	if paramErr != nil {
		writeError(w, http.StatusBadRequest, paramErr.code, paramErr.message)
		return
	}

	payload, err := s.sales.ReportHistogram(r.Context(), params.window, params.metric, params.bins)
	if err != nil {
		s.salesFailure(w, "report histogram", err)
		return
	}
	writeData(w, http.StatusOK, payload)
}
