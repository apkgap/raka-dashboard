package httpserver

import (
	"context"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
	"github.com/raka-gadget/raka-dashboard/backend/internal/db"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func TestCalendarNoteValidation(t *testing.T) {
	for _, n := range []calendarNote{{"2027-02-29", "abc", ""}, {"2027-02-01", " ", ""}, {"2027-01-01", "ok", "25:00"}, {"2027-01-01", strings.Repeat("ก", 501), ""}} {
		if n.valid() {
			t.Error("accepted invalid note")
		}
	}
	if !(calendarNote{"2028-02-29", "ทดสอบ", "09:00"}).valid() {
		t.Fatal("leap day")
	}
}

func TestCalendarIsolation(t *testing.T) {
	url := os.Getenv("CALENDAR_TEST_DATABASE_URL")
	if url == "" {
		t.Skip("no calendar test database")
	}
	ctx := context.Background()
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	cfg.MaxConns = 1
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	// Temporary tables shadow real data for the lifetime of this connection.
	migration, err := os.ReadFile("../../migrations/033_calendar.sql")
	if err != nil {
		t.Fatal(err)
	}
	sql := strings.Split(string(migration), "-- +goose Down")[0]
	sql = strings.ReplaceAll(sql, "CREATE TABLE IF NOT EXISTS", "CREATE TEMP TABLE")
	_, err = pool.Exec(ctx, "CREATE TEMP TABLE users(id bigint primary key);INSERT INTO users VALUES(1),(2);"+sql)
	if err != nil {
		t.Fatal(err)
	}
	s := Server{pool: pool}
	router := chi.NewRouter()
	router.Get("/", s.handleCalendar)
	router.Post("/", s.handleCalendarNote)
	router.Patch("/{id}", s.handleCalendarNote)
	router.Delete("/{id}", s.handleCalendarNote)
	call := func(uid int64, method, path string, status int) string {
		req := httptest.NewRequest(method, path, strings.NewReader(`{"date":"2027-02-01","body":"private-test","clock":"10:00"}`))
		req = req.WithContext(auth.WithUser(req.Context(), &db.User{ID: uid}))
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		if w.Code != status {
			t.Fatalf("%s %s got %d %.100s", method, path, w.Code, w.Body.String())
		}
		return w.Body.String()
	}
	call(1, http.MethodPost, "/", 204)
	own := call(1, "GET", "/?year=2027", 200)
	if !strings.Contains(own, "private-test") || !strings.Contains(own, "ตรุษจีน") || strings.Contains(call(2, "GET", "/?year=2027", 200), "private-test") {
		t.Fatal("visibility")
	}
	call(2, "PATCH", "/1", 404)
	call(2, "DELETE", "/1", 404)
	call(1, "PATCH", "/1", 204)
	call(1, "DELETE", "/1", 204)
	if strings.Contains(call(1, "GET", "/?year=2027", 200), "private-test") {
		t.Fatal("delete")
	}
}
