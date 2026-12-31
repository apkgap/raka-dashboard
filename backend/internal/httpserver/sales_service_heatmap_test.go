package httpserver

import (
	"encoding/json"
	"net/url"
	"strings"
	"testing"
	"time"
)

// heatmapTestWindow builds the inclusive window a request would have parsed to.
func heatmapTestWindow(t *testing.T, from, to string) dateRange {
	t.Helper()
	loc := bangkokLocation()
	var window dateRange
	for _, bound := range []struct {
		raw  string
		dst  **time.Time
		name string
	}{{from, &window.from, "from"}, {to, &window.to, "to"}} {
		if bound.raw == "" {
			continue
		}
		parsed, err := time.ParseInLocation("2006-01-02", bound.raw, loc)
		if err != nil {
			t.Fatalf("parse %s %q: %v", bound.name, bound.raw, err)
		}
		*bound.dst = &parsed
	}
	return window
}

func TestParseHeatmapParams(t *testing.T) {
	loc := bangkokLocation()

	cases := []struct {
		name      string
		rawQuery  string
		wantGrain string
		wantFrom  string
		wantTo    string
		wantCode  string
	}{
		{name: "defaults", rawQuery: "", wantGrain: heatmapGrainMonth},
		{name: "day", rawQuery: "grain=day", wantGrain: heatmapGrainDay},
		{name: "weekday", rawQuery: "grain=weekday", wantGrain: heatmapGrainWeekday},
		{name: "month", rawQuery: "grain=month", wantGrain: heatmapGrainMonth},
		{name: "year", rawQuery: "grain=year", wantGrain: heatmapGrainYear},
		{name: "blank grain keeps the default", rawQuery: "grain=%20", wantGrain: heatmapGrainMonth},
		{
			name:      "window is carried through",
			rawQuery:  "grain=day&from=2026-03-01&to=2026-03-31",
			wantGrain: heatmapGrainDay,
			wantFrom:  "2026-03-01",
			wantTo:    "2026-03-31",
		},
		{name: "unknown grain", rawQuery: "grain=quarter", wantCode: apiCodeInvalidCode},
		{name: "grain is case sensitive", rawQuery: "grain=DAY", wantCode: apiCodeInvalidCode},
		{name: "grain is not a number", rawQuery: "grain=7", wantCode: apiCodeInvalidCode},
		{name: "bad from", rawQuery: "from=2026-13-01", wantCode: apiCodeInvalidRange},
		{name: "bad to", rawQuery: "to=yesterday", wantCode: apiCodeInvalidRange},
		{name: "inverted window", rawQuery: "from=2026-03-31&to=2026-03-01", wantCode: apiCodeInvalidRange},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			values, err := url.ParseQuery(tc.rawQuery)
			if err != nil {
				t.Fatalf("parse query: %v", err)
			}
			params, paramErr := parseHeatmapParams(values, loc)

			if tc.wantCode != "" {
				if paramErr == nil {
					t.Fatalf("expected %s, got grain=%q", tc.wantCode, params.grain)
				}
				if paramErr.code != tc.wantCode {
					t.Fatalf("expected code %s, got %s", tc.wantCode, paramErr.code)
				}
				if tc.wantCode == apiCodeInvalidCode {
					// The message is the client's list of legal values.
					for _, grain := range heatmapGrainCodes {
						if !strings.Contains(paramErr.message, grain) {
							t.Fatalf("message %q does not list %q", paramErr.message, grain)
						}
					}
				}
				return
			}

			if paramErr != nil {
				t.Fatalf("unexpected error: %v", paramErr)
			}
			if params.grain != tc.wantGrain {
				t.Fatalf("expected grain %q, got %q", tc.wantGrain, params.grain)
			}
			if got := heatmapBound(params.window.from); got != tc.wantFrom {
				t.Fatalf("expected from %q, got %q", tc.wantFrom, got)
			}
			if got := heatmapBound(params.window.to); got != tc.wantTo {
				t.Fatalf("expected to %q, got %q", tc.wantTo, got)
			}
		})
	}
}

