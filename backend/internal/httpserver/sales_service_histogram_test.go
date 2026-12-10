package httpserver

import (
	"net/url"
	"testing"
	"time"
)

// histogramBinIndex finds the bin a value is drawn in, using the same inclusivity
// rule as the payload: [from, to) except the last bin which includes max.
func histogramBinIndex(t *testing.T, payload *histogramPayload, value int64) int {
	t.Helper()
	for i, item := range payload.Items {
		if value < item.FromSatang {
			continue
		}
		if value < item.ToSatang {
			return i
		}
		if i == len(payload.Items)-1 && value <= item.ToSatang {
			return i
		}
	}
	t.Fatalf("value %d falls outside the bins %+v", value, payload.Items)
	return -1
}

// checkPayloadInvariants holds every property the frontend relies on: bins are
// contiguous, start at min, end at max, and the counts add up to the total.
func checkPayloadInvariants(t *testing.T, payload *histogramPayload) {
	t.Helper()

	if err := payload.assertCounts(); err != nil {
		t.Fatalf("payload violates the contract: %v", err)
	}

	var sum int64
	for i, item := range payload.Items {
		sum += item.Count
		if item.ToSatang < item.FromSatang {
			t.Fatalf("bin %d is inverted: %+v", i, item)
		}
		if i > 0 && payload.Items[i-1].ToSatang != item.FromSatang {
			t.Fatalf("bins %d and %d are not contiguous: %+v vs %+v", i-1, i, payload.Items[i-1], item)
		}
	}
	if sum != payload.Total {
		t.Fatalf("counts sum to %d, total is %d", sum, payload.Total)
	}
	if payload.Bins != len(payload.Items) {
		t.Fatalf("bins field %d disagrees with %d items", payload.Bins, len(payload.Items))
	}
	if len(payload.Items) > 0 {
		if payload.Items[0].FromSatang != payload.MinSatang {
			t.Fatalf("first bin starts at %d, min is %d", payload.Items[0].FromSatang, payload.MinSatang)
		}
		if payload.Items[len(payload.Items)-1].ToSatang != payload.MaxSatang {
			t.Fatalf("last bin ends at %d, max is %d",
				payload.Items[len(payload.Items)-1].ToSatang, payload.MaxSatang)
		}
	}
}

func TestHistogramSingleValue(t *testing.T) {
	payload := histogramPayloadFrom(histogramMetricOrderTotal, 12, []int64{5000})
	checkPayloadInvariants(t, payload)

	if payload.Total != 1 || payload.Bins != 1 {
		t.Fatalf("expected 1 order in 1 bin, got total=%d bins=%d", payload.Total, payload.Bins)
	}
	if payload.MinSatang != 5000 || payload.MaxSatang != 5000 {
		t.Fatalf("expected min=max=5000, got %d..%d", payload.MinSatang, payload.MaxSatang)
	}
	if got := payload.Items[0]; got.FromSatang != 5000 || got.ToSatang != 5000 || got.Count != 1 {
		t.Fatalf("expected one bin [5000, 5000] with 1, got %+v", got)
	}
}

func TestHistogramAllValuesEqual(t *testing.T) {
	payload := histogramPayloadFrom(histogramMetricOrderProfit, 12, []int64{700, 700, 700, 700})
	checkPayloadInvariants(t, payload)

	if payload.Bins != 1 {
		t.Fatalf("a zero-width span must collapse to one bin, got %d", payload.Bins)
	}
	if payload.Items[0].Count != 4 || payload.Total != 4 {
		t.Fatalf("expected all 4 orders in the only bin, got %+v", payload.Items[0])
	}
	if payload.Items[0].FromSatang != 700 || payload.Items[0].ToSatang != 700 {
		t.Fatalf("expected [700, 700], got %+v", payload.Items[0])
	}
}

