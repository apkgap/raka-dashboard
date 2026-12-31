package httpserver

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/xuri/excelize/v2"
)

type exportColKind string

const (
	colText    exportColKind = "text"
	colInt     exportColKind = "int"
	colBaht    exportColKind = "baht"
	colPercent exportColKind = "percent"
)

type exportColumn struct {
	Header string
	Key    string
	Kind   exportColKind
	Width  float64
}

type exportSheet struct {
	Name    string
	Columns []exportColumn
	Rows    [][]any
	Totals  []any // optional bold summary row appended at the bottom
}

type exportWorkbook struct {
	Module        string            `json:"module"`
	Title         string            `json:"title"`
	ExportedAt    string            `json:"exported_at"`
	MarginVisible bool              `json:"margin_visible"`
	Filters       map[string]string `json:"filters"`
	Totals        map[string]any    `json:"totals,omitempty"`
	Sheets        []exportSheet     `json:"-"`
}

// satangToBaht converts integer satang into a 2-decimal baht float for Excel & JSON.
func satangToBaht(s int64) float64 {
	return float64(s) / 100.0
}

// bpToPercent converts basis points (e.g. 2550 = 25.50%) to a decimal fraction for Excel % format or percentage.
func bpToPercent(bp int64) float64 {
	return float64(bp) / 100.0
}

