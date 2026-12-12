package httpserver

import (
	"testing"

	"github.com/raka-gadget/raka-dashboard/backend/internal/notify"
)

func TestParseTelegramCommand(t *testing.T) {
	cases := []struct {
		name         string
		text         string
		wantCommand  string
		wantArgument string
	}{
		{name: "today", text: "/today", wantCommand: "/today"},
		{name: "order with argument", text: "/order ORD-20261210-0001", wantCommand: "/order", wantArgument: "ORD-20261210-0001"},
		{name: "order without argument", text: "/order", wantCommand: "/order"},
		{name: "bot suffix", text: "/help@RakaBot", wantCommand: "/help"},
		{name: "surrounding spaces", text: "  /order   ORD-1  ", wantCommand: "/order", wantArgument: "ORD-1"},
		{name: "extra words", text: "/order ORD-1 extra", wantCommand: "/order", wantArgument: "ORD-1"},
		{name: "plain text", text: "hello", wantCommand: "hello"},
		{name: "empty", text: "   ", wantCommand: ""},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			command, argument := parseTelegramCommand(tc.text)
			if command != tc.wantCommand || argument != tc.wantArgument {
				t.Fatalf("parseTelegramCommand(%q) = (%q, %q), want (%q, %q)",
					tc.text, command, argument, tc.wantCommand, tc.wantArgument)
			}
		})
	}
}

func TestSecretsEqual(t *testing.T) {
	if !secretsEqual("s3cret", "s3cret") {
		t.Fatal("matching secrets should compare equal")
	}
	if secretsEqual("s3cret", "wrong") {
		t.Fatal("different secrets must not compare equal")
	}
	if secretsEqual("short", "much-longer-secret") {
		t.Fatal("different-length secrets must not compare equal")
	}
	if secretsEqual("", "") {
		t.Fatal("an empty expected secret must never match")
	}
}

func TestParseChatID(t *testing.T) {
	if id, ok := parseChatID(" 42 "); !ok || id != 42 {
		t.Fatalf("parseChatID(42) = (%d, %v)", id, ok)
	}
	if id, ok := parseChatID("-1001234567890"); !ok || id != -1001234567890 {
		t.Fatalf("parseChatID(group) = (%d, %v)", id, ok)
	}
	if _, ok := parseChatID(""); ok {
		t.Fatal("empty chat id should not parse")
	}
	if _, ok := parseChatID("not-a-number"); ok {
		t.Fatal("non-numeric chat id should not parse")
	}
}

// TestOrderNoticeFromCommittedOrder builds the outbound message from a fake
// committed order, without touching the database or the Telegram API.
func TestOrderNoticeFromCommittedOrder(t *testing.T) {
	ptr := func(value string) *string { return &value }
	phone := "0812345678"

	order := &orderDetail{
		orderSummary: orderSummary{
			ID:                   221,
			OrderNo:              "ORD-20261210-0001",
			CustomerName:         "Anuwat JL",
			RevenueSatang:        190000,
			PaidSatang:           190000,
			QtyTotal:             1,
			PaymentMethodLabel:   ptr("KBank"),
			DeliveryChannelLabel: ptr("พัสดุ (EMS/Flash/SPX)"),
		},
	}

	got := notify.FormatOrderNotice(orderNoticeFromDetail(order, &phone))
	want := "🛒 ออเดอร์ใหม่ ORD-20261210-0001\n" +
		"ลูกค้า: Anuwat JL · 0812345678\n" +
		"ยอด: ฿1,900 · ชำระ: KBank ฿1,900\n" +
		"ส่ง: พัสดุ (EMS/Flash/SPX) · 1 ชิ้น\n" +
		"เปิด: /orders/221"
	if got != want {
		t.Fatalf("message mismatch\n got:\n%s\nwant:\n%s", got, want)
	}
}
