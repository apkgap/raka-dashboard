package httpserver

import (
	"strings"
	"testing"
)

// The matrix rows and cells are built from SQL plus one Go fold. These tests
// pin the parts a database is not needed for: what each dimension resolves a
// row key from, and the rule that makes the category dimension count orders
// instead of lines. A query string is the contract here - the label lookup and
// the numbers both hang off it - so the expressions are asserted directly
// rather than through a connection.

// findMatrixCell returns the cell for one row/column pair, and fails the test
// when the fold dropped it.
func findMatrixCell(t *testing.T, cells []matrixCell, row, col string) matrixCell {
	t.Helper()
	for _, cell := range cells {
		if cell.Row == row && cell.Col == col {
			return cell
		}
	}
	t.Fatalf("no cell for row %q col %q in %+v", row, col, cells)
	return matrixCell{}
}

// TestMatrixRowKeyKeepsLegacyDimensions proves the five original dimensions
// still read exactly the column they always read, with the same unknown
// fallback. Their numbers are the ones other screens were built against, so a
// silent change of expression would be a silent change of every heatmap.
func TestMatrixRowKeyKeepsLegacyDimensions(t *testing.T) {
	cases := map[string]string{
		"price_grade":   "COALESCE(price_grade_code, 'unknown')",
		"talk_grade":    "COALESCE(talk_grade_code, 'unknown')",
		"urgency_grade": "COALESCE(urgency_grade_code, 'unknown')",
		"channel":       "COALESCE(preferred_channel_code, 'unknown')",
		"customer_type": "COALESCE(customer_type_code, 'unknown')",
	}
	for dimension, want := range cases {
		if got := matrixRowKey(dimension); got != want {
			t.Errorf("%s row key is %q, expected %q", dimension, got, want)
		}
	}
}

// TestMatrixRowKeyUnknownDimension proves an unknown dimension resolves to
// nothing, so the handler cannot accidentally run a query with an empty row
// expression.
func TestMatrixRowKeyUnknownDimension(t *testing.T) {
	if got := matrixRowKey("does_not_exist"); got != "" {
		t.Fatalf("expected no row key for an unknown dimension, got %q", got)
	}
}

// TestMatrixRowKeyPaymentMethod pins the rail rule: the payment_methods code of
// the order first, then the coarse payments.method of a coin for legacy rows
// that never got a rail, then the unknown row. A blank code falls through
// instead of becoming an empty key a chart cannot label.
func TestMatrixRowKeyPaymentMethod(t *testing.T) {
	expr := matrixRowKey("payment_method")

	for _, want := range []string{
		"NULLIF(btrim(v.payment_method_code), '')",
		"SELECT p.method FROM payments p",
		"WHERE p.order_id = v.id",
		"(p.direction = 'in') DESC",
		"LIMIT 1",
		"'unknown'",
	} {
		if !strings.Contains(expr, want) {
			t.Errorf("payment_method row key is missing %q:\n%s", want, expr)
		}
	}

	rail := strings.Index(expr, "v.payment_method_code")
	coin := strings.Index(expr, "FROM payments p")
	unknown := strings.Index(expr, "'unknown'")
	if !(rail < coin && coin < unknown) {
		t.Errorf("expected rail, then coin, then unknown; got offsets %d/%d/%d:\n%s",
			rail, coin, unknown, expr)
	}
}

// TestMatrixRowKeyProductCategory pins the category rule: the catalog product
// the line points at, else the category the workbook printed on the line, else
// the unknown row. The catalog wins because it is the normalised vocabulary
// (mouse, keyboard, ...); the snapshot is only a fallback for a line whose
// product was deleted.
func TestMatrixRowKeyProductCategory(t *testing.T) {
	expr := matrixRowKey("product_category")

	for _, want := range []string{
		"NULLIF(btrim(pr.category), '')",
		"NULLIF(btrim(oi.category_snapshot), '')",
		"'unknown'",
	} {
		if !strings.Contains(expr, want) {
			t.Errorf("product_category row key is missing %q:\n%s", want, expr)
		}
	}

	catalog := strings.Index(expr, "pr.category")
	snapshot := strings.Index(expr, "oi.category_snapshot")
	unknown := strings.Index(expr, "'unknown'")
	if !(catalog < snapshot && snapshot < unknown) {
		t.Errorf("expected catalog, then snapshot, then unknown; got offsets %d/%d/%d:\n%s",
			catalog, snapshot, unknown, expr)
	}

	// The snapshot is a free-text column, so whitespace-only values must fall
	// through to the unknown row rather than draw a blank axis label.
	if !strings.Contains(expr, "btrim(oi.category_snapshot)") {
		t.Errorf("product_category row key does not trim the snapshot:\n%s", expr)
	}
}