// The Thai weekday labels are the client's axis titles; they must be exactly
// the seven the sales screen prints, in Monday-first order.
func TestHeatmapWeekdayLabels(t *testing.T) {
	want := []string{"จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."}
	if len(heatmapWeekdayLabels) != len(want) {
		t.Fatalf("expected %d labels, got %d", len(want), len(heatmapWeekdayLabels))
	}
	for i, label := range want {
		if heatmapWeekdayLabels[i] != label {
			t.Fatalf("label %d expected %q, got %q", i, label, heatmapWeekdayLabels[i])
		}
	}
}

// An empty window still returns all seven columns, zero-filled, so the client
// draws the same axis whether or not there were sales.
func TestHeatmapWeekdayZeroFill(t *testing.T) {
	payload, err := heatmapPayloadFrom(heatmapGrainWeekday, dateRange{}, nil, bangkokLocation())
	if err != nil {
		t.Fatalf("build payload: %v", err)
	}
	if payload.Cells == nil {
		t.Fatal("cells must be [], not null")
	}
	if len(payload.Cells) != 7 {
		t.Fatalf("expected 7 weekday cells, got %d", len(payload.Cells))
	}

	for weekday, cell := range payload.Cells {
		got, ok := cell.(heatmapWeekdayCell)
		if !ok {
			t.Fatalf("cell %d is %T, want heatmapWeekdayCell", weekday, cell)
		}
		if got.Weekday != weekday {
			t.Fatalf("cell %d reports weekday %d", weekday, got.Weekday)
		}
		if got.Label != heatmapWeekdayLabels[weekday] {
			t.Fatalf("cell %d label %q, want %q", weekday, got.Label, heatmapWeekdayLabels[weekday])
		}
		if got.OrdersCount != 0 || got.RevenueSatang != 0 || got.Days != 0 {
			t.Fatalf("cell %d should be zero-filled, got %+v", weekday, got)
		}
	}
	if payload.Total.OrdersCount != 0 || payload.Total.RevenueSatang != 0 {
		t.Fatalf("expected a zero total, got %+v", payload.Total)
	}
}

// days is the calendar count the weekday average divides by, so it follows the
// window, not the orders.
func TestHeatmapWeekdayDays(t *testing.T) {
	loc := bangkokLocation()
	febRows := []heatmapRow{
		{Day: "2026-02-01", OrdersCount: 1, RevenueSatang: 1000},
		{Day: "2026-02-28", OrdersCount: 1, RevenueSatang: 1000},
	}

	cases := []struct {
		name   string
		window dateRange
		rows   []heatmapRow
		want   [7]int
		why    string
	}{
		{
			name:   "full year",
			window: heatmapTestWindow(t, "2026-01-01", "2026-12-31"),
			want:   [7]int{52, 52, 52, 53, 52, 52, 52},
			why:    "2026 starts on a Thursday and that weekday gets the 53rd day",
		},
		{
			name:   "one week",
			window: heatmapTestWindow(t, "2026-03-01", "2026-03-07"),
			want:   [7]int{1, 1, 1, 1, 1, 1, 1},
			why:    "2026-03-01 is a Sunday, so every weekday appears exactly once",
		},
		{
			name:   "four whole weeks",
			window: heatmapTestWindow(t, "2026-02-01", "2026-02-28"),
			want:   [7]int{4, 4, 4, 4, 4, 4, 4},
			why:    "February 2026 is exactly four weeks",
		},
		{
			name:   "open bounds close on the reported span",
			window: dateRange{},
			rows:   febRows,
			want:   [7]int{4, 4, 4, 4, 4, 4, 4},
			why:    "all-time counts the days the data covers",
		},
		{
			name:   "open end closes on the last sale day",
			window: heatmapTestWindow(t, "2026-03-05", ""),
			rows: []heatmapRow{
				{Day: "2026-03-05"},
				{Day: "2026-03-06"},
				{Day: "2026-03-07"},
			},
			want: [7]int{0, 0, 0, 1, 1, 1, 0},
			why:  "Thu, Fri, Sat",
		},
		{
			name:   "nothing to count",
			window: dateRange{},
			want:   [7]int{},
			why:    "no bounds and no sales leave the average undefined",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := heatmapWeekdayDays(tc.window, tc.rows, loc)
			if got != tc.want {
				t.Fatalf("expected %v (%s), got %v", tc.want, tc.why, got)
			}
		})
	}
}