func derefStr(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

func thaiShortDay(iso string) string {
	s := strings.TrimSpace(iso)
	if len(s) < 10 {
		return s
	}
	t, err := time.Parse("2006-01-02", s[:10])
	if err != nil {
		return s
	}
	months := []string{"", "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."}
	return fmt.Sprintf("%d %s %d", t.Day(), months[t.Month()], t.Year()+543)
}

func orderStatusTH(code string) string {
	switch code {
	case "pending":
		return "รอดำเนินการ"
	case "paid":
		return "ชำระแล้ว"
	case "shipped":
		return "จัดส่งแล้ว"
	case "refunded":
		return "คืนเงิน"
	case "cancelled":
		return "ยกเลิก"
	default:
		return code
	}
}

func paymentStatusTH(code string) string {
	switch code {
	case "unpaid":
		return "ยังไม่ชำระ"
	case "partial":
		return "ชำระบางส่วน"
	case "paid":
		return "ชำระครบแล้ว"
	case "refunded":
		return "คืนเงินแล้ว"
	default:
		return code
	}
}

func paymentMethodTH(code string) string {
	switch code {
	case "cash":
		return "เงินสด"
	case "transfer":
		return "โอนเงิน"
	case "deposit":
		return "มัดจำ"
	case "installment":
		return "ผ่อนชำระ"
	case "legacy":
		return "ยกมาจากสมุดงาน"
	case "other":
		return "อื่นๆ"
	default:
		return code
	}
}

func sanitizeSheetName(name string) string {
	replacer := strings.NewReplacer(":", "-", "\\", "-", "/", "-", "?", "", "*", "", "[", "(", "]", ")")
	clean := replacer.Replace(strings.TrimSpace(name))
	if clean == "" {
		return "Sheet"
	}
	if utf8.RuneCountInString(clean) > 31 {
		runes := []rune(clean)
		clean = string(runes[:31])
	}
	return clean
}

// buildExcelBytes creates a styled Forest Heritage Excel workbook.
func buildExcelBytes(wb exportWorkbook) ([]byte, error) {
	f := excelize.NewFile()
	defer func() { _ = f.Close() }()

	headerStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true, Color: "F0E3C2", Size: 11},
		Fill: excelize.Fill{Type: "pattern", Color: []string{"1F3123"}, Pattern: 1},
		Alignment: &excelize.Alignment{
			Vertical: "center",
			WrapText: false,
		},
		Border: []excelize.Border{
			{Type: "bottom", Color: "162419", Style: 2},
		},
	})

	textStyle, _ := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Color: "1F2921", Size: 10},
		Alignment: &excelize.Alignment{Vertical: "center"},
		Border: []excelize.Border{
			{Type: "bottom", Color: "E6E1D6", Style: 1},
		},
	})

	intStyle, _ := f.NewStyle(&excelize.Style{
		Font:         &excelize.Font{Color: "1F2921", Size: 10},
		CustomNumFmt: strPtr("#,##0"),
		Alignment:    &excelize.Alignment{Horizontal: "right", Vertical: "center"},
		Border: []excelize.Border{
			{Type: "bottom", Color: "E6E1D6", Style: 1},
		},
	})

	bahtStyle, _ := f.NewStyle(&excelize.Style{
		Font:         &excelize.Font{Color: "1F2921", Size: 10},
		CustomNumFmt: strPtr(`#,##0.00`),
		Alignment:    &excelize.Alignment{Horizontal: "right", Vertical: "center"},
		Border: []excelize.Border{
			{Type: "bottom", Color: "E6E1D6", Style: 1},
		},
	})

	pctStyle, _ := f.NewStyle(&excelize.Style{
		Font:         &excelize.Font{Color: "1F2921", Size: 10},
		CustomNumFmt: strPtr(`0.0"%"`),
		Alignment:    &excelize.Alignment{Horizontal: "right", Vertical: "center"},
		Border: []excelize.Border{
			{Type: "bottom", Color: "E6E1D6", Style: 1},
		},
	})

	totalTextStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true, Color: "1F3123", Size: 10},
		Fill: excelize.Fill{Type: "pattern", Color: []string{"E8EEE9"}, Pattern: 1},
		Border: []excelize.Border{
			{Type: "top", Color: "1F3123", Style: 1},
			{Type: "bottom", Color: "1F3123", Style: 2},
		},
	})
	totalIntStyle, _ := f.NewStyle(&excelize.Style{
		Font:         &excelize.Font{Bold: true, Color: "1F3123", Size: 10},
		Fill:         excelize.Fill{Type: "pattern", Color: []string{"E8EEE9"}, Pattern: 1},
		CustomNumFmt: strPtr("#,##0"),
		Alignment:    &excelize.Alignment{Horizontal: "right", Vertical: "center"},
		Border: []excelize.Border{
			{Type: "top", Color: "1F3123", Style: 1},
			{Type: "bottom", Color: "1F3123", Style: 2},
		},
	})
	totalBahtStyle, _ := f.NewStyle(&excelize.Style{
		Font:         &excelize.Font{Bold: true, Color: "1F3123", Size: 10},
		Fill:         excelize.Fill{Type: "pattern", Color: []string{"E8EEE9"}, Pattern: 1},
		CustomNumFmt: strPtr(`#,##0.00`),
		Alignment:    &excelize.Alignment{Horizontal: "right", Vertical: "center"},
		Border: []excelize.Border{
			{Type: "top", Color: "1F3123", Style: 1},
			{Type: "bottom", Color: "1F3123", Style: 2},
		},
	})

	for idx, sheet := range wb.Sheets {
		sheetName := sanitizeSheetName(sheet.Name)
		if idx == 0 {
			defaultName := f.GetSheetName(0)
			if err := f.SetSheetName(defaultName, sheetName); err != nil {
				return nil, err
			}
		} else {
			if _, err := f.NewSheet(sheetName); err != nil {
				return nil, err
			}
		}

		// Track max widths per column for clean auto-sizing.
		widths := make([]float64, len(sheet.Columns))
		for c, col := range sheet.Columns {
			cell, _ := excelize.CoordinatesToCellName(c+1, 1)
			_ = f.SetCellValue(sheetName, cell, col.Header)
			_ = f.SetCellStyle(sheetName, cell, cell, headerStyle)
			w := float64(utf8.RuneCountInString(col.Header)) * 1.4
			if col.Width > w {
				w = col.Width
			}
			if w < 12 {
				w = 12
			}
			widths[c] = w
		}
		_ = f.SetRowHeight(sheetName, 1, 26)

		for r, row := range sheet.Rows {
			excelRow := r + 2
			for c := 0; c < len(sheet.Columns); c++ {
				var val any = ""
				if c < len(row) {
					val = row[c]
				}
				cell, _ := excelize.CoordinatesToCellName(c+1, excelRow)
				_ = f.SetCellValue(sheetName, cell, val)

				switch sheet.Columns[c].Kind {
				case colInt:
					_ = f.SetCellStyle(sheetName, cell, cell, intStyle)
				case colBaht:
					_ = f.SetCellStyle(sheetName, cell, cell, bahtStyle)
				case colPercent:
					_ = f.SetCellStyle(sheetName, cell, cell, pctStyle)
				default:
					_ = f.SetCellStyle(sheetName, cell, cell, textStyle)
				}

				textLen := utf8.RuneCountInString(fmt.Sprint(val))
				needed := math.Min(float64(textLen)*1.25+3, 48)
				if needed > widths[c] {
					widths[c] = needed
				}
			}
		}

		if len(sheet.Totals) > 0 {
			totalRow := len(sheet.Rows) + 2
			for c := 0; c < len(sheet.Columns); c++ {
				var val any = ""
				if c < len(sheet.Totals) {
					val = sheet.Totals[c]
				}
				cell, _ := excelize.CoordinatesToCellName(c+1, totalRow)
				_ = f.SetCellValue(sheetName, cell, val)
				switch sheet.Columns[c].Kind {
				case colInt:
					_ = f.SetCellStyle(sheetName, cell, cell, totalIntStyle)
				case colBaht:
					_ = f.SetCellStyle(sheetName, cell, cell, totalBahtStyle)
				default:
					_ = f.SetCellStyle(sheetName, cell, cell, totalTextStyle)
				}
			}
			_ = f.SetRowHeight(sheetName, totalRow, 22)
		}

		for c, w := range widths {
			colName, _ := excelize.ColumnNumberToName(c + 1)
			_ = f.SetColWidth(sheetName, colName, colName, math.Min(w, 50))
		}

		if len(sheet.Columns) > 0 {
			lastCol, _ := excelize.ColumnNumberToName(len(sheet.Columns))
			lastRow := len(sheet.Rows) + 1
			if lastRow >= 2 {
				_ = f.AutoFilter(sheetName, fmt.Sprintf("A1:%s%d", lastCol, lastRow), nil)
			}
			_ = f.SetPanes(sheetName, &excelize.Panes{
				Freeze:      true,
				YSplit:      1,
				TopLeftCell: "A2",
				ActivePane:  "bottomLeft",
			})
		}
	}

	var buf bytes.Buffer
	if err := f.Write(&buf); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// buildJSONBytes converts the workbook into a structured JSON object keyed by sheet name.