// A value that sits exactly on an internal edge belongs to the bin that starts
// there; the maximum belongs to the last bin.
func TestHistogramValuesOnBinEdge(t *testing.T) {
	// span 554000 over 12 bins: edges land on 46166, 92333, 138500, ...
	values := []int64{0, 46166, 92333, 554000}
	payload := histogramPayloadFrom(histogramMetricOrderTotal, 12, values)
	checkPayloadInvariants(t, payload)

	if payload.Bins != 12 {
		t.Fatalf("expected 12 bins, got %d", payload.Bins)
	}
	if payload.Items[0].FromSatang != 0 || payload.Items[0].ToSatang != 46166 {
		t.Fatalf("first edge moved: %+v", payload.Items[0])
	}
	if payload.Items[1].FromSatang != 46166 || payload.Items[1].ToSatang != 92333 {
		t.Fatalf("second edge moved: %+v", payload.Items[1])
	}

	cases := []struct {
		value int64
		want  int
		why   string
	}{
		{0, 0, "the minimum opens the first bin"},
		{46166, 1, "an internal edge starts the next bin"},
		{92333, 2, "an internal edge starts the next bin"},
		{554000, 11, "the maximum belongs to the last bin"},
	}
	for _, tc := range cases {
		if got := histogramBinIndex(t, payload, tc.value); got != tc.want {
			t.Errorf("value %d landed in bin %d, want %d (%s)", tc.value, got, tc.want, tc.why)
		}
		if payload.Items[tc.want].Count != 1 {
			t.Errorf("bin %d should hold exactly the edge value %d, got %+v",
				tc.want, tc.value, payload.Items[tc.want])
		}
	}
	if payload.Total != int64(len(values)) {
		t.Fatalf("expected total %d, got %d", len(values), payload.Total)
	}
}

func TestHistogramTwoBins(t *testing.T) {
	payload := histogramPayloadFrom(histogramMetricOrderTotal, 2, []int64{0, 10, 20})
	checkPayloadInvariants(t, payload)

	if payload.Bins != 2 {
		t.Fatalf("expected 2 bins, got %d", payload.Bins)
	}
	if got := payload.Items[0]; got.FromSatang != 0 || got.ToSatang != 10 || got.Count != 1 {
		t.Fatalf("bin 0 expected [0, 10) with 1, got %+v", got)
	}
	if got := payload.Items[1]; got.FromSatang != 10 || got.ToSatang != 20 || got.Count != 2 {
		t.Fatalf("bin 1 expected [10, 20] with 2, got %+v", got)
	}
}

func TestHistogramFiftyBins(t *testing.T) {
	values := make([]int64, 0, 50)
	for i := 0; i < 50; i++ {
		values = append(values, int64(i)*1000)
	}
	payload := histogramPayloadFrom(histogramMetricOrderTotal, 50, values)
	checkPayloadInvariants(t, payload)

	if payload.Bins != 50 {
		t.Fatalf("expected 50 bins, got %d", payload.Bins)
	}
	maxSatang := payload.MaxSatang
	if maxSatang != 49000 {
		t.Fatalf("expected max 49000, got %d", maxSatang)
	}
	for _, value := range values {
		index := histogramBinIndex(t, payload, value)
		if payload.Items[index].Count < 1 {
			t.Fatalf("value %d landed in empty bin %d", value, index)
		}
	}
	for i := 1; i < len(payload.Items); i++ {
		if payload.Items[i].FromSatang <= payload.Items[i-1].FromSatang {
			t.Fatalf("edges must strictly increase, bin %d: %+v", i, payload.Items[i])
		}
	}
}

// A span smaller than the requested bin count keeps one bin per satang instead
// of emitting zero-width buckets.
func TestHistogramSpanSmallerThanBins(t *testing.T) {
	payload := histogramPayloadFrom(histogramMetricOrderTotal, 50, []int64{100, 103})
	checkPayloadInvariants(t, payload)

	if payload.Bins != 3 {
		t.Fatalf("expected 3 single-satang bins, got %d", payload.Bins)
	}
	if payload.Items[0].ToSatang != 101 || payload.Items[1].ToSatang != 102 {
		t.Fatalf("expected width-1 bins, got %+v", payload.Items)
	}
}

func TestHistogramEmptyInput(t *testing.T) {
	payload := histogramPayloadFrom(histogramMetricOrderTotal, 12, nil)
	checkPayloadInvariants(t, payload)

	if payload.Total != 0 || payload.Bins != 0 {
		t.Fatalf("expected an empty histogram, got total=%d bins=%d", payload.Total, payload.Bins)
	}
	if payload.MinSatang != 0 || payload.MaxSatang != 0 {
		t.Fatalf("expected min=max=0, got %d..%d", payload.MinSatang, payload.MaxSatang)
	}
	if payload.Items == nil || len(payload.Items) != 0 {
		t.Fatalf("expected an empty, non-nil items slice, got %+v", payload.Items)
	}
}