// heatmapTestRows spans two years and three months so every fold has something
// to merge and something to keep apart.
func heatmapTestRows() []heatmapRow {
	return []heatmapRow{
		{Day: "2026-02-28", OrdersCount: 2, RevenueSatang: 100000},
		{Day: "2026-03-01", OrdersCount: 3, RevenueSatang: 250000},
		{Day: "2026-03-31", OrdersCount: 1, RevenueSatang: 5000},
		{Day: "2026-12-06", OrdersCount: 4, RevenueSatang: 90000},
		{Day: "2027-01-15", OrdersCount: 5, RevenueSatang: 70000},
	}
}

func TestHeatmapGrainsShareTheTotal(t *testing.T) {
	loc := bangkokLocation()
	window := heatmapTestWindow(t, "2026-02-01", "2027-01-31")
	rows := heatmapTestRows()

	wantTotal := heatmapTotal{OrdersCount: 15, RevenueSatang: 515000}
	if got := heatmapTotalOf(rows); got != wantTotal {
		t.Fatalf("source rows add up to %+v, want %+v (fixture is wrong)", got, wantTotal)
	}

	wantCells := map[string]int{
		heatmapGrainDay:     len(rows),
		heatmapGrainWeekday: 7,
		heatmapGrainMonth:   4,
		heatmapGrainYear:    2,
	}

	for _, grain := range heatmapGrainCodes {
		t.Run(grain, func(t *testing.T) {
			payload, err := heatmapPayloadFrom(grain, window, rows, loc)
			if err != nil {
				t.Fatalf("build payload: %v", err)
			}
			// assertTotals already ran inside the builder; run it again so a
			// future refactor cannot quietly drop the guard.
			if err := payload.assertTotals(); err != nil {
				t.Fatalf("payload violates the contract: %v", err)
			}
			if payload.Total != wantTotal {
				t.Fatalf("expected total %+v, got %+v", wantTotal, payload.Total)
			}
			if payload.Grain != grain {
				t.Fatalf("expected grain %q, got %q", grain, payload.Grain)
			}
			if got := len(payload.Cells); got != wantCells[grain] {
				t.Fatalf("expected %d cells, got %d", wantCells[grain], got)
			}
			if payload.From != "2026-02-01" || payload.To != "2027-01-31" {
				t.Fatalf("expected the requested window, got %s..%s", payload.From, payload.To)
			}

			sum := heatmapTotal{}
			for _, cell := range payload.Cells {
				amount := cell.heatmapAmount()
				sum.OrdersCount += amount.OrdersCount
				sum.RevenueSatang += amount.RevenueSatang
			}
			if sum != payload.Total {
				t.Fatalf("cells sum to %+v, total is %+v", sum, payload.Total)
			}
		})
	}
}

func TestHeatmapDayFold(t *testing.T) {
	rows := heatmapTestRows()
	payload, err := heatmapPayloadFrom(heatmapGrainDay, dateRange{}, rows, bangkokLocation())
	if err != nil {
		t.Fatalf("build payload: %v", err)
	}

	want := map[string]int{
		"2026-02-28": 5, // Saturday
		"2026-03-01": 6, // Sunday
		"2026-03-31": 1, // Tuesday
		"2026-12-06": 6, // Sunday
		"2027-01-15": 4, // Friday
	}
	for _, cell := range payload.Cells {
		got, ok := cell.(heatmapDayCell)
		if !ok {
			t.Fatalf("cell is %T, want heatmapDayCell", cell)
		}
		weekday, seen := want[got.Day]
		if !seen {
			t.Fatalf("unexpected day cell %q", got.Day)
		}
		if got.Weekday != weekday {
			t.Fatalf("%s expected weekday %d, got %d", got.Day, weekday, got.Weekday)
		}
	}
}

