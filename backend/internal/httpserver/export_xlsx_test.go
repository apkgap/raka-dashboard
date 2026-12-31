package httpserver

import (
	"bytes"
	"encoding/json"
	"testing"

	"github.com/xuri/excelize/v2"
)

func TestBuildExcelAndJSONExports(t *testing.T) {
	wb := exportWorkbook{
		Module:        "orders",
		Title:         "รายงานออเดอร์และรายการสินค้า",
		ExportedAt:    "2026-12-31 12:30:00",
		MarginVisible: true,
		Filters:       map[string]string{"ช่วงวันที่": "ตลอดกาล"},
		Totals: map[string]any{
			"orders_count": 2,
			"revenue_baht": 3100.0,
		},
	}
	wb.Sheets = []exportSheet{
		buildSummarySheet(wb, []any{"จำนวนออเดอร์", 2}),
		{
			Name: "ออเดอร์/รวม:ทั้งหมด",
			Columns: []exportColumn{
				{Header: "เลขออเดอร์", Key: "order_no", Kind: colText, Width: 18},
				{Header: "จำนวน", Key: "qty", Kind: colInt, Width: 10},
				{Header: "ยอดขาย (บาท)", Key: "revenue_baht", Kind: colBaht, Width: 16},
				{Header: "Margin (%)", Key: "margin_percent", Kind: colPercent, Width: 12},
			},
			Rows: [][]any{
				{"ORD-20261230-0001", 1, satangToBaht(155000), bpToPercent(3368)},
				{"ORD-20261228-0001", 1, satangToBaht(155000), bpToPercent(2800)},
			},
			Totals: []any{"รวมทั้งหมด", 2, satangToBaht(310000), ""},
		},
	}

	xlsxBytes, err := buildExcelBytes(wb)
	if err != nil {
		t.Fatalf("buildExcelBytes failed: %v", err)
	}
	if len(xlsxBytes) == 0 {
		t.Fatal("expected non-empty xlsx bytes")
	}

	f, err := excelize.OpenReader(bytes.NewReader(xlsxBytes))
	if err != nil {
		t.Fatalf("excelize failed to reopen generated xlsx: %v", err)
	}
	defer func() { _ = f.Close() }()

	sheets := f.GetSheetList()
	if len(sheets) != 2 {
		t.Fatalf("expected 2 sheets, got %d (%v)", len(sheets), sheets)
	}
	val, err := f.GetCellValue(sheets[1], "C4")
	if err != nil {
		t.Fatalf("GetCellValue failed: %v", err)
	}
	if val != "3,100.00" {
		t.Fatalf("expected formatted total 3,100.00, got %q", val)
	}

	jsonBytes, err := buildJSONBytes(wb)
	if err != nil {
		t.Fatalf("buildJSONBytes failed: %v", err)
	}
	var parsed map[string]any
	if err := json.Unmarshal(jsonBytes, &parsed); err != nil {
		t.Fatalf("invalid json output: %v", err)
	}
	if parsed["module"] != "orders" {
		t.Fatalf("expected module=orders, got %v", parsed["module"])
	}
	if parsed["margin_visible"] != true {
		t.Fatalf("expected margin_visible=true, got %v", parsed["margin_visible"])
	}
}
