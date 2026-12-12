package notify

import "testing"

func TestEscapeHTML(t *testing.T) {
	cases := []struct {
		name  string
		input string
		want  string
	}{
		{name: "ampersand first", input: "a & b", want: "a &amp; b"},
		{name: "tags", input: `<b>bold</b>`, want: "&lt;b&gt;bold&lt;/b&gt;"},
		{name: "entity input is not double decoded", input: "&lt;", want: "&amp;lt;"},
		{name: "plain text", input: "Anuwat JL", want: "Anuwat JL"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := EscapeHTML(tc.input); got != tc.want {
				t.Fatalf("EscapeHTML(%q) = %q, want %q", tc.input, got, tc.want)
			}
		})
	}
}

func TestFormatBaht(t *testing.T) {
	cases := []struct {
		satang int64
		want   string
	}{
		{satang: 0, want: "฿0"},
		{satang: 190000, want: "฿1,900"},
		{satang: 1234, want: "฿12.34"},
		{satang: 1205, want: "฿12.05"},
		{satang: 123456789, want: "฿1,234,567.89"},
		{satang: -190000, want: "-฿1,900"},
	}
	for _, tc := range cases {
		if got := FormatBaht(tc.satang); got != tc.want {
			t.Errorf("FormatBaht(%d) = %q, want %q", tc.satang, got, tc.want)
		}
	}
}

// TestFormatOrderNoticeMatchesContract pins the exact message in
// docs/api-contract.md, section "Telegram bot for orders".
func TestFormatOrderNoticeMatchesContract(t *testing.T) {
	got := FormatOrderNotice(OrderNotice{
		OrderID:       221,
		OrderNo:       "ORD-20261210-0001",
		CustomerName:  "Anuwat JL",
		Phone:         "0812345678",
		TotalSatang:   190000,
		PaymentLabel:  "KBank",
		PaidSatang:    190000,
		DeliveryLabel: "พัสดุ (EMS/Flash/SPX)",
		Qty:           1,
	})

	want := "🛒 ออเดอร์ใหม่ ORD-20261210-0001\n" +
		"ลูกค้า: Anuwat JL · 0812345678\n" +
		"ยอด: ฿1,900 · ชำระ: KBank ฿1,900\n" +
		"ส่ง: พัสดุ (EMS/Flash/SPX) · 1 ชิ้น\n" +
		"เปิด: /orders/221"
	if got != want {
		t.Fatalf("message mismatch\n got:\n%s\nwant:\n%s", got, want)
	}
}

func TestFormatOrderNoticeEscapesAndHandlesMissingFields(t *testing.T) {
	got := FormatOrderNotice(OrderNotice{
		OrderID:      7,
		OrderNo:      "ORD-<1>",
		CustomerName: "Ann & <Co>",
		TotalSatang:  50000,
	})

	want := "🛒 ออเดอร์ใหม่ ORD-&lt;1&gt;\n" +
		"ลูกค้า: Ann &amp; &lt;Co&gt;\n" +
		"ยอด: ฿500 · ชำระ: ยังไม่ชำระ\n" +
		"ส่ง: ไม่ระบุ · 0 ชิ้น\n" +
		"เปิด: /orders/7"
	if got != want {
		t.Fatalf("message mismatch\n got:\n%s\nwant:\n%s", got, want)
	}
}