func TestHeatmapMonthFold(t *testing.T) {
	payload, err := heatmapPayloadFrom(heatmapGrainMonth, dateRange{}, heatmapTestRows(), bangkokLocation())
	if err != nil {
		t.Fatalf("build payload: %v", err)
	}
	if len(payload.Cells) != 4 {
		t.Fatalf("expected 4 month cells, got %d", len(payload.Cells))
	}

	// Rows arrive ordered by day, so months come out chronological.
	wantLabels := []string{"2026-02", "2026-03", "2026-12", "2027-01"}
	for i, label := range wantLabels {
		cell, ok := payload.Cells[i].(heatmapMonthCell)
		if !ok {
			t.Fatalf("cell %d is %T, want heatmapMonthCell", i, payload.Cells[i])
		}
		if cell.Label != label {
			t.Fatalf("cell %d expected label %q, got %q", i, label, cell.Label)
		}
		if cell.Year != 2026+(i/3) {
			t.Fatalf("cell %d carries year %d", i, cell.Year)
		}
	}

	march, ok := payload.Cells[1].(heatmapMonthCell)
	if !ok {
		t.Fatalf("cell 1 is %T, want heatmapMonthCell", payload.Cells[1])
	}
	if march.Month != 3 || march.OrdersCount != 4 || march.RevenueSatang != 255000 {
		t.Fatalf("March should fold 3 orders + 1 order, got %+v", march)
	}
}

func TestHeatmapYearFold(t *testing.T) {
	payload, err := heatmapPayloadFrom(heatmapGrainYear, dateRange{}, heatmapTestRows(), bangkokLocation())
	if err != nil {
		t.Fatalf("build payload: %v", err)
	}
	if len(payload.Cells) != 2 {
		t.Fatalf("expected 2 year cells, got %d", len(payload.Cells))
	}

	first, ok := payload.Cells[0].(heatmapYearCell)
	if !ok {
		t.Fatalf("cell 0 is %T, want heatmapYearCell", payload.Cells[0])
	}
	if first.Year != 2026 || first.OrdersCount != 10 || first.RevenueSatang != 445000 {
		t.Fatalf("2026 should hold 2+3+1+4 orders, got %+v", first)
	}
	second, ok := payload.Cells[1].(heatmapYearCell)
	if !ok {
		t.Fatalf("cell 1 is %T, want heatmapYearCell", payload.Cells[1])
	}
	if second.Year != 2027 || second.OrdersCount != 5 || second.RevenueSatang != 70000 {
		t.Fatalf("2027 should hold 5 orders, got %+v", second)
	}
}

// The totals guard is the one place that proves a grain's cells add up to the
// figure the screen labels them with.
func TestHeatmapTotalsGuard(t *testing.T) {
	loc := bangkokLocation()
	rows := heatmapTestRows()

	valid, err := heatmapPayloadFrom(heatmapGrainMonth, dateRange{}, rows, loc)
	if err != nil {
		t.Fatalf("build payload: %v", err)
	}
	if err := valid.assertTotals(); err != nil {
		t.Fatalf("a valid payload must pass: %v", err)
	}

	overstated := *valid
	overstated.Total.RevenueSatang++
	if err := overstated.assertTotals(); err == nil {
		t.Fatal("a total above the cells must fail the guard")
	}

	short := *valid
	short.Total.OrdersCount--
	if err := short.assertTotals(); err == nil {
		t.Fatal("a total below the cells must fail the guard")
	}

	dropped := *valid
	dropped.Cells = dropped.Cells[:len(dropped.Cells)-1]
	if err := dropped.assertTotals(); err == nil {
		t.Fatal("a dropped cell must fail the guard")
	}

	weekday, err := heatmapPayloadFrom(heatmapGrainWeekday, dateRange{}, rows, loc)
	if err != nil {
		t.Fatalf("build weekday payload: %v", err)
	}
	mutilated := *weekday
	mutilated.Cells = mutilated.Cells[:6]
	if err := mutilated.assertTotals(); err == nil {
		t.Fatal("a weekday payload without seven columns must fail the guard")
	}
}

