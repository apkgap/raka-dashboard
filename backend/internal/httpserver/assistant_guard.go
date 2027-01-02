package httpserver

import (
	"context"
	"fmt"
	"net/http"
	"sync"
	"time"
	"unicode/utf8"
)

const (
	assistantMaxPerMinute       = 10
	assistantMaxPerFiveMinAlert = 20
	assistantMaxDailyGlobal     = 150
	assistantMaxMessages        = 20
	assistantMaxMsgRunes        = 4000
	assistantMaxTotalRunes      = 12000
	assistantMaxMediaB64Len     = 7_000_000 // ~5 MB binary
)

type assistantGuard struct {
	mu            sync.Mutex
	userHits      map[int64][]time.Time
	dailyKey      string
	dailyCount    int
	alertedWindow map[string]bool
}

func newAssistantGuard() *assistantGuard {
	return &assistantGuard{
		userHits:      make(map[int64][]time.Time),
		alertedWindow: make(map[string]bool),
	}
}

type assistantGuardResult struct {
	allowed       bool
	code          string
	message       string
	shouldAlert   bool
	alertReason   string
	alertDedupe   string
	remainingDay  int
}

func (g *assistantGuard) check(userID int64, now time.Time, loc *time.Location) assistantGuardResult {
	g.mu.Lock()
	defer g.mu.Unlock()

	if loc == nil {
		loc = time.UTC
	}
	local := now.In(loc)
	dayKey := local.Format("2006-01-02")
	hourKey := local.Format("2006-01-02-15")

	// Reset daily counter and stale alert dedupe keys on day rollover.
	if g.dailyKey != dayKey {
		g.dailyKey = dayKey
		g.dailyCount = 0
		g.alertedWindow = make(map[string]bool)
	}

	// Prune hits older than 5 minutes for this user.
	cutoff5 := now.Add(-5 * time.Minute)
	cutoff1 := now.Add(-1 * time.Minute)
	prev := g.userHits[userID]
	kept := prev[:0]
	hitsLastMin := 0
	for _, t := range prev {
		if t.After(cutoff5) {
			kept = append(kept, t)
			if t.After(cutoff1) {
				hitsLastMin++
			}
		}
	}

	// Check daily global cap first.
	if g.dailyCount >= assistantMaxDailyGlobal {
		dedupe := fmt.Sprintf("assistant:daily_cap:%s", dayKey)
		shouldAlert := !g.alertedWindow[dedupe]
		g.alertedWindow[dedupe] = true
		g.userHits[userID] = kept
		return assistantGuardResult{
			allowed:      false,
			code:         "daily_quota_exceeded",
			message:      fmt.Sprintf("ใช้งานผู้ช่วย AI ครบโควตา %d ครั้ง/วันแล้ว เพื่อป้องกันค่า API พุ่ง — ลองใหม่พรุ่งนี้หรือปรับค่าจำกัดในโค้ด", assistantMaxDailyGlobal),
			shouldAlert:  shouldAlert,
			alertReason:  fmt.Sprintf("มีการใช้งานผู้ช่วย AI ครบโควตา %d ครั้งในวันนี้ (%s) ระบบหยุดรับคำขอชั่วคราวแล้ว", assistantMaxDailyGlobal, dayKey),
			alertDedupe:  dedupe,
			remainingDay: 0,
		}
	}

	// Check per-user 1-minute rate limit.
	if hitsLastMin >= assistantMaxPerMinute {
		dedupe := fmt.Sprintf("assistant:rate_limit:%d:%s", userID, hourKey)
		shouldAlert := !g.alertedWindow[dedupe]
		g.alertedWindow[dedupe] = true
		g.userHits[userID] = kept
		return assistantGuardResult{
			allowed:      false,
			code:         "rate_limited",
			message:      fmt.Sprintf("ส่งข้อความเร็วเกินไป (สูงสุด %d ครั้ง/นาที) กรุณารอสักครู่แล้วลองใหม่", assistantMaxPerMinute),
			shouldAlert:  shouldAlert,
			alertReason:  fmt.Sprintf("ตรวจพบการยิงแชท AI ถี่ผิดปกติจากผู้ใช้ #%d (%d ครั้งใน 1 นาที) ระบบบล็อกชั่วคราวแล้ว", userID, hitsLastMin),
			alertDedupe:  dedupe,
			remainingDay: assistantMaxDailyGlobal - g.dailyCount,
		}
	}

	// Record allowed hit.
	kept = append(kept, now)
	g.userHits[userID] = kept
	g.dailyCount++

	res := assistantGuardResult{
		allowed:      true,
		remainingDay: assistantMaxDailyGlobal - g.dailyCount,
	}

	if len(kept) >= assistantMaxPerFiveMinAlert {
		dedupe := fmt.Sprintf("assistant:spike:%d:%s", userID, hourKey)
		if !g.alertedWindow[dedupe] {
			g.alertedWindow[dedupe] = true
			res.shouldAlert = true
			res.alertReason = fmt.Sprintf("มีการเรียกแชท AI สูงผิดปกติจากผู้ใช้ #%d (%d ครั้งใน 5 นาที)", userID, len(kept))
			res.alertDedupe = dedupe
		}
	}
	return res
}

