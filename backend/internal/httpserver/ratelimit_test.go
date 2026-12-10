package httpserver

import (
	"testing"
	"time"
)

func TestRateLimiterAllowsUntilLimit(t *testing.T) {
	limiter := newRateLimiter(2, time.Minute)

	if !limiter.Allow("key") {
		t.Fatal("first request should be allowed")
	}
	if !limiter.Allow("key") {
		t.Fatal("second request should be allowed")
	}
	if limiter.Allow("key") {
		t.Fatal("third request should be blocked")
	}
	if !limiter.Allow("other") {
		t.Fatal("different key should be allowed")
	}
}

func TestRateLimiterResetsAfterWindow(t *testing.T) {
	limiter := newRateLimiter(1, 20*time.Millisecond)

	if !limiter.Allow("key") {
		t.Fatal("first request should be allowed")
	}
	if limiter.Allow("key") {
		t.Fatal("second request should be blocked")
	}

	time.Sleep(30 * time.Millisecond)

	if !limiter.Allow("key") {
		t.Fatal("request after window should be allowed")
	}
}