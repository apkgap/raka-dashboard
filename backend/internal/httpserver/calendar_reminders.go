package httpserver

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"

	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
)

type calendarReminder struct {
	ID           int64  `json:"id"`
	UserID       int64  `json:"-"`
	Title        string `json:"title"`
	Recurrence   string `json:"recurrence"` // "month_end" | "month_start" | "month_end_and_start" | "every_n_days" | "monthly_day"
	IntervalDays int    `json:"interval_days"`
	DayOfMonth   int    `json:"day_of_month"`
	StartDate    string `json:"start_date"`
	LeadDays     int    `json:"lead_days"`
	Note         string `json:"note"`
	Enabled      bool   `json:"enabled"`
}

func lastDayOfMonth(year int, month time.Month) int {
	return time.Date(year, month+1, 0, 0, 0, 0, 0, time.UTC).Day()
}

func reminderStatusLabel(r calendarReminder) string {
	switch r.Recurrence {
	case "month_end":
		if r.LeadDays > 1 {
			return fmt.Sprintf("เตือน %d วันสิ้นเดือน", r.LeadDays)
		}
		return "ทุกวันสิ้นเดือน"
	case "month_start":
		if r.LeadDays > 1 {
			return fmt.Sprintf("เตือนวันที่ 1–%d ทุกเดือน", r.LeadDays)
		}
		return "ทุกวันที่ 1 ของเดือน"
	case "month_end_and_start":
		if r.LeadDays > 1 {
			return fmt.Sprintf("เตือน %d วันก่อนสิ้นเดือน + วันที่ 1–%d", r.LeadDays, r.LeadDays)
		}
		return "ทุกสิ้นเดือน + วันที่ 1 ของเดือน"
	case "every_n_days":
		return fmt.Sprintf("ทุก %d วัน", r.IntervalDays)
	case "monthly_day":
		return fmt.Sprintf("ทุกเดือนวันที่ %d", r.DayOfMonth)
	default:
		return "เตือนซ้ำ"
	}
}

func expandReminderForYear(r calendarReminder, year int) []calendarItem {
	if !r.Enabled {
		return nil
	}
	status := reminderStatusLabel(r)
	out := make([]calendarItem, 0, 24)

	switch r.Recurrence {
	case "month_end":
		for m := time.January; m <= time.December; m++ {
			end := lastDayOfMonth(year, m)
			span := r.LeadDays
			if span < 1 {
				span = 1
			}
			if span > end {
				span = end
			}
			start := end - span + 1
			out = append(out, calendarItem{
				ID:       r.ID*100 + int64(m),
				Category: "reminder",
				Title:    r.Title,
				Start:    fmt.Sprintf("%04d-%02d-%02d", year, m, start),
				End:      fmt.Sprintf("%04d-%02d-%02d", year, m, end),
				Status:   status,
				Detail:   r.Note,
			})
		}

	case "month_start":
		for m := time.January; m <= time.December; m++ {
			last := lastDayOfMonth(year, m)
			span := r.LeadDays
			if span < 1 {
				span = 1
			}
			if span > last {
				span = last
			}
			out = append(out, calendarItem{
				ID:       r.ID*100 + int64(m),
				Category: "reminder",
				Title:    r.Title,
				Start:    fmt.Sprintf("%04d-%02d-01", year, m),
				End:      fmt.Sprintf("%04d-%02d-%02d", year, m, span),
				Status:   status,
				Detail:   r.Note,
			})
		}

	case "month_end_and_start":
		for m := time.January; m <= time.December; m++ {
			end := lastDayOfMonth(year, m)
			span := r.LeadDays
			if span < 1 {
				span = 1
			}
			if span > end {
				span = end
			}
			endLabel := "ทุกวันสิ้นเดือน"
			startLabel := "ทุกวันที่ 1 ของเดือน"
			if span > 1 {
				endLabel = fmt.Sprintf("เตือน %d วันก่อนสิ้นเดือน", span)
				startLabel = fmt.Sprintf("เตือนวันที่ 1–%d ต้นเดือน", span)
			}
			start := end - span + 1
			out = append(out,
				calendarItem{
					ID:       r.ID*200 + int64(m)*2,
					Category: "reminder",
					Title:    r.Title,
					Start:    fmt.Sprintf("%04d-%02d-%02d", year, m, start),
					End:      fmt.Sprintf("%04d-%02d-%02d", year, m, end),
					Status:   endLabel,
					Detail:   r.Note,
				},
				calendarItem{
					ID:       r.ID*200 + int64(m)*2 + 1,
					Category: "reminder",
					Title:    r.Title,
					Start:    fmt.Sprintf("%04d-%02d-01", year, m),
					End:      fmt.Sprintf("%04d-%02d-%02d", year, m, span),
					Status:   startLabel,
					Detail:   r.Note,
				},
			)
		}

	case "monthly_day":
		for m := time.January; m <= time.December; m++ {
			last := lastDayOfMonth(year, m)
			day := r.DayOfMonth
			if day < 1 {
				day = 1
			}
			if day > last {
				day = last
			}
			endDate := time.Date(year, m, day, 0, 0, 0, 0, time.UTC)
			lead := r.LeadDays
			if lead < 0 {
				lead = 0
			}
			startDate := endDate.AddDate(0, 0, -lead)
			out = append(out, calendarItem{
				ID:       r.ID*100 + int64(m),
				Category: "reminder",
				Title:    r.Title,
				Start:    startDate.Format("2006-01-02"),
				End:      endDate.Format("2006-01-02"),
				Status:   status,
				Detail:   r.Note,
			})
		}

	case "every_n_days":
		interval := r.IntervalDays
		if interval < 1 {
			interval = 3
		}
		anchor, err := time.Parse("2006-01-02", r.StartDate)
		if err != nil {
			anchor = time.Date(year, 1, 1, 0, 0, 0, 0, time.UTC)
		}
		yearStart := time.Date(year, 1, 1, 0, 0, 0, 0, time.UTC)
		yearEnd := time.Date(year, 12, 31, 0, 0, 0, 0, time.UTC)
		d := anchor
		if d.Before(yearStart) {
			diffDays := int(yearStart.Sub(d).Hours() / 24)
			steps := (diffDays + interval - 1) / interval
			d = d.AddDate(0, 0, steps*interval)
		}
		seq := 0
		for !d.After(yearEnd) {
			seq++
			ds := d.Format("2006-01-02")
			out = append(out, calendarItem{
				ID:       r.ID*1000 + int64(seq),
				Category: "reminder",
				Title:    r.Title,
				Start:    ds,
				End:      ds,
				Status:   status,
				Detail:   r.Note,
			})
			d = d.AddDate(0, 0, interval)
		}
	}

	return out
}