func validateAndTrimAssistantInput(req *assistantChatRequest) (string, string) {
	if len(req.Messages) > assistantMaxMessages {
		req.Messages = req.Messages[len(req.Messages)-assistantMaxMessages:]
	}
	totalRunes := 0
	for _, msg := range req.Messages {
		n := utf8.RuneCountInString(msg.Text)
		if n > assistantMaxMsgRunes {
			return "message_too_long", fmt.Sprintf("ข้อความยาวเกินกำหนด (สูงสุด %d ตัวอักษรต่อข้อความ)", assistantMaxMsgRunes)
		}
		totalRunes += n
	}
	if totalRunes > assistantMaxTotalRunes {
		return "context_too_long", fmt.Sprintf("ประวัติสนทนารวมยาวเกินกำหนด (สูงสุด %d ตัวอักษร) กรุณาเปิดแชทใหม่", assistantMaxTotalRunes)
	}
	if req.Audio != nil && len(req.Audio.DataBase64) > assistantMaxMediaB64Len {
		return "audio_too_large", "ไฟล์เสียงใหญ่เกินกำหนด (สูงสุดประมาณ 5 MB)"
	}
	if req.Image != nil && len(req.Image.DataBase64) > assistantMaxMediaB64Len {
		return "image_too_large", "ไฟล์รูปภาพใหญ่เกินกำหนด (สูงสุดประมาณ 5 MB)"
	}
	return "", ""
}

// Package-level guard shared across requests for this server process.
var globalAssistantGuard = newAssistantGuard()

func (s *Server) enforceAssistantGuard(w http.ResponseWriter, r *http.Request, userID int64, req *assistantChatRequest) bool {
	if code, msg := validateAndTrimAssistantInput(req); code != "" {
		writeError(w, http.StatusBadRequest, code, msg)
		return false
	}
	res := globalAssistantGuard.check(userID, time.Now(), s.sales.loc)
	if res.shouldAlert {
		go func(reason, dedupe string) {
			ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
			defer cancel()
			_ = s.createNotification(ctx, notificationInput{
				Type:      "system",
				Severity:  "danger",
				Title:     "แจ้งเตือนความปลอดภัย: การเรียกแชท AI ผิดปกติ",
				Body:      reason,
				Href:      "/settings?tab=assistant",
				DedupeKey: dedupe,
			})
		}(res.alertReason, res.alertDedupe)
	}
	if !res.allowed {
		w.Header().Set("Retry-After", "60")
		writeError(w, http.StatusTooManyRequests, res.code, res.message)
		return false
	}
	return true
}