// 217 orders is the live fixture size; every bin count from 2 to 50 must keep
// the counts equal to the total.
func TestHistogramSumEqualsTotal(t *testing.T) {
	const orders = 217
	values := make([]int64, 0, orders)
	seed := int64(42)
	for i := 0; i < orders; i++ {
		seed = seed*1103515245 + 12345
		// Satang from -50,000 (loss) to 550,000, the same shape as profit.
		values = append(values, (seed>>16)%600001-50000)
	}

	for bins := histogramMinBins; bins <= histogramMaxBins; bins++ {
		payload := histogramPayloadFrom(histogramMetricOrderProfit, bins, values)
		checkPayloadInvariants(t, payload)

		if payload.Total != orders {
			t.Fatalf("bins=%d: expected total %d, got %d", bins, orders, payload.Total)
		}
		var sum int64
		for _, item := range payload.Items {
			sum += item.Count
		}
		if sum != payload.Total {
			t.Fatalf("bins=%d: counts sum to %d, total is %d", bins, sum, payload.Total)
		}
	}
}

// The guard itself must reject a payload whose parts do not add up, otherwise
// assertCounts would be decorative.
func TestHistogramAssertCountsRejectsBrokenPayload(t *testing.T) {
	payload := histogramPayloadFrom(histogramMetricOrderTotal, 2, []int64{0, 10, 20})
	if err := payload.assertCounts(); err != nil {
		t.Fatalf("healthy payload was rejected: %v", err)
	}

	payload.Items[0].Count++
	if err := payload.assertCounts(); err == nil {
		t.Fatal("expected a count/total mismatch to be rejected")
	}

	payload = histogramPayloadFrom(histogramMetricOrderTotal, 2, []int64{0, 10, 20})
	payload.Items[1].ToSatang = 19
	if err := payload.assertCounts(); err == nil {
		t.Fatal("expected bins that stop short of max to be rejected")
	}
}

// ---------------------------------------------------------------------------
// Parameters
// ---------------------------------------------------------------------------

func TestParseHistogramParams(t *testing.T) {
	loc := time.UTC

	params, err := parseHistogramParams(url.Values{}, loc)
	if err != nil {
		t.Fatalf("defaults should parse: %v", err)
	}
	if params.metric != histogramMetricOrderTotal || params.bins != histogramDefaultBins {
		t.Fatalf("expected order_total/12, got %s/%d", params.metric, params.bins)
	}

	params, err = parseHistogramParams(url.Values{
		"metric": {"order_profit"}, "bins": {"5"}, "from": {"2025-01-01"}, "to": {"2025-12-31"},
	}, loc)
	if err != nil {
		t.Fatalf("explicit values should parse: %v", err)
	}
	if params.metric != histogramMetricOrderProfit || params.bins != 5 {
		t.Fatalf("expected order_profit/5, got %s/%d", params.metric, params.bins)
	}
	if params.window.from == nil || params.window.to == nil {
		t.Fatal("expected the window to be parsed")
	}

	bad := []struct {
		name     string
		values   url.Values
		wantCode string
		wantOK   bool
	}{
		{name: "unknown metric", values: url.Values{"metric": {"nope"}}, wantCode: apiCodeInvalidCode},
		{name: "empty metric falls back", values: url.Values{"metric": {""}}, wantOK: true},
		{name: "bins too small", values: url.Values{"bins": {"1"}}, wantCode: apiCodeInvalidCode},
		{name: "bins too large", values: url.Values{"bins": {"51"}}, wantCode: apiCodeInvalidCode},
		{name: "bins not a number", values: url.Values{"bins": {"many"}}, wantCode: apiCodeInvalidCode},
		{name: "bins minimum", values: url.Values{"bins": {"2"}}, wantOK: true},
		{name: "bins maximum", values: url.Values{"bins": {"50"}}, wantOK: true},
		{name: "inverted window", values: url.Values{"from": {"2025-02-01"}, "to": {"2025-01-01"}}, wantCode: apiCodeInvalidRange},
	}
	for _, tc := range bad {
		t.Run(tc.name, func(t *testing.T) {
			_, paramErr := parseHistogramParams(tc.values, loc)
			if tc.wantOK {
				if paramErr != nil {
					t.Fatalf("expected the value to be accepted, got %v", paramErr)
				}
				return
			}
			if paramErr == nil || paramErr.code != tc.wantCode {
				t.Fatalf("expected code %s, got %+v", tc.wantCode, paramErr)
			}
		})
	}
}