func (s *Server) loadUserReminders(ctx context.Context, userID int64) ([]calendarReminder, error) {
	rows, err := s.pool.Query(ctx, `
SELECT id, user_id, title, recurrence, interval_days, day_of_month,
       to_char(start_date, 'YYYY-MM-DD'), lead_days, COALESCE(note, ''), enabled
FROM calendar_reminders
WHERE user_id = $1
ORDER BY id DESC`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]calendarReminder, 0, 8)
	for rows.Next() {
		var r calendarReminder
		if rows.Scan(&r.ID, &r.UserID, &r.Title, &r.Recurrence, &r.IntervalDays, &r.DayOfMonth,
			&r.StartDate, &r.LeadDays, &r.Note, &r.Enabled) == nil {
			items = append(items, r)
		}
	}
	return items, nil
}

func (s *Server) syncReminderNotifications(ctx context.Context, userID int64) {
	reminders, err := s.loadUserReminders(ctx, userID)
	if err != nil || len(reminders) == 0 {
		return
	}
	today := time.Now().In(s.sales.loc)
	todayKey := today.Format("2006-01-02")
	for _, r := range reminders {
		if !r.Enabled {
			continue
		}
		expanded := expandReminderForYear(r, today.Year())
		for _, ev := range expanded {
			if ev.Start <= todayKey && ev.End >= todayKey {
				uid := userID
				_ = s.createNotification(ctx, notificationInput{
					UserID:    &uid,
					Type:      "calendar",
					Severity:  "warn",
					Title:     "เตือนซ้ำ: " + r.Title,
					Body:      fmt.Sprintf("%s (%s – %s) %s", ev.Status, ev.Start, ev.End, r.Note),
					Href:      "/calendar",
					DedupeKey: fmt.Sprintf("reminder:%d:%s", r.ID, todayKey),
				})
				break
			}
		}
	}
}

func (s *Server) handleListCalendarReminders(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "กรุณาเข้าสู่ระบบ")
		return
	}
	items, err := s.loadUserReminders(r.Context(), user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "โหลดรายการเตือนซ้ำไม่สำเร็จ")
		return
	}
	writeData(w, http.StatusOK, map[string]any{"reminders": items})
}

