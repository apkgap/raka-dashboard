package httpserver

import (
	"encoding/json"
	"errors"
	"net/http"
	"sort"
	"strconv"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
)

type workbookSheet struct {
	ID        string `json:"id"`
	Label     string `json:"label"`
	RowsCount int    `json:"rows_count"`
}

type workbookColumn struct {
	Key   string `json:"key"`
	Label string `json:"label"`
}

type workbookRow struct {
	RowNumber int             `json:"row_number"`
	Values    json.RawMessage `json:"values"`
}

var workbookSheets = []workbookSheet{
	{ID: "dashboard", Label: "Dashboard"},
	{ID: "sales", Label: "สรุปยอดปิดการขาย"},
	{ID: "products", Label: "สรุปตามสินค้า"},
	{ID: "monthly", Label: "สรุปรายเดือน"},
	{ID: "customers", Label: "โปรไฟล์ลูกค้า (CRM)"},
	{ID: "excluded", Label: "แชทที่ยกเลิกหรือสอบถาม"},
}

func (s *Server) latestWorkbook(r *http.Request) (int64, string, error) {
	var id int64
	var name string
	err := s.pool.QueryRow(r.Context(), `SELECT id, source_name FROM workbook_imports ORDER BY id DESC LIMIT 1`).Scan(&id, &name)
	return id, name, err
}

func (s *Server) handleWorkbookSheets(w http.ResponseWriter, r *http.Request) {
	id, name, err := s.latestWorkbook(r)
	sheets := make([]workbookSheet, 0, len(workbookSheets))
	if errors.Is(err, pgx.ErrNoRows) {
		writeData(w, http.StatusOK, map[string]any{"source_name": "", "sheets": sheets})
		return
	}
	if err != nil {
		s.workbookError(w, err)
		return
	}
	rows, err := s.pool.Query(r.Context(), `
		SELECT sheet_name, count(*) FILTER (WHERE row_number > 1 OR sheet_name = 'Dashboard')
		FROM workbook_import_rows WHERE import_id = $1 GROUP BY sheet_name`, id)
	if err != nil {
		s.workbookError(w, err)
		return
	}
	defer rows.Close()
	counts := make(map[string]int)
	for rows.Next() {
		var label string
		var count int
		if err := rows.Scan(&label, &count); err != nil {
			s.workbookError(w, err)
			return
		}
		counts[label] = count
	}
	if err := rows.Err(); err != nil {
		s.workbookError(w, err)
		return
	}
	for _, sheet := range workbookSheets {
		if count, ok := counts[sheet.Label]; ok {
			sheet.RowsCount = count
			sheets = append(sheets, sheet)
		}
	}
	writeData(w, http.StatusOK, map[string]any{"source_name": name, "sheets": sheets})
}

func (s *Server) handleWorkbookSheet(w http.ResponseWriter, r *http.Request) {
	var sheet workbookSheet
	for _, candidate := range workbookSheets {
		if candidate.ID == chi.URLParam(r, "id") {
			sheet = candidate
			break
		}
	}
	if sheet.ID == "" {
		writeError(w, http.StatusNotFound, "sheet_not_found", "workbook sheet not found")
		return
	}
	page, pageOK := workbookPageParameter(r, "page", 1, 10000)
	limit, limitOK := workbookPageParameter(r, "limit", 25, 100)
	if !pageOK || !limitOK {
		writeError(w, http.StatusBadRequest, "invalid_pagination", "page or limit is invalid")
		return
	}
	id, _, err := s.latestWorkbook(r)
	if errors.Is(err, pgx.ErrNoRows) {
		writeError(w, http.StatusNotFound, "workbook_not_found", "no workbook has been imported")
		return
	}
	if err != nil {
		s.workbookError(w, err)
		return
	}
	firstRow := 1
	columns := make([]workbookColumn, 0)
	if sheet.ID == "dashboard" {
		firstRow = 0
		for key := 'A'; key <= 'H'; key++ {
			label := string(key)
			columns = append(columns, workbookColumn{Key: label, Label: label})
		}
	} else {
		var header map[string]string
		err := s.pool.QueryRow(r.Context(), `SELECT payload->'values' FROM workbook_import_rows
			WHERE import_id = $1 AND sheet_name = $2 AND row_number = 1`, id, sheet.Label).Scan(&header)
		if err != nil {
			s.workbookError(w, err)
			return
		}
		for key, label := range header {
			columns = append(columns, workbookColumn{Key: key, Label: label})
		}
		sort.Slice(columns, func(i, j int) bool {
			if len(columns[i].Key) != len(columns[j].Key) {
				return len(columns[i].Key) < len(columns[j].Key)
			}
			return columns[i].Key < columns[j].Key
		})
	}
	if err := s.pool.QueryRow(r.Context(), `SELECT count(*) FROM workbook_import_rows
		WHERE import_id = $1 AND sheet_name = $2 AND row_number > $3`, id, sheet.Label, firstRow).Scan(&sheet.RowsCount); err != nil {
		s.workbookError(w, err)
		return
	}
	rows, err := s.pool.Query(r.Context(), `SELECT row_number, payload->'values' FROM workbook_import_rows
		WHERE import_id = $1 AND sheet_name = $2 AND row_number > $3 ORDER BY row_number LIMIT $4 OFFSET $5`,
		id, sheet.Label, firstRow, limit, (page-1)*limit)
	if err != nil {
		s.workbookError(w, err)
		return
	}
	defer rows.Close()
	entries := make([]workbookRow, 0, limit)
	for rows.Next() {
		var row workbookRow
		if err := rows.Scan(&row.RowNumber, &row.Values); err != nil {
			s.workbookError(w, err)
			return
		}
		entries = append(entries, row)
	}
	if err := rows.Err(); err != nil {
		s.workbookError(w, err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{
		"sheet": sheet, "columns": columns, "rows": entries, "page": page, "limit": limit, "total": sheet.RowsCount,
	})
}

func workbookPageParameter(r *http.Request, key string, fallback, maximum int) (int, bool) {
	raw := r.URL.Query().Get(key)
	if raw == "" {
		return fallback, true
	}
	value, err := strconv.Atoi(raw)
	return value, err == nil && value > 0 && value <= maximum
}

func (s *Server) workbookError(w http.ResponseWriter, err error) {
	s.log.Error("read workbook archive", "error", err)
	writeError(w, http.StatusInternalServerError, "workbook_error", "could not load workbook data")
}
