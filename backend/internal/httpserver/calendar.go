package httpserver

import (
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
)

type calendarItem struct {
	ID       int64  `json:"id"`
	Category string `json:"category"`
	Title    string `json:"title"`
	Start    string `json:"start"`
	End      string `json:"end"`
	Status   string `json:"status"`
	Detail   string `json:"detail"`
	Source   string `json:"source"`
	Clock    string `json:"clock"`
	Href     string `json:"href,omitempty"`
}

func (s *Server) handleCalendar(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, 401, "unauthorized", "กรุณาเข้าสู่ระบบ")
		return
	}
	year, err := strconv.Atoi(r.URL.Query().Get("year"))
	if err != nil || year < 2000 || year > 2100 {
		writeError(w, 400, "invalid_year", "ปีไม่ถูกต้อง")
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	rows, err := s.pool.Query(r.Context(), `
 SELECT id, category, title, to_char(start_date,'YYYY-MM-DD'), to_char(end_date,'YYYY-MM-DD'), status, detail, source_url, '', ''
 FROM calendar_holidays
 WHERE end_date>=make_date($1,1,1) AND start_date<=make_date($1,12,31)
 UNION ALL
 SELECT id, 'note', body, to_char(note_date,'YYYY-MM-DD'), to_char(note_date,'YYYY-MM-DD'), '', '', '', coalesce(to_char(note_time,'HH24:MI'),''), ''
 FROM calendar_notes WHERE user_id=$2 AND note_date BETWEEN make_date($1,1,1) AND make_date($1,12,31)
 UNION ALL
 SELECT o.id, 'installment',
        COALESCE(c.name, 'ลูกค้า') || ' · ' || o.order_no,
        to_char(o.installment_due_date,'YYYY-MM-DD'),
        to_char(o.installment_due_date,'YYYY-MM-DD'),
        'ครบกำหนดผ่อนชำระ',
        'ยอดค้างชำระ ' || trim(to_char(o.due_total_satang / 100.0, 'FM999,999,990.00')) || ' บาท',
        '', '', '/orders/' || o.order_no
 FROM orders o
 LEFT JOIN customers c ON c.id = o.customer_id
 WHERE o.is_installment = true
   AND o.installment_due_date IS NOT NULL
   AND o.due_total_satang > 0
   AND o.status NOT IN ('cancelled', 'refunded')
   AND o.installment_due_date BETWEEN make_date($1,1,1) AND make_date($1,12,31)
 ORDER BY 4,9,1`, year, user.ID)
	if err != nil {
		writeError(w, 500, "calendar_error", "โหลดปฏิทินไม่สำเร็จ")
		return
	}
	defer rows.Close()
	events := []calendarItem{}
	for rows.Next() {
		var e calendarItem
		if err := rows.Scan(&e.ID, &e.Category, &e.Title, &e.Start, &e.End, &e.Status, &e.Detail, &e.Source, &e.Clock, &e.Href); err != nil {
			writeError(w, 500, "calendar_error", "อ่านข้อมูลไม่สำเร็จ")
			return
		}
		events = append(events, e)
	}
	if rows.Err() != nil {
		writeError(w, 500, "calendar_error", "โหลดปฏิทินไม่ครบ")
		return
	}
	writeData(w, 200, events)
}

type calendarNote struct {
	Date  string `json:"date"`
	Body  string `json:"body"`
	Clock string `json:"clock"`
}

func (n calendarNote) valid() bool {
	d, err := time.Parse("2006-01-02", n.Date)
	if err != nil || d.Year() < 2000 || d.Year() > 2100 || strings.TrimSpace(n.Body) == "" || utf8.RuneCountInString(n.Body) > 500 || strings.ContainsRune(n.Body, 0) {
		return false
	}
	if n.Clock == "" {
		return true
	}
	t, err := time.Parse("15:04", n.Clock)
	return err == nil && t.Format("15:04") == n.Clock
}

func (s *Server) handleCalendarNote(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, 401, "unauthorized", "กรุณาเข้าสู่ระบบ")
		return
	}
	var id int64
	var err error
	var note calendarNote
	if r.Method != http.MethodPost {
		id, err = strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
		if err != nil || id <= 0 {
			writeError(w, 400, "invalid_id", "รหัสไม่ถูกต้อง")
			return
		}
	}
	if r.Method != http.MethodDelete {
		if decodeJSON(w, r, &note) != nil || !note.valid() {
			writeError(w, 400, "invalid_note", "ตรวจสอบวันที่ เวลา และความยาวโน้ต (1–500 ตัวอักษร)")
			return
		}
		note.Body = strings.TrimSpace(note.Body)
	}
	query := `INSERT INTO calendar_notes(user_id,note_date,body,note_time) VALUES ($1,$2::text::date,$3,nullif($4,'')::time)`
	args := []any{user.ID, note.Date, note.Body, note.Clock}
	switch r.Method {
	case http.MethodPatch:
		query = `UPDATE calendar_notes SET note_date=$2::text::date,body=$3,note_time=nullif($4,'')::time WHERE user_id=$1 AND id=$5`
		args = append(args, id)
	case http.MethodDelete:
		query = `DELETE FROM calendar_notes WHERE user_id=$1 AND id=$2`
		args = []any{user.ID, id}
	}
	tag, err := s.pool.Exec(r.Context(), query, args...)
	if err != nil {
		writeError(w, 500, "note_error", "บันทึกการเปลี่ยนแปลงไม่สำเร็จ")
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, 404, "not_found", "ไม่พบโน้ตนี้")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
