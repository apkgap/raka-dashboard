package notify

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func testTelegram(baseURL string) *Telegram {
	return &Telegram{
		token:   "secret-token",
		chatID:  "42",
		baseURL: baseURL,
		client:  &http.Client{Timeout: time.Second},
	}
}

// TestSendPayload pins the Bot API request: method, path, form fields and the
// HTML parse mode the message templates rely on.
func TestSendPayload(t *testing.T) {
	var gotMethod, gotPath string
	var gotForm map[string][]string

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotMethod = r.Method
		gotPath = r.URL.Path
		if err := r.ParseForm(); err != nil {
			t.Errorf("parse form: %v", err)
		}
		gotForm = r.PostForm
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, `{"ok":true,"result":{}}`)
	}))
	defer server.Close()

	client := testTelegram(server.URL)
	if err := client.Send(context.Background(), "<b>hello</b>"); err != nil {
		t.Fatalf("send: %v", err)
	}

	if gotMethod != http.MethodPost {
		t.Fatalf("method = %q, want POST", gotMethod)
	}
	if gotPath != "/botsecret-token/sendMessage" {
		t.Fatalf("path = %q, want /botsecret-token/sendMessage", gotPath)
	}

	want := map[string]string{
		"chat_id":                  "42",
		"text":                     "<b>hello</b>",
		"parse_mode":               "HTML",
		"disable_web_page_preview": "true",
	}
	for key, value := range want {
		if got := gotForm[key]; len(got) != 1 || got[0] != value {
			t.Errorf("form[%q] = %v, want %q", key, got, value)
		}
	}
}

// TestSendReturnsBotDescription ensures the operator sees Telegram's own
// reason (chat not found, bot blocked, ...) through the API.
func TestSendReturnsBotDescription(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusBadRequest)
		_, _ = io.WriteString(w, `{"ok":false,"description":"Bad Request: chat not found"}`)
	}))
	defer server.Close()

	err := testTelegram(server.URL).Send(context.Background(), "hi")
	if err == nil {
		t.Fatal("expected an error")
	}
	if !strings.Contains(err.Error(), "Bad Request: chat not found") {
		t.Fatalf("error = %q, want the Bot API description", err)
	}
}

// TestSendNotConfigured covers the env values being absent: nothing is sent and
// the caller gets ErrNotConfigured.
func TestSendNotConfigured(t *testing.T) {
	cases := []*Telegram{
		NewTelegram("", ""),
		NewTelegram("token-only", ""),
		NewTelegram("", "42"),
		nil,
	}
	for _, client := range cases {
		if client.Configured() {
			t.Fatalf("%+v unexpectedly configured", client)
		}
		if err := client.Send(context.Background(), "hi"); !errors.Is(err, ErrNotConfigured) {
			t.Fatalf("Send error = %v, want ErrNotConfigured", err)
		}
	}

	if !NewTelegram(" token ", " 42 ").Configured() {
		t.Fatal("expected trimmed values to configure the client")
	}
}

// TestRedactHidesToken covers the http.Client error path, whose text embeds the
// request URL and therefore the bot token.
func TestRedactHidesToken(t *testing.T) {
	client := NewTelegram("super-secret-token", "42")
	err := client.redact(errors.New("Post https://api.telegram.org/botsuper-secret-token/sendMessage: boom"))
	if strings.Contains(err.Error(), "super-secret-token") {
		t.Fatalf("token leaked in %q", err.Error())
	}
	if !strings.Contains(err.Error(), "[redacted]") {
		t.Fatalf("error = %q, want the token placeholder", err)
	}
}