// TestMatrixLineCellsCountsOneOrderTwiceInACategory is the rule this dimension
// exists for: an order with two lines of the same category in the same month is
// one order in that square, while both line prices still add to its revenue.
func TestMatrixLineCellsCountsOneOrderTwiceInACategory(t *testing.T) {
	cells := matrixLineCells([]matrixLine{
		{OrderID: 7, Col: "2026-03", Row: "mouse", LinePriceSatang: 150000},
		{OrderID: 7, Col: "2026-03", Row: "mouse", LinePriceSatang: 250000},
	})

	if len(cells) != 1 {
		t.Fatalf("expected a single cell, got %d: %+v", len(cells), cells)
	}
	cell := cells[0]
	if cell.OrdersCount != 1 {
		t.Errorf("two lines of one order counted as %d orders, expected 1", cell.OrdersCount)
	}
	if cell.RevenueSatang != 400000 {
		t.Errorf("revenue is %d, expected both lines (400000)", cell.RevenueSatang)
	}
}

// TestMatrixLineCellsCountsDistinctOrders adds a second order: the same square
// now holds two orders, and the revenue is still the sum of every line.
func TestMatrixLineCellsCountsDistinctOrders(t *testing.T) {
	cells := matrixLineCells([]matrixLine{
		{OrderID: 7, Col: "2026-03", Row: "mouse", LinePriceSatang: 150000},
		{OrderID: 7, Col: "2026-03", Row: "mouse", LinePriceSatang: 250000},
		{OrderID: 8, Col: "2026-03", Row: "mouse", LinePriceSatang: 100000},
		{OrderID: 8, Col: "2026-03", Row: "keyboard", LinePriceSatang: 900000},
	})

	mouse := findMatrixCell(t, cells, "mouse", "2026-03")
	if mouse.OrdersCount != 2 {
		t.Errorf("mouse holds %d orders, expected 2", mouse.OrdersCount)
	}
	if mouse.RevenueSatang != 500000 {
		t.Errorf("mouse revenue is %d, expected 500000", mouse.RevenueSatang)
	}

	// A mixed order lands in both categories, and each square counts it once.
	keyboard := findMatrixCell(t, cells, "keyboard", "2026-03")
	if keyboard.OrdersCount != 1 || keyboard.RevenueSatang != 900000 {
		t.Errorf("keyboard cell is %+v, expected 1 order worth 900000", keyboard)
	}
	if len(cells) != 2 {
		t.Errorf("expected 2 cells, got %d: %+v", len(cells), cells)
	}
}

// TestMatrixLineCellsSeparatesMonths proves an order is only merged inside one
// month: the two squares are counted apart, because the heatmap's columns are
// months.
func TestMatrixLineCellsSeparatesMonths(t *testing.T) {
	cells := matrixLineCells([]matrixLine{
		{OrderID: 7, Col: "2026-03", Row: "mouse", LinePriceSatang: 150000},
		{OrderID: 7, Col: "2026-04", Row: "mouse", LinePriceSatang: 250000},
	})

	if len(cells) != 2 {
		t.Fatalf("expected one cell per month, got %d: %+v", len(cells), cells)
	}
	for _, cell := range cells {
		if cell.OrdersCount != 1 {
			t.Errorf("cell %s/%s counts %d orders, expected 1", cell.Row, cell.Col, cell.OrdersCount)
		}
	}
}

// TestMatrixLineCellsFoldsBlankRowIntoUnknown proves the gap is drawn: a line
// whose category resolved to null or blanks still lands in a concrete unknown
// row instead of vanishing from the heatmap.
func TestMatrixLineCellsFoldsBlankRowIntoUnknown(t *testing.T) {
	cells := matrixLineCells([]matrixLine{
		{OrderID: 1, Col: "2026-03", Row: "", LinePriceSatang: 1000},
		{OrderID: 2, Col: "2026-03", Row: "   ", LinePriceSatang: 2000},
		{OrderID: 3, Col: "2026-03", Row: unknownGroupCode, LinePriceSatang: 3000},
	})

	if len(cells) != 1 {
		t.Fatalf("expected one unknown cell, got %d: %+v", len(cells), cells)
	}
	cell := cells[0]
	if cell.Row != unknownGroupCode {
		t.Fatalf("row is %q, expected %q", cell.Row, unknownGroupCode)
	}
	if cell.OrdersCount != 3 || cell.RevenueSatang != 6000 {
		t.Errorf("unknown cell is %+v, expected 3 orders worth 6000", cell)
	}
}

// TestMatrixLineCellsEmpty proves an empty window still returns an empty slice,
// so the payload carries [] and not null.
func TestMatrixLineCellsEmpty(t *testing.T) {
	cells := matrixLineCells(nil)
	if cells == nil {
		t.Fatal("expected an empty slice, got nil")
	}
	if len(cells) != 0 {
		t.Fatalf("expected no cells, got %+v", cells)
	}
}

