package httpserver

import (
	"net/http"
	"time"
	_ "time/tzdata"
)

func (s *Server) handleOverview(w http.ResponseWriter, r *http.Request) {
	loc, err := time.LoadLocation("Asia/Bangkok")
	if err != nil {
		s.log.Error("load timezone", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "timezone unavailable")
		return
	}

	now := time.Now().In(loc)
	to := now
	from := to.AddDate(0, 0, -365)

	if value := r.URL.Query().Get("from"); value != "" {
		parsed, err := time.ParseInLocation("2006-01-02", value, loc)
		if err != nil {
			writeError(w, http.StatusBadRequest, "invalid_from", "from must be YYYY-MM-DD")
			return
		}
		from = parsed
	}

	if value := r.URL.Query().Get("to"); value != "" {
		parsed, err := time.ParseInLocation("2006-01-02", value, loc)
		if err != nil {
			writeError(w, http.StatusBadRequest, "invalid_to", "to must be YYYY-MM-DD")
			return
		}
		to = parsed
	}

	from = time.Date(from.Year(), from.Month(), from.Day(), 0, 0, 0, 0, loc)
	to = time.Date(to.Year(), to.Month(), to.Day(), 0, 0, 0, 0, loc)

	if to.Before(from) {
		writeError(w, http.StatusBadRequest, "invalid_range", "to must be on or after from")
		return
	}
	if to.Sub(from) > 366*24*time.Hour {
		writeError(w, http.StatusBadRequest, "range_too_large", "date range must be 366 days or less")
		return
	}

	overview, err := s.report.Overview(r.Context(), from, to)
	if err != nil {
		s.log.Error("load overview", "error", err)
		writeError(w, http.StatusInternalServerError, "internal_error", "could not load overview")
		return
	}

	writeData(w, http.StatusOK, overview)
}