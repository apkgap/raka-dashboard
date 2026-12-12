package notify

import (
	"strconv"
	"strings"
)

// EscapeHTML escapes the three characters Telegram's HTML parse mode treats as
// markup. Everything user-controlled must pass through here before it is put in
// a message, otherwise a customer name could break the message or inject a tag.
func EscapeHTML(value string) string {
	replacer := strings.NewReplacer(
		"&", "&amp;",
		"<", "&lt;",
		">", "&gt;",
	)
	return replacer.Replace(value)
}

// FormatBaht renders satang as Thai baht with thousands separators. A whole
// baht amount has no decimals (฿1,900); a fractional amount keeps two (฿12.34).
func FormatBaht(satang int64) string {
	sign := ""
	if satang < 0 {
		sign = "-"
		satang = -satang
	}

	whole := satang / 100
	fraction := satang % 100
	if fraction == 0 {
		return sign + "฿" + groupThousands(whole)
	}

	digits := strconv.FormatInt(fraction, 10)
	if len(digits) == 1 {
		digits = "0" + digits
	}
	return sign + "฿" + groupThousands(whole) + "." + digits
}

// groupThousands inserts a comma every three digits.
func groupThousands(value int64) string {
	digits := strconv.FormatInt(value, 10)
	if len(digits) <= 3 {
		return digits
	}

	var builder strings.Builder
	first := len(digits) % 3
	if first == 0 {
		first = 3
	}
	builder.WriteString(digits[:first])
	for i := first; i < len(digits); i += 3 {
		builder.WriteByte(',')
		builder.WriteString(digits[i : i+3])
	}
	return builder.String()
}

// OrderNotice is the outbound facts needed by the new-order message. It is a
// plain value so the formatting can be tested without a database or the API.
type OrderNotice struct {
	OrderID       int64
	OrderNo       string
	CustomerName  string
	Phone         string
	TotalSatang   int64
	PaymentLabel  string
	PaidSatang    int64
	DeliveryLabel string
	Qty           int64
}

// FormatOrderNotice builds the new-order message the operator receives. The
// layout is pinned by docs/api-contract.md, section "Telegram bot for orders".
func FormatOrderNotice(notice OrderNotice) string {
	var builder strings.Builder

	builder.WriteString("🛒 ออเดอร์ใหม่ ")
	builder.WriteString(EscapeHTML(notice.OrderNo))

	builder.WriteString("\nลูกค้า: ")
	builder.WriteString(EscapeHTML(notice.CustomerName))
	if phone := strings.TrimSpace(notice.Phone); phone != "" {
		builder.WriteString(" · ")
		builder.WriteString(EscapeHTML(phone))
	}

	builder.WriteString("\nยอด: ")
	builder.WriteString(FormatBaht(notice.TotalSatang))
	builder.WriteString(" · ชำระ: ")
	if notice.PaidSatang > 0 {
		if label := strings.TrimSpace(notice.PaymentLabel); label != "" {
			builder.WriteString(EscapeHTML(label))
			builder.WriteString(" ")
		}
		builder.WriteString(FormatBaht(notice.PaidSatang))
	} else {
		builder.WriteString("ยังไม่ชำระ")
	}

	builder.WriteString("\nส่ง: ")
	if label := strings.TrimSpace(notice.DeliveryLabel); label != "" {
		builder.WriteString(EscapeHTML(label))
	} else {
		builder.WriteString("ไม่ระบุ")
	}
	builder.WriteString(" · ")
	builder.WriteString(strconv.FormatInt(notice.Qty, 10))
	builder.WriteString(" ชิ้น")

	builder.WriteString("\nเปิด: /orders/")
	builder.WriteString(strconv.FormatInt(notice.OrderID, 10))

	return builder.String()
}