func normalizeCalendarReminder(req *calendarReminder, loc *time.Location) (string, string) {
	req.Title = strings.TrimSpace(req.Title)
	if req.Title == "" || utf8.RuneCountInString(req.Title) > 120 {
		return "invalid_title", "กรุณาระบุชื่อรายการเตือน (ไม่เกิน 120 ตัวอักษร)"
	}
	switch req.Recurrence {
	case "month_end", "month_start", "month_end_and_start", "every_n_days", "monthly_day":
	default:
		return "invalid_recurrence", "รูปแบบการเตือนซ้ำไม่ถูกต้อง"
	}
	if req.IntervalDays < 1 || req.IntervalDays > 365 {
		req.IntervalDays = 3
	}
	if req.DayOfMonth < 1 || req.DayOfMonth > 31 {
		req.DayOfMonth = 1
	}
	if req.LeadDays < 0 || req.LeadDays > 31 {
		req.LeadDays = 3
	}
	if strings.TrimSpace(req.StartDate) == "" {
		req.StartDate = time.Now().In(loc).Format("2006-01-02")
	}
	if _, err := time.Parse("2006-01-02", req.StartDate); err != nil {
		return "invalid_start_date", "วันที่เริ่มต้นไม่ถูกต้อง"
	}
	req.Note = strings.TrimSpace(req.Note)
	return "", ""
}

func (s *Server) handleCreateCalendarReminder(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "กรุณาเข้าสู่ระบบ")
		return
	}
	var req calendarReminder
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "รูปแบบข้อมูลไม่ถูกต้อง")
		return
	}
	if code, msg := normalizeCalendarReminder(&req, s.sales.loc); code != "" {
		writeError(w, http.StatusBadRequest, code, msg)
		return
	}
	req.Enabled = true

	var id int64
	err := s.pool.QueryRow(r.Context(), `
INSERT INTO calendar_reminders (user_id, title, recurrence, interval_days, day_of_month, start_date, lead_days, note, enabled)
VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8, true)
RETURNING id`,
		user.ID, req.Title, req.Recurrence, req.IntervalDays, req.DayOfMonth, req.StartDate, req.LeadDays, req.Note,
	).Scan(&id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "บันทึกรายการเตือนซ้ำไม่สำเร็จ")
		return
	}
	req.ID = id
	writeData(w, http.StatusCreated, req)
}

func (s *Server) handleUpdateCalendarReminder(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "กรุณาเข้าสู่ระบบ")
		return
	}
	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil || id <= 0 {
		writeError(w, http.StatusBadRequest, "invalid_id", "รหัสไม่ถูกต้อง")
		return
	}
	var req calendarReminder
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "รูปแบบข้อมูลไม่ถูกต้อง")
		return
	}
	if code, msg := normalizeCalendarReminder(&req, s.sales.loc); code != "" {
		writeError(w, http.StatusBadRequest, code, msg)
		return
	}
	req.ID = id
	req.Enabled = true

	tag, err := s.pool.Exec(r.Context(), `
UPDATE calendar_reminders
SET title = $3,
    recurrence = $4,
    interval_days = $5,
    day_of_month = $6,
    start_date = $7::date,
    lead_days = $8,
    note = $9,
    updated_at = now()
WHERE id = $1 AND user_id = $2`,
		id, user.ID, req.Title, req.Recurrence, req.IntervalDays, req.DayOfMonth, req.StartDate, req.LeadDays, req.Note,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "แก้ไขรายการเตือนซ้ำไม่สำเร็จ")
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "not_found", "ไม่พบรายการเตือนซ้ำนี้")
		return
	}
	writeData(w, http.StatusOK, req)
}

func (s *Server) handleDeleteCalendarReminder(w http.ResponseWriter, r *http.Request) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized", "กรุณาเข้าสู่ระบบ")
		return
	}
	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil || id <= 0 {
		writeError(w, http.StatusBadRequest, "invalid_id", "รหัสไม่ถูกต้อง")
		return
	}
	tag, err := s.pool.Exec(r.Context(), `DELETE FROM calendar_reminders WHERE id = $1 AND user_id = $2`, id, user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "db_error", "ลบรายการเตือนซ้ำไม่สำเร็จ")
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "not_found", "ไม่พบรายการเตือนซ้ำนี้")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