// TestMatrixLineCellsOrderedLikeSQL keeps the two matrix paths reading the same
// way: month across, then row down.
func TestMatrixLineCellsOrderedLikeSQL(t *testing.T) {
	cells := matrixLineCells([]matrixLine{
		{OrderID: 1, Col: "2026-04", Row: "mouse", LinePriceSatang: 1},
		{OrderID: 2, Col: "2026-03", Row: "mouse", LinePriceSatang: 1},
		{OrderID: 3, Col: "2026-03", Row: "keyboard", LinePriceSatang: 1},
	})

	want := []struct{ row, col string }{
		{"keyboard", "2026-03"},
		{"mouse", "2026-03"},
		{"mouse", "2026-04"},
	}
	if len(cells) != len(want) {
		t.Fatalf("expected %d cells, got %d: %+v", len(want), len(cells), cells)
	}
	for i, expected := range want {
		if cells[i].Row != expected.row || cells[i].Col != expected.col {
			t.Fatalf("cell %d is %s/%s, expected %s/%s",
				i, cells[i].Row, cells[i].Col, expected.row, expected.col)
		}
	}
}

// TestMatrixDimensionUnits pins what each payload says its squares count, which
// is what the client labels the axis with. Only the category dimension counts
// lines, because only it can hit one order several times.
func TestMatrixDimensionUnits(t *testing.T) {
	cases := map[string]string{
		"price_grade":      matrixUnitOrders,
		"talk_grade":       matrixUnitOrders,
		"urgency_grade":    matrixUnitOrders,
		"channel":          matrixUnitOrders,
		"customer_type":    matrixUnitOrders,
		"payment_method":   matrixUnitOrders,
		"product_category": matrixUnitOrderLines,
	}
	for dimension, want := range cases {
		spec, ok := matrixDimensions[dimension]
		if !ok {
			t.Fatalf("dimension %q is missing from matrixDimensions", dimension)
		}
		if spec.unit != want {
			t.Errorf("%s counts %q, expected %q", dimension, spec.unit, want)
		}
		if spec.refKind == "" {
			t.Errorf("%s has no label kind", dimension)
		}
	}
}

// TestMatrixDimensionOrderMatchesSpecs keeps the announced list of dimensions
// and the map from drifting: a dimension the handler accepts must appear in the
// error message, and vice versa.
func TestMatrixDimensionOrderMatchesSpecs(t *testing.T) {
	listed := make(map[string]struct{}, len(matrixDimensionOrder))
	for _, dimension := range matrixDimensionOrder {
		if _, duplicate := listed[dimension]; duplicate {
			t.Errorf("%q is listed twice in matrixDimensionOrder", dimension)
		}
		listed[dimension] = struct{}{}
		if _, ok := matrixDimensions[dimension]; !ok {
			t.Errorf("%q is announced but not in matrixDimensions", dimension)
		}
	}
	for dimension := range matrixDimensions {
		if _, ok := listed[dimension]; !ok {
			t.Errorf("%q is accepted but not announced in matrixDimensionOrder", dimension)
		}
	}
}

// TestMatrixOrderQueryKeepsOrderCounting pins the order-level query: one closed
// sale per row, counted with count(*) and grouped by row key and month, so the
// squares add up to the orders of the window. The row key is injected, which is
// how a dimension swaps its axis without a second query.
func TestMatrixOrderQueryKeepsOrderCounting(t *testing.T) {
	query := matrixOrderQuery(matrixRowKey("channel"))

	for _, want := range []string{
		"COALESCE(preferred_channel_code, 'unknown') AS row_key",
		"to_char(sale_day, 'YYYY-MM') AS col_key",
		"count(*)::bigint",
		"FROM v_order_360",
		closedStatuses,
		"GROUP BY 1, 2",
	} {
		if !strings.Contains(query, want) {
			t.Errorf("order matrix query is missing %q:\n%s", want, query)
		}
	}
}

// TestMatrixLineQueryCountsInGoOnly proves the line query deliberately returns
// raw lines: it carries the order id and the line price and aggregates nothing,
// because the fold in Go is what counts an order once. If an aggregate crept in
// here, the dedupe rule would be split across two places.
func TestMatrixLineQueryCountsInGoOnly(t *testing.T) {
	query := matrixLineQuery(matrixRowKey("product_category"))

	for _, want := range []string{
		"WITH closed_sales AS (",
		closedStatuses,
		"(sale_date AT TIME ZONE 'Asia/Bangkok')::date AS sale_day",
		"o.id,",
		"oi.line_price_satang::bigint",
		"LEFT JOIN products pr ON pr.id = oi.product_id",
		"ORDER BY 2, 3, 1",
	} {
		if !strings.Contains(query, want) {
			t.Errorf("line matrix query is missing %q:\n%s", want, query)
		}
	}
	if strings.Contains(strings.ToLower(query), "count(") {
		t.Errorf("line matrix query aggregates; the order-count rule belongs to matrixLineCells:\n%s", query)
	}
}
