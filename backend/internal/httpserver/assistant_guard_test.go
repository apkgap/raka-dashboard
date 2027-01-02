package httpserver

import (
	"strings"
	"testing"
	"time"
)

func TestAssistantGuardRateLimitAndAlert(t *testing.T) {
	g := newAssistantGuard()
	base := time.Date(2027, 1, 2, 10, 0, 0, 0, time.UTC)

	for i := 0; i < assistantMaxPerMinute; i++ {
		res := g.check(1, base.Add(time.Duration(i)*time.Second), time.UTC)
		if !res.allowed {
			t.Fatalf("hit %d unexpectedly blocked: %s", i+1, res.code)
		}
	}

	blocked := g.check(1, base.Add(20*time.Second), time.UTC)
	if blocked.allowed || blocked.code != "rate_limited" {
		t.Fatalf("expected rate_limited, got allowed=%v code=%s", blocked.allowed, blocked.code)
	}
	if !blocked.shouldAlert {
		t.Fatalf("expected first rate_limited hit to trigger alert")
	}

	// Second block in same hour must not duplicate alert.
	blocked2 := g.check(1, base.Add(25*time.Second), time.UTC)
	if blocked2.allowed || blocked2.shouldAlert {
		t.Fatalf("expected suppressed duplicate alert, got allowed=%v alert=%v", blocked2.allowed, blocked2.shouldAlert)
	}

	// After 1 minute passes, user can chat again.
	after := g.check(1, base.Add(65*time.Second), time.UTC)
	if !after.allowed {
		t.Fatalf("expected allowed after 1 min window, got %s", after.code)
	}
}

func TestAssistantGuardDailyCap(t *testing.T) {
	g := newAssistantGuard()
	base := time.Date(2027, 1, 2, 8, 0, 0, 0, time.UTC)

	for i := 0; i < assistantMaxDailyGlobal; i++ {
		res := g.check(int64(i+1), base, time.UTC)
		if !res.allowed {
			t.Fatalf("daily hit %d unexpectedly blocked: %s", i+1, res.code)
		}
	}
	blocked := g.check(999, base, time.UTC)
	if blocked.allowed || blocked.code != "daily_quota_exceeded" {
		t.Fatalf("expected daily_quota_exceeded, got allowed=%v code=%s", blocked.allowed, blocked.code)
	}

	// Next day resets counter.
	nextDay := g.check(999, base.Add(24*time.Hour), time.UTC)
	if !nextDay.allowed {
		t.Fatalf("expected reset next day, got %s", nextDay.code)
	}
}

func TestValidateAndTrimAssistantInput(t *testing.T) {
	longReq := &assistantChatRequest{
		Messages: []assistantMessage{{Role: "user", Text: strings.Repeat("a", assistantMaxMsgRunes+1)}},
	}
	if code, _ := validateAndTrimAssistantInput(longReq); code != "message_too_long" {
		t.Fatalf("expected message_too_long, got %s", code)
	}

	many := make([]assistantMessage, 0, assistantMaxMessages+5)
	for i := 0; i < assistantMaxMessages+5; i++ {
		many = append(many, assistantMessage{Role: "user", Text: "ok"})
	}
	trimReq := &assistantChatRequest{Messages: many}
	if code, _ := validateAndTrimAssistantInput(trimReq); code != "" {
		t.Fatalf("unexpected error: %s", code)
	}
	if len(trimReq.Messages) != assistantMaxMessages {
		t.Fatalf("expected trimmed to %d, got %d", assistantMaxMessages, len(trimReq.Messages))
	}
}
