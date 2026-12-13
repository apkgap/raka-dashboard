package httpserver

import (
	"bytes"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
)

// marginKeys are the fields that say what the shop pays or earns. Only the
// owner sees them: an operator can price a sale and take money without knowing
// the margin, and the payload must not hand the number to the browser and rely
// on a hidden column.
var marginKeys = map[string]struct{}{
	"cost_satang":            {},
	"cost_total_satang":      {},
	"unit_cost_satang":       {},
	"line_cost_satang":       {},
	"avg_cost_satang":        {},
	"total_cost_satang":      {},
	"cost_source":            {},
	"profit_satang":          {},
	"legacy_profit_satang":   {},
	"list_profit_satang":     {},
	"profit_margin_bp":       {},
	"margin_bp":              {},
	"legacy_margin_bp":       {},
	"margin_pct":             {},
	"below_cost":             {},
	"cost_unknown":           {},
	"shipping_actual_satang": {},
	"fees_satang":            {},
}

// redactMargin removes those keys from every JSON response for roles that are
// not the owner. It wraps the writer rather than editing each handler, because
// every report, list and detail struct carries the same money fields.
func (s *Server) redactMargin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user, ok := auth.UserFromContext(r.Context())
		if ok && user.Role == "owner" {
			next.ServeHTTP(w, r)
			return
		}

		recorder := &bufferedResponse{header: http.Header{}, status: http.StatusOK}
		next.ServeHTTP(recorder, r)

		body := recorder.body.Bytes()
		contentType := recorder.header.Get("Content-Type")
		if recorder.status != http.StatusOK || !strings.Contains(contentType, "json") {
			writeBuffered(w, recorder, body)
			return
		}

		var payload any
		if err := json.Unmarshal(body, &payload); err != nil {
			writeBuffered(w, recorder, body)
			return
		}

		if !stripMargin(payload) {
			writeBuffered(w, recorder, body)
			return
		}

		encoded, err := json.Marshal(payload)
		if err != nil {
			writeBuffered(w, recorder, body)
			return
		}

		encoded = append(encoded, '\n')
		recorder.header.Set("Content-Length", strconv.Itoa(len(encoded)))
		// The UI uses this to explain why a column is missing instead of
		// printing a zero.
		recorder.header.Set("X-Margin-Redacted", "1")
		writeBuffered(w, recorder, encoded)
	})
}

func stripMargin(node any) bool {
	changed := false
	switch value := node.(type) {
	case map[string]any:
		for key, child := range value {
			if _, hidden := marginKeys[key]; hidden {
				delete(value, key)
				changed = true
				continue
			}
			if stripMargin(child) {
				changed = true
			}
		}
	case []any:
		for _, child := range value {
			if stripMargin(child) {
				changed = true
			}
		}
	}
	return changed
}

func writeBuffered(w http.ResponseWriter, recorder *bufferedResponse, body []byte) {
	for key, values := range recorder.header {
		for _, value := range values {
			w.Header().Add(key, value)
		}
	}
	w.WriteHeader(recorder.status)
	_, _ = w.Write(body)
}

type bufferedResponse struct {
	header http.Header
	status int
	body   bytes.Buffer
}

func (r *bufferedResponse) Header() http.Header { return r.header }

func (r *bufferedResponse) WriteHeader(status int) { r.status = status }

func (r *bufferedResponse) Write(data []byte) (int, error) {
	return r.body.Write(data)
}