func buildJSONBytes(wb exportWorkbook) ([]byte, error) {
	sheetsMap := make(map[string][]map[string]any, len(wb.Sheets))
	for _, sheet := range wb.Sheets {
		records := make([]map[string]any, 0, len(sheet.Rows))
		for _, row := range sheet.Rows {
			rec := make(map[string]any, len(sheet.Columns))
			for c, col := range sheet.Columns {
				key := col.Key
				if key == "" {
					key = col.Header
				}
				var val any = ""
				if c < len(row) {
					val = row[c]
				}
				rec[key] = val
			}
			records = append(records, rec)
		}
		sheetsMap[sheet.Name] = records
	}

	payload := map[string]any{
		"module":         wb.Module,
		"title":          wb.Title,
		"exported_at":    wb.ExportedAt,
		"margin_visible": wb.MarginVisible,
		"filters":        wb.Filters,
		"totals":         wb.Totals,
		"sheets":         sheetsMap,
	}

	return json.MarshalIndent(payload, "", "  ")
}

func writeExportResponse(w http.ResponseWriter, format string, wb exportWorkbook) {
	stamp := time.Now().In(bangkokLocation()).Format("20060102-150405")
	if format == "json" {
		data, err := buildJSONBytes(wb)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "export_error", "failed to encode JSON export")
			return
		}
		filename := fmt.Sprintf("raka-%s-%s.json", wb.Module, stamp)
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
		w.Header().Set("Content-Length", strconv.Itoa(len(data)))
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(data)
		return
	}

	data, err := buildExcelBytes(wb)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "export_error", "failed to generate Excel export")
		return
	}
	filename := fmt.Sprintf("raka-%s-%s.xlsx", wb.Module, stamp)
	w.Header().Set("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	w.Header().Set("Content-Length", strconv.Itoa(len(data)))
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

func strPtr(s string) *string { return &s }

func buildSummarySheet(wb exportWorkbook, extraRows ...[]any) exportSheet {
	rows := [][]any{
		{"หัวข้อรายงาน", wb.Title},
		{"โมดูล", wb.Module},
		{"ส่งออกเมื่อ", wb.ExportedAt},
		{"สิทธิ์ดูต้นทุน/กำไร", map[bool]string{true: "แสดงครบ (Owner)", false: "ซ่อนตามสิทธิ์"}[wb.MarginVisible]},
	}
	for k, v := range wb.Filters {
		if v == "" {
			v = "ทั้งหมด"
		}
		rows = append(rows, []any{"ตัวกรอง: " + k, v})
	}
	if len(extraRows) > 0 {
		rows = append(rows, []any{"", ""})
		rows = append(rows, extraRows...)
	}
	return exportSheet{
		Name: "สรุป",
		Columns: []exportColumn{
			{Header: "รายการ", Key: "label", Kind: colText, Width: 28},
			{Header: "ค่า", Key: "value", Kind: colText, Width: 34},
		},
		Rows: rows,
	}
}
