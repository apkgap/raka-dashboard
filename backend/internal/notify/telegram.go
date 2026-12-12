// Package notify holds the optional outbound integrations. Today that is only
// the Telegram bot: the back office uses it to tell the operator about a new
// order and the bot answers a few read-only questions in return.
package notify

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// ErrNotConfigured is returned when either the token or the chat id is missing.
// Callers treat it as "the bot is off", never as a failure to report.
var ErrNotConfigured = errors.New("telegram bot is not configured")

// telegramAPIBase is the Bot API root. Tests replace it with an httptest server.
const telegramAPIBase = "https://api.telegram.org"

// Telegram is a small Bot API client. It is safe for concurrent use: the
// underlying http.Client is shared and the two configured values are read-only.
type Telegram struct {
	token   string
	chatID  string
	baseURL string
	client  *http.Client
}

// NewTelegram builds the client from the environment values. Both must be
// non-empty for Configured to become true; nothing is sent otherwise.
func NewTelegram(token, chatID string) *Telegram {
	return &Telegram{
		token:   strings.TrimSpace(token),
		chatID:  strings.TrimSpace(chatID),
		baseURL: telegramAPIBase,
		client:  &http.Client{Timeout: 10 * time.Second},
	}
}

// Configured reports whether both the token and the chat id are present.
func (t *Telegram) Configured() bool {
	return t != nil && t.token != "" && t.chatID != ""
}

// ChatID is the configured destination chat, used by the webhook to check that
// an incoming update came from the operator and not a stranger.
func (t *Telegram) ChatID() string {
	if t == nil {
		return ""
	}
	return t.chatID
}

// Send posts one HTML message to the configured chat. A Bot API rejection is
// returned as an error carrying the API's own description so the caller can put
// it in audit_log. The token is redacted from every error this method returns.
func (t *Telegram) Send(ctx context.Context, text string) error {
	if !t.Configured() {
		return ErrNotConfigured
	}

	form := url.Values{}
	form.Set("chat_id", t.chatID)
	form.Set("text", text)
	form.Set("parse_mode", "HTML")
	form.Set("disable_web_page_preview", "true")

	endpoint := t.baseURL + "/bot" + t.token + "/sendMessage"
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return t.redact(err)
	}
	request.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	response, err := t.client.Do(request)
	if err != nil {
		return t.redact(err)
	}
	defer func() { _ = response.Body.Close() }()

	body, err := io.ReadAll(io.LimitReader(response.Body, 64<<10))
	if err != nil {
		return t.redact(err)
	}

	var result struct {
		OK          bool   `json:"ok"`
		Description string `json:"description"`
	}
	_ = json.Unmarshal(body, &result)

	if response.StatusCode != http.StatusOK || !result.OK {
		if description := strings.TrimSpace(result.Description); description != "" {
			return fmt.Errorf("telegram: %s", description)
		}
		return fmt.Errorf("telegram: unexpected status %d", response.StatusCode)
	}

	return nil
}

// redact strips the bot token out of transport errors: http.Client embeds the
// request URL (which contains /bot<token>/) in its error text.
func (t *Telegram) redact(err error) error {
	if err == nil {
		return nil
	}
	message := err.Error()
	if t.token != "" {
		message = strings.ReplaceAll(message, t.token, "[redacted]")
	}
	return errors.New(message)
}