// The builder is the only path to a payload, so an empty window must still come
// back with [] and a zeroed total for every grain.
func TestHeatmapEmptyWindow(t *testing.T) {
	loc := bangkokLocation()
	for _, grain := range heatmapGrainCodes {
		t.Run(grain, func(t *testing.T) {
			payload, err := heatmapPayloadFrom(grain, dateRange{}, nil, loc)
			if err != nil {
				t.Fatalf("build payload: %v", err)
			}
			if payload.Cells == nil {
				t.Fatal("cells must be [], not null")
			}
			wantCells := 0
			if grain == heatmapGrainWeekday {
				wantCells = 7
			}
			if got := len(payload.Cells); got != wantCells {
				t.Fatalf("expected %d cells, got %d", wantCells, got)
			}
			if payload.Total.OrdersCount != 0 || payload.Total.RevenueSatang != 0 {
				t.Fatalf("expected a zero total, got %+v", payload.Total)
			}
			if payload.From != "" || payload.To != "" {
				t.Fatalf("an open window must echo empty bounds, got %q..%q", payload.From, payload.To)
			}
			encoded, err := json.Marshal(payload)
			if err != nil {
				t.Fatalf("marshal: %v", err)
			}
			if !strings.Contains(string(encoded), `"cells":[`) {
				t.Fatalf("expected an array, got %s", encoded)
			}
			if strings.Contains(string(encoded), `"cells":null`) {
				t.Fatalf("cells must not be null: %s", encoded)
			}
		})
	}
}

// Each grain renders only its own key fields: the client types its four cell
// shapes separately, so a stray field is a contract change.
func TestHeatmapCellShapes(t *testing.T) {
	loc := bangkokLocation()
	rows := []heatmapRow{{Day: "2026-03-01", OrdersCount: 3, RevenueSatang: 250000}}
	window := heatmapTestWindow(t, "2026-03-01", "2026-03-31")

	want := map[string][]string{
		heatmapGrainDay:     {"day", "weekday", "orders_count", "revenue_satang", "profit_satang"},
		heatmapGrainWeekday: {"weekday", "label", "orders_count", "revenue_satang", "profit_satang", "days"},
		heatmapGrainMonth:   {"year", "month", "label", "orders_count", "revenue_satang", "profit_satang"},
		heatmapGrainYear:    {"year", "orders_count", "revenue_satang", "profit_satang"},
	}

	for _, grain := range heatmapGrainCodes {
		t.Run(grain, func(t *testing.T) {
			payload, err := heatmapPayloadFrom(grain, window, rows, loc)
			if err != nil {
				t.Fatalf("build payload: %v", err)
			}
			encoded, err := json.Marshal(payload)
			if err != nil {
				t.Fatalf("marshal: %v", err)
			}
			var decoded struct {
				Grain string           `json:"grain"`
				From  string           `json:"from"`
				To    string           `json:"to"`
				Total heatmapTotal     `json:"total"`
				Cells []map[string]any `json:"cells"`
				Extra map[string]any   `json:"-"`
			}
			if err := json.Unmarshal(encoded, &decoded); err != nil {
				t.Fatalf("unmarshal: %v", err)
			}
			if decoded.Grain != grain || decoded.From != "2026-03-01" || decoded.To != "2026-03-31" {
				t.Fatalf("envelope is wrong: %s", encoded)
			}
			if len(decoded.Cells) == 0 {
				t.Fatalf("expected at least one cell: %s", encoded)
			}
			cell := decoded.Cells[0]
			if len(cell) != len(want[grain]) {
				t.Fatalf("grain %s cell has keys %v, want %v", grain, heatmapKeys(cell), want[grain])
			}
			for _, key := range want[grain] {
				if _, ok := cell[key]; !ok {
					t.Fatalf("grain %s cell is missing %q: %v", grain, key, heatmapKeys(cell))
				}
			}
		})
	}
}

// The one-day weekday payload pins the label and the days count the client
// divides by.
func TestHeatmapWeekdayCellJSON(t *testing.T) {
	loc := bangkokLocation()
	rows := []heatmapRow{{Day: "2026-03-01", OrdersCount: 3, RevenueSatang: 250000}}
	window := heatmapTestWindow(t, "2026-03-01", "2026-03-01")

	payload, err := heatmapPayloadFrom(heatmapGrainWeekday, window, rows, loc)
	if err != nil {
		t.Fatalf("build payload: %v", err)
	}
	encoded, err := json.Marshal(payload.Cells[6])
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	const want = `{"weekday":6,"label":"อา.","orders_count":3,"revenue_satang":250000,"profit_satang":0,"days":1}`
	if string(encoded) != want {
		t.Fatalf("expected %s, got %s", want, encoded)
	}
}

func heatmapKeys(cell map[string]any) []string {
	keys := make([]string, 0, len(cell))
	for key := range cell {
		keys = append(keys, key)
	}
	return keys
}
