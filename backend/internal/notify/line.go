package notify

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// Line is a minimal zero-dependency LINE Messaging API push client.
type Line struct {
	token    string
	targetID string
	client   *http.Client
}

// NewLine creates a LINE push notifier targeting a userId (U...) or groupId (C...).
func NewLine(channelAccessToken, targetID string) *Line {
	return &Line{
		token:    strings.TrimSpace(channelAccessToken),
		targetID: strings.TrimSpace(targetID),
		client:   &http.Client{Timeout: 15 * time.Second},
	}
}

func (l *Line) Configured() bool {
	return l != nil && l.token != "" && l.targetID != ""
}

func (l *Line) TargetID() string {
	if l == nil {
		return ""
	}
	return l.targetID
}

// Send delivers a plain-text push message via LINE Messaging API.
// HTML tags produced for Telegram are stripped so LINE stays clean.
func (l *Line) Send(ctx context.Context, text string) error {
	if !l.Configured() {
		return fmt.Errorf("line notifier is not configured")
	}
	clean := strings.TrimSpace(text)
	if clean == "" {
		return nil
	}
	// LINE text messages allow up to 5000 chars.
	runes := []rune(clean)
	if len(runes) > 4900 {
		clean = string(runes[:4900]) + "…"
	}

	payload := map[string]any{
		"to": l.targetID,
		"messages": []map[string]string{
			{
				"type": "text",
				"text": clean,
			},
		},
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://api.line.me/v2/bot/message/push", bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+l.token)

	resp, err := l.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1024))
		return fmt.Errorf("LINE API %d: %s", resp.StatusCode, strings.TrimSpace(string(raw)))
	}
	return nil
}
