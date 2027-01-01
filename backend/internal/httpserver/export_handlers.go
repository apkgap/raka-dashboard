package httpserver

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
)

const exportMaxLimit = 10000

func (s *Server) handleExport(w http.ResponseWriter, r *http.Request) {
	module := strings.ToLower(strings.TrimSpace(chi.URLParam(r, "module")))
	format := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("format")))
	if format == "" {
		format = "xlsx"
	}
	if format != "xlsx" && format != "json" {
		writeError(w, http.StatusBadRequest, "invalid_format", "format must be xlsx or json")
		return
	}

	user, ok := auth.UserFromContext(r.Context())
	marginVisible := ok && user.Role == "owner"

	now := time.Now().In(s.sales.loc).Format("2006-01-02 15:04:05")
	ctx := r.Context()

	var (
		wb  exportWorkbook
		err error
	)

	switch module {
	case "orders":
		wb, err = s.buildOrdersExport(ctx, r, marginVisible, now)
	case "customers":
		wb, err = s.buildCustomersExport(ctx, r, marginVisible, now)
	case "membership":
		wb, err = s.buildMembershipExport(ctx, marginVisible, now)
	case "products":
		wb, err = s.buildProductsExport(ctx, r, marginVisible, now)
	case "payments":
		wb, err = s.buildPaymentsExport(ctx, r, marginVisible, now)
	case "dispositions":
		wb, err = s.buildDispositionsExport(ctx, r, marginVisible, now)
	case "reports-overview":
		wb, err = s.buildReportsOverviewExport(ctx, r, marginVisible, now)
	case "reports-sales":
		wb, err = s.buildReportsSalesExport(ctx, r, marginVisible, now)
	case "reports-products":
		wb, err = s.buildReportsProductsExport(ctx, r, marginVisible, now)
	case "reports-customers":
		wb, err = s.buildReportsCustomersExport(ctx, r, marginVisible, now)
	case "reports-channels":
		wb, err = s.buildReportsChannelsExport(ctx, r, marginVisible, now)
	case "all":
		wb, err = s.buildAllExport(ctx, r, marginVisible, now)
	case "custom":
		wb, err = s.buildCustomExport(ctx, r, marginVisible, now)
	default:
		writeError(w, http.StatusBadRequest, "invalid_module", "unknown export module: "+module)
		return
	}

	if err != nil {
		if reqErr, isReq := err.(*requestError); isReq {
			writeError(w, http.StatusBadRequest, reqErr.code, reqErr.message)
			return
		}
		writeError(w, http.StatusInternalServerError, "export_error", err.Error())
		return
	}

	writeExportResponse(w, format, wb)
}

func formatWindowLabel(r dateRange) string {
	if r.from == nil && r.to == nil {
		return "ตลอดกาล"
	}
	parts := make([]string, 0, 2)
	if r.from != nil {
		parts = append(parts, thaiShortDay(r.from.Format("2006-01-02")))
	}
	if r.to != nil {
		parts = append(parts, thaiShortDay(r.to.Format("2006-01-02")))
	}
	return strings.Join(parts, " – ")
}

func (s *Server) buildOrdersExport(ctx context.Context, r *http.Request, marginVisible bool, now string) (exportWorkbook, error) {
	params, reqErr := parseOrderListParams(r, s.sales.loc)
	if reqErr != nil {
		return exportWorkbook{}, reqErr
	}
	params.page = 1
	params.limit = exportMaxLimit

	page, err := s.sales.Orders(ctx, params)
	if err != nil {
		return exportWorkbook{}, err
	}
	items := page.Items

	filters := map[string]string{
		"ช่วงวันที่":       formatWindowLabel(params.window),
		"คำค้นหา":          params.query,
		"สถานะ":            params.status,
		"เกรดราคา":         params.priceGrade,
		"เกรดการคุย":       params.talkGrade,
		"เกรดความเร่งด่วน": params.urgencyGrade,
		"ช่องทางส่ง":       params.channel,
		"แหล่งที่มา":       params.source,
	}

	orderCols := []exportColumn{
		{Header: "เลขออเดอร์", Key: "order_no", Kind: colText, Width: 20},
		{Header: "วันที่ขาย", Key: "sale_day", Kind: colText, Width: 15},
		{Header: "ลูกค้า", Key: "customer_name", Kind: colText, Width: 22},
		{Header: "ชื่อแชท", Key: "chat_name", Kind: colText, Width: 20},
		{Header: "เกรดรวม", Key: "overall_grade", Kind: colText, Width: 10},
		{Header: "เกรดราคา", Key: "price_grade_code", Kind: colText, Width: 10},
		{Header: "เกรดคุย", Key: "talk_grade_code", Kind: colText, Width: 10},
		{Header: "เกรดเร่งด่วน", Key: "urgency_grade_code", Kind: colText, Width: 12},
		{Header: "ช่องทางส่ง", Key: "delivery_channel", Kind: colText, Width: 20},
		{Header: "แหล่งที่มา", Key: "source", Kind: colText, Width: 18},
		{Header: "วิธีชำระ", Key: "payment_method", Kind: colText, Width: 16},
		{Header: "จำนวนชิ้น", Key: "qty_total", Kind: colInt, Width: 12},
		{Header: "ยอดขาย (บาท)", Key: "revenue_baht", Kind: colBaht, Width: 15},
		{Header: "ชำระแล้ว (บาท)", Key: "paid_baht", Kind: colBaht, Width: 15},
	}
	if marginVisible {
		orderCols = append(orderCols,
			exportColumn{Header: "ต้นทุน (บาท)", Key: "cost_baht", Kind: colBaht, Width: 15},
			exportColumn{Header: "กำไร (บาท)", Key: "profit_baht", Kind: colBaht, Width: 15},
		)
	}
	orderCols = append(orderCols,
		exportColumn{Header: "สถานะออเดอร์", Key: "status", Kind: colText, Width: 14},
		exportColumn{Header: "สถานะชำระเงิน", Key: "payment_status", Kind: colText, Width: 15},
	)

	var (
		sumQty, sumRev, sumPaid, sumCost, sumProfit int64
		orderRows                                   = make([][]any, 0, len(items))
		orderIDs                                    = make([]int64, 0, len(items))
	)
	for _, o := range items {
		orderIDs = append(orderIDs, o.ID)
		sumQty += o.QtyTotal
		sumRev += o.RevenueSatang
		sumPaid += o.PaidSatang
		sumCost += o.CostSatang
		sumProfit += o.ProfitSatang

		row := []any{
			o.OrderNo,
			thaiShortDay(derefStr(o.SaleDay)),
			o.CustomerName,
			derefStr(o.ChatName),
			derefStr(o.OverallGrade),
			derefStr(o.PriceGradeCode),
			derefStr(o.TalkGradeCode),
			derefStr(o.UrgencyGradeCode),
			derefStr(o.DeliveryChannelLabel),
			derefStr(o.SourceLabel),
			derefStr(o.PaymentMethodLabel),
			o.QtyTotal,
			satangToBaht(o.RevenueSatang),
			satangToBaht(o.PaidSatang),
		}
		if marginVisible {
			row = append(row, satangToBaht(o.CostSatang), satangToBaht(o.ProfitSatang))
		}
		row = append(row, orderStatusTH(o.Status), paymentStatusTH(o.PaymentStatus))
		orderRows = append(orderRows, row)
	}

	totalsRow := []any{"รวมทั้งหมด", fmt.Sprintf("%d ออเดอร์", len(items)), "", "", "", "", "", "", "", "", "", sumQty, satangToBaht(sumRev), satangToBaht(sumPaid)}
	if marginVisible {
		totalsRow = append(totalsRow, satangToBaht(sumCost), satangToBaht(sumProfit))
	}
	totalsRow = append(totalsRow, "", "")

	// Line items sheet for every exported order.
	itemCols := []exportColumn{
		{Header: "เลขออเดอร์", Key: "order_no", Kind: colText, Width: 20},
		{Header: "วันที่ขาย", Key: "sale_day", Kind: colText, Width: 15},
		{Header: "ลูกค้า", Key: "customer_name", Kind: colText, Width: 22},
		{Header: "สินค้า", Key: "product_name", Kind: colText, Width: 30},
		{Header: "SKU", Key: "sku", Kind: colText, Width: 16},
		{Header: "จำนวน", Key: "qty", Kind: colInt, Width: 10},
		{Header: "ราคาต่อหน่วย (บาท)", Key: "unit_price_baht", Kind: colBaht, Width: 17},
		{Header: "รวมราคาขาย (บาท)", Key: "line_price_baht", Kind: colBaht, Width: 17},
	}
	if marginVisible {
		itemCols = append(itemCols,
			exportColumn{Header: "ต้นทุนต่อหน่วย (บาท)", Key: "unit_cost_baht", Kind: colBaht, Width: 18},
			exportColumn{Header: "รวมต้นทุน (บาท)", Key: "line_cost_baht", Kind: colBaht, Width: 16},
		)
	}

	itemRows := make([][]any, 0)
	if len(orderIDs) > 0 {
		qRows, qErr := s.sales.pool.Query(ctx, `
			SELECT o.order_no, to_char(o.sale_date AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD'),
			       c.name, oi.name_snapshot, COALESCE(oi.sku_snapshot, ''), oi.qty,
			       oi.unit_price_satang, oi.line_price_satang, oi.unit_cost_satang, oi.line_cost_satang
			FROM order_items oi
			JOIN orders o ON o.id = oi.order_id
			JOIN customers c ON c.id = o.customer_id
			WHERE oi.order_id = ANY($1)
			ORDER BY o.sale_date DESC, oi.id ASC`, orderIDs)
		if qErr == nil {
			defer qRows.Close()
			for qRows.Next() {
				var orderNo, saleDay, custName, prodName, sku string
				var qty int32
				var unitP, lineP, unitC, lineC int64
				if sErr := qRows.Scan(&orderNo, &saleDay, &custName, &prodName, &sku, &qty, &unitP, &lineP, &unitC, &lineC); sErr != nil {
					continue
				}
				ir := []any{orderNo, thaiShortDay(saleDay), custName, prodName, sku, qty, satangToBaht(unitP), satangToBaht(lineP)}
				if marginVisible {
					ir = append(ir, satangToBaht(unitC), satangToBaht(lineC))
				}
				itemRows = append(itemRows, ir)
			}
		}
	}

	monthlyPoints, _ := s.sales.ReportMonthly(ctx, params.window)
	monthlySheet := buildMonthlySheet(monthlyPoints, marginVisible)

	totals := map[string]any{
		"orders_count": len(items),
		"qty_total":    sumQty,
		"revenue_baht": satangToBaht(sumRev),
		"paid_baht":    satangToBaht(sumPaid),
	}
	if marginVisible {
		totals["cost_baht"] = satangToBaht(sumCost)
		totals["profit_baht"] = satangToBaht(sumProfit)
	}

	wb := exportWorkbook{
		Module:        "orders",
		Title:         "รายงานออเดอร์และรายการสินค้า",
		ExportedAt:    now,
		MarginVisible: marginVisible,
		Filters:       filters,
		Totals:        totals,
	}
	extra := [][]any{
		{"จำนวนออเดอร์", len(items)},
		{"จำนวนชิ้นรวม", sumQty},
		{"ยอดขายรวม (บาท)", satangToBaht(sumRev)},
		{"ชำระแล้วรวม (บาท)", satangToBaht(sumPaid)},
	}
	if marginVisible {
		extra = append(extra, []any{"ต้นทุนรวม (บาท)", satangToBaht(sumCost)}, []any{"กำไรรวม (บาท)", satangToBaht(sumProfit)})
	}
	wb.Sheets = []exportSheet{
		buildSummarySheet(wb, extra...),
		{Name: "ออเดอร์", Columns: orderCols, Rows: orderRows, Totals: totalsRow},
		{Name: "รายการสินค้า", Columns: itemCols, Rows: itemRows},
		monthlySheet,
	}
	return wb, nil
}

func (s *Server) buildCustomersExport(ctx context.Context, r *http.Request, marginVisible bool, now string) (exportWorkbook, error) {
	params, reqErr := parseCustomerListParams(r)
	if reqErr != nil {
		return exportWorkbook{}, reqErr
	}
	params.page = 1
	params.limit = exportMaxLimit

	page, err := s.sales.Customers(ctx, params)
	if err != nil {
		return exportWorkbook{}, err
	}
	items := page.Items

	cols := []exportColumn{
		{Header: "ชื่อลูกค้า", Key: "name", Kind: colText, Width: 24},
		{Header: "เบอร์โทร", Key: "phone", Kind: colText, Width: 15},
		{Header: "สถานะยืนยัน", Key: "flag", Kind: colText, Width: 14},
		{Header: "ประเภทลูกค้า", Key: "customer_type", Kind: colText, Width: 16},
		{Header: "เกรดรวม", Key: "overall_grade", Kind: colText, Width: 10},
		{Header: "เกรดราคา", Key: "price_grade", Kind: colText, Width: 10},
		{Header: "เกรดคุย", Key: "talk_grade", Kind: colText, Width: 10},
		{Header: "เกรดเร่งด่วน", Key: "urgency_grade", Kind: colText, Width: 12},
		{Header: "ช่องทางที่ชอบ", Key: "preferred_channel", Kind: colText, Width: 18},
		{Header: "จำนวนออเดอร์", Key: "orders_count", Kind: colInt, Width: 13},
		{Header: "ยอดซื้อรวม (บาท)", Key: "revenue_baht", Kind: colBaht, Width: 17},
		{Header: "ซื้อล่าสุด", Key: "last_purchase_on", Kind: colText, Width: 15},
	}

	var sumOrders, sumRev int64
	rows := make([][]any, 0, len(items))
	for _, c := range items {
		sumOrders += c.OrdersCount
		sumRev += c.RevenueSatang
		flagLabel := "ยังไม่ยืนยัน"
		switch c.Flag {
		case "verified":
			flagLabel = "ยืนยันแล้ว"
		case "suspicious":
			flagLabel = "น่าสงสัย"
		case "scammer":
			flagLabel = "หลอกลวง"
		}
		rows = append(rows, []any{
			c.Name,
			derefStr(c.Phone),
			flagLabel,
			derefStr(c.CustomerTypeLabel),
			derefStr(c.OverallGrade),
			derefStr(c.PriceGradeCode),
			derefStr(c.TalkGradeCode),
			derefStr(c.UrgencyGradeCode),
			derefStr(c.PreferredChannelLabel),
			c.OrdersCount,
			satangToBaht(c.RevenueSatang),
			thaiShortDay(derefStr(c.LastPurchaseOn)),
		})
	}

	wb := exportWorkbook{
		Module:        "customers",
		Title:         "รายชื่อลูกค้าและเกรด",
		ExportedAt:    now,
		MarginVisible: marginVisible,
		Filters: map[string]string{
			"คำค้นหา":          params.query,
			"เกรดราคา":         params.priceGrade,
			"เกรดการคุย":       params.talkGrade,
			"เกรดความเร่งด่วน": params.urgencyGrade,
			"ประเภทลูกค้า":     params.customerType,
			"ช่องทางที่ชอบ":    params.channel,
		},
		Totals: map[string]any{
			"customers_count": len(items),
			"orders_count":    sumOrders,
			"revenue_baht":    satangToBaht(sumRev),
		},
	}
	wb.Sheets = []exportSheet{
		buildSummarySheet(wb,
			[]any{"จำนวนลูกค้า", len(items)},
			[]any{"ออเดอร์รวม", sumOrders},
			[]any{"ยอดซื้อรวม (บาท)", satangToBaht(sumRev)},
		),
		{
			Name:    "ลูกค้า",
			Columns: cols,
			Rows:    rows,
			Totals:  []any{"รวมทั้งหมด", fmt.Sprintf("%d ราย", len(items)), "", "", "", "", "", "", "", sumOrders, satangToBaht(sumRev), ""},
		},
	}
	return wb, nil
}

func (s *Server) buildMembershipExport(ctx context.Context, marginVisible bool, now string) (exportWorkbook, error) {
	payload, err := s.sales.ReportCustomerMembership(ctx)
	if err != nil {
		return exportWorkbook{}, err
	}

	tierRows := make([][]any, 0, len(payload.Tiers))
	for _, t := range payload.Tiers {
		tierRows = append(tierRows, []any{t.Label, t.CustomersCount, t.OrdersCount, satangToBaht(t.RevenueSatang)})
	}

	freqRows := make([][]any, 0, len(payload.Frequency))
	for _, f := range payload.Frequency {
		freqRows = append(freqRows, []any{f.Label, f.CustomersCount, satangToBaht(f.RevenueSatang)})
	}

	brandRows := make([][]any, 0, len(payload.Brands))
	for _, b := range payload.Brands {
		brandRows = append(brandRows, []any{b.Brand, b.CustomersCount, b.OrdersCount, satangToBaht(b.RevenueSatang)})
	}

	custRows := make([][]any, 0, len(payload.Customers))
	var sumOrders, sumRev, sumDue int64
	for _, c := range payload.Customers {
		sumOrders += c.OrdersCount
		sumRev += c.RevenueSatang
		sumDue += c.DueSatang
		custRows = append(custRows, []any{
			c.Name, c.TierLabel, c.Score, c.Segment, c.TopCategory, c.TopBrand,
			c.OrdersCount, satangToBaht(c.RevenueSatang), satangToBaht(c.DueSatang),
			thaiShortDay(c.LastOrderDay), c.NearUpgradeTier, satangToBaht(c.NearUpgradeGapSatang),
		})
	}

	wb := exportWorkbook{
		Module:        "membership",
		Title:         "ประเมินสมาชิกลูกค้าและคะแนน",
		ExportedAt:    now,
		MarginVisible: marginVisible,
		Filters:       map[string]string{"ช่วงข้อมูล": "ตลอดกาล"},
		Totals: map[string]any{
			"total_customers":     payload.TotalCustomers,
			"buyers_count":        payload.BuyersCount,
			"repeat_buyers_count": payload.RepeatBuyersCount,
			"repeat_rate_percent": payload.RepeatRatePercent,
			"revenue_baht":        satangToBaht(sumRev),
			"due_baht":            satangToBaht(sumDue),
		},
	}
	wb.Sheets = []exportSheet{
		buildSummarySheet(wb,
			[]any{"ลูกค้าทั้งหมด", payload.TotalCustomers},
			[]any{"ซื้อจริง (คน)", payload.BuyersCount},
			[]any{"ขาประจำ (คน)", payload.RepeatBuyersCount},
			[]any{"อัตราซื้อซ้ำ (%)", payload.RepeatRatePercent},
			[]any{"ยอดซื้อรวม (บาท)", satangToBaht(sumRev)},
			[]any{"ยอดค้างชำระรวม (บาท)", satangToBaht(sumDue)},
		),
		{
			Name: "ระดับสมาชิก",
			Columns: []exportColumn{
				{Header: "ระดับ", Key: "tier", Kind: colText, Width: 16},
				{Header: "จำนวนลูกค้า", Key: "customers_count", Kind: colInt, Width: 14},
				{Header: "จำนวนออเดอร์", Key: "orders_count", Kind: colInt, Width: 14},
				{Header: "รายได้รวม (บาท)", Key: "revenue_baht", Kind: colBaht, Width: 18},
			},
			Rows: tierRows,
		},
		{
			Name: "ความถี่การซื้อ",
			Columns: []exportColumn{
				{Header: "จำนวนครั้งที่ซื้อ", Key: "bucket", Kind: colText, Width: 18},
				{Header: "จำนวนลูกค้า", Key: "customers_count", Kind: colInt, Width: 14},
				{Header: "รายได้รวม (บาท)", Key: "revenue_baht", Kind: colBaht, Width: 18},
			},
			Rows: freqRows,
		},
		{
			Name: "แบรนด์ยอดนิยม",
			Columns: []exportColumn{
				{Header: "แบรนด์", Key: "brand", Kind: colText, Width: 20},
				{Header: "จำนวนลูกค้า", Key: "customers_count", Kind: colInt, Width: 14},
				{Header: "จำนวนออเดอร์", Key: "orders_count", Kind: colInt, Width: 14},
				{Header: "รายได้รวม (บาท)", Key: "revenue_baht", Kind: colBaht, Width: 18},
			},
			Rows: brandRows,
		},
		{
			Name: "รายชื่อและคะแนน",
			Columns: []exportColumn{
				{Header: "ลูกค้า", Key: "name", Kind: colText, Width: 24},
				{Header: "ระดับ", Key: "tier", Kind: colText, Width: 12},
				{Header: "คะแนน", Key: "score", Kind: colInt, Width: 10},
				{Header: "กลุ่ม", Key: "segment", Kind: colText, Width: 20},
				{Header: "หมวดหลัก", Key: "top_category", Kind: colText, Width: 15},
				{Header: "แบรนด์หลัก", Key: "top_brand", Kind: colText, Width: 15},
				{Header: "ออเดอร์", Key: "orders_count", Kind: colInt, Width: 10},
				{Header: "ยอดซื้อรวม (บาท)", Key: "revenue_baht", Kind: colBaht, Width: 16},
				{Header: "ค้างชำระ (บาท)", Key: "due_baht", Kind: colBaht, Width: 15},
				{Header: "ซื้อล่าสุด", Key: "last_order_day", Kind: colText, Width: 14},
				{Header: "ใกล้ขึ้นระดับ", Key: "near_upgrade_tier", Kind: colText, Width: 14},
				{Header: "ขาดอีก (บาท)", Key: "near_upgrade_gap_baht", Kind: colBaht, Width: 14},
			},
			Rows:   custRows,
			Totals: []any{"รวมทั้งหมด", fmt.Sprintf("%d ราย", len(payload.Customers)), "", "", "", "", sumOrders, satangToBaht(sumRev), satangToBaht(sumDue), "", "", ""},
		},
	}
	return wb, nil
}

func (s *Server) buildProductsExport(ctx context.Context, r *http.Request, marginVisible bool, now string) (exportWorkbook, error) {
	params, reqErr := parseProductListParams(r)
	if reqErr != nil {
		return exportWorkbook{}, reqErr
	}
	params.page = 1
	params.limit = exportMaxLimit

	page, err := s.products.Products(ctx, params)
	if err != nil {
		return exportWorkbook{}, err
	}
	items := page.Items

	cols := []exportColumn{
		{Header: "ชื่อสินค้า", Key: "name", Kind: colText, Width: 30},
		{Header: "SKU", Key: "sku", Kind: colText, Width: 18},
		{Header: "แบรนด์", Key: "brand", Kind: colText, Width: 14},
		{Header: "หมวดหมู่", Key: "category", Kind: colText, Width: 14},
		{Header: "สถานะ", Key: "status", Kind: colText, Width: 12},
		{Header: "ราคาตั้ง (บาท)", Key: "price_baht", Kind: colBaht, Width: 15},
	}
	if marginVisible {
		cols = append(cols,
			exportColumn{Header: "ต้นทุน (บาท)", Key: "cost_baht", Kind: colBaht, Width: 15},
			exportColumn{Header: "Margin (%)", Key: "margin_percent", Kind: colPercent, Width: 12},
		)
	}
	cols = append(cols,
		exportColumn{Header: "สต็อกคงเหลือ", Key: "stock_qty", Kind: colInt, Width: 14},
		exportColumn{Header: "ขายแล้ว (ชิ้น)", Key: "units_sold", Kind: colInt, Width: 14},
		exportColumn{Header: "ยอดขายรวม (บาท)", Key: "revenue_baht", Kind: colBaht, Width: 16},
		exportColumn{Header: "ขายล่าสุด", Key: "last_sold_on", Kind: colText, Width: 14},
	)

	var sumStock, sumSold, sumRev int64
	rows := make([][]any, 0, len(items))
	for _, p := range items {
		sumStock += int64(p.StockQty)
		sumSold += p.UnitsSold
		sumRev += p.RevenueSatang
		statusLabel := "เปิดขาย"
		if p.Status == "archived" {
			statusLabel = "เก็บถาวร"
		}
		row := []any{
			p.Name, derefStr(p.SKU), derefStr(p.Brand), derefStr(p.Category), statusLabel, satangToBaht(p.PriceSatang),
		}
		if marginVisible {
			row = append(row, satangToBaht(p.CostSatang), bpToPercent(p.MarginBP))
		}
		row = append(row, p.StockQty, p.UnitsSold, satangToBaht(p.RevenueSatang), thaiShortDay(derefStr(p.LastSoldOn)))
		rows = append(rows, row)
	}

	totalsRow := []any{"รวมทั้งหมด", fmt.Sprintf("%d รายการ", len(items)), "", "", "", ""}
	if marginVisible {
		totalsRow = append(totalsRow, "", "")
	}
	totalsRow = append(totalsRow, sumStock, sumSold, satangToBaht(sumRev), "")

	wb := exportWorkbook{
		Module:        "products",
		Title:         "รายการสินค้า ราคา ต้นทุน และสต็อก",
		ExportedAt:    now,
		MarginVisible: marginVisible,
		Filters: map[string]string{
			"คำค้นหา":  params.query,
			"สถานะ":    params.status,
			"หมวดหมู่": params.category,
			"แบรนด์":   params.brand,
			"สต็อก":    params.stock,
		},
		Totals: map[string]any{
			"products_count": len(items),
			"stock_total":    sumStock,
			"units_sold":     sumSold,
			"revenue_baht":   satangToBaht(sumRev),
		},
	}
	wb.Sheets = []exportSheet{
		buildSummarySheet(wb,
			[]any{"จำนวนสินค้า", len(items)},
			[]any{"สต็อกรวม (ชิ้น)", sumStock},
			[]any{"ขายแล้วรวม (ชิ้น)", sumSold},
			[]any{"ยอดขายรวม (บาท)", satangToBaht(sumRev)},
		),
		{Name: "สินค้า", Columns: cols, Rows: rows, Totals: totalsRow},
	}
	return wb, nil
}

func (s *Server) buildPaymentsExport(ctx context.Context, r *http.Request, marginVisible bool, now string) (exportWorkbook, error) {
	params, reqErr := parsePaymentListParams(r, s.sales.loc)
	if reqErr != nil {
		return exportWorkbook{}, reqErr
	}
	params.page = 1
	params.limit = exportMaxLimit

	page, err := s.sales.Payments(ctx, params)
	if err != nil {
		return exportWorkbook{}, err
	}
	items := page.Items
	summary, _ := s.sales.PaymentSummary(ctx, params.paymentFilter)

	rows := make([][]any, 0, len(items))
	var sumIn, sumOut int64
	for _, p := range items {
		dirLabel := "รับเข้า"
		if p.Direction == "out" {
			dirLabel = "จ่ายออก"
			sumOut += p.AmountSatang
		} else {
			sumIn += p.AmountSatang
		}
		rows = append(rows, []any{
			thaiShortDay(derefStr(p.PaidAt)),
			p.OrderNo,
			p.CustomerName,
			dirLabel,
			paymentMethodTH(p.Method),
			derefStr(p.PaymentMethodLabel),
			satangToBaht(p.AmountSatang),
			derefStr(p.Reference),
			derefStr(p.Note),
		})
	}

	methodRows := make([][]any, 0)
	if summary != nil {
		for _, m := range summary.ByMethod {
			methodRows = append(methodRows, []any{paymentMethodTH(m.Label), m.Count, satangToBaht(m.AmountSatang)})
		}
	}

	wb := exportWorkbook{
		Module:        "payments",
		Title:         "รายงานการรับชำระและคืนเงิน",
		ExportedAt:    now,
		MarginVisible: marginVisible,
		Filters: map[string]string{
			"ช่วงวันที่": formatWindowLabel(params.window),
			"ทิศทาง":     params.direction,
			"วิธีชำระ":   params.method,
		},
		Totals: map[string]any{
			"rows_count": len(items),
			"in_baht":    satangToBaht(sumIn),
			"out_baht":   satangToBaht(sumOut),
			"net_baht":   satangToBaht(sumIn - sumOut),
		},
	}
	wb.Sheets = []exportSheet{
		buildSummarySheet(wb,
			[]any{"จำนวนรายการ", len(items)},
			[]any{"รับเข้ารวม (บาท)", satangToBaht(sumIn)},
			[]any{"จ่ายออกรวม (บาท)", satangToBaht(sumOut)},
			[]any{"สุทธิ (บาท)", satangToBaht(sumIn - sumOut)},
		),
		{
			Name: "รับชำระ",
			Columns: []exportColumn{
				{Header: "วันที่ชำระ", Key: "paid_at", Kind: colText, Width: 15},
				{Header: "เลขออเดอร์", Key: "order_no", Kind: colText, Width: 20},
				{Header: "ลูกค้า", Key: "customer_name", Kind: colText, Width: 22},
				{Header: "ทิศทาง", Key: "direction", Kind: colText, Width: 12},
				{Header: "ประเภท", Key: "method", Kind: colText, Width: 14},
				{Header: "ช่องทาง/บัญชี", Key: "payment_method_label", Kind: colText, Width: 18},
				{Header: "จำนวนเงิน (บาท)", Key: "amount_baht", Kind: colBaht, Width: 16},
				{Header: "เลขอ้างอิง", Key: "reference", Kind: colText, Width: 18},
				{Header: "หมายเหตุ", Key: "note", Kind: colText, Width: 26},
			},
			Rows:   rows,
			Totals: []any{"รวมสุทธิ", fmt.Sprintf("%d รายการ", len(items)), "", "", "", "", satangToBaht(sumIn - sumOut), "", ""},
		},
		{
			Name: "สรุปตามวิธีชำระ",
			Columns: []exportColumn{
				{Header: "วิธีชำระ", Key: "label", Kind: colText, Width: 20},
				{Header: "จำนวนรายการ", Key: "count", Kind: colInt, Width: 14},
				{Header: "ยอดรวม (บาท)", Key: "amount_baht", Kind: colBaht, Width: 16},
			},
			Rows: methodRows,
		},
	}
	return wb, nil
}

func (s *Server) buildDispositionsExport(ctx context.Context, r *http.Request, marginVisible bool, now string) (exportWorkbook, error) {
	params, reqErr := parseDispositionListParams(r, s.sales.loc)
	if reqErr != nil {
		return exportWorkbook{}, reqErr
	}
	params.page = 1
	params.limit = exportMaxLimit

	page, err := s.sales.Dispositions(ctx, params)
	if err != nil {
		return exportWorkbook{}, err
	}
	items := page.Items

	rows := make([][]any, 0, len(items))
	var sumAmt int64
	for _, d := range items {
		dateStr := derefStr(d.PeriodText)
		if d.OccurredOn != nil && *d.OccurredOn != "" {
			dateStr = thaiShortDay(*d.OccurredOn)
		}
		var amt float64
		if d.AmountSatang != nil {
			amt = satangToBaht(*d.AmountSatang)
			sumAmt += *d.AmountSatang
		}
		rows = append(rows, []any{
			dateStr,
			d.RawChatName,
			derefStr(d.CustomerName),
			d.TypeLabel,
			d.Detail,
			amt,
		})
	}

	wb := exportWorkbook{
		Module:        "dispositions",
		Title:         "รายการแชทที่ไม่ปิดการขาย",
		ExportedAt:    now,
		MarginVisible: marginVisible,
		Filters: map[string]string{
			"ช่วงวันที่": formatWindowLabel(params.window),
			"ประเภท":     params.dispositionType,
		},
		Totals: map[string]any{
			"rows_count":  len(items),
			"amount_baht": satangToBaht(sumAmt),
		},
	}
	wb.Sheets = []exportSheet{
		buildSummarySheet(wb,
			[]any{"จำนวนรายการ", len(items)},
			[]any{"ยอดเงินที่เกี่ยวข้อง (บาท)", satangToBaht(sumAmt)},
		),
		{
			Name: "แชทไม่ปิดการขาย",
			Columns: []exportColumn{
				{Header: "วันที่/ช่วงเวลา", Key: "date", Kind: colText, Width: 18},
				{Header: "ชื่อแชท", Key: "raw_chat_name", Kind: colText, Width: 24},
				{Header: "ลูกค้า", Key: "customer_name", Kind: colText, Width: 22},
				{Header: "ประเภท", Key: "type_label", Kind: colText, Width: 20},
				{Header: "รายละเอียด", Key: "detail", Kind: colText, Width: 36},
				{Header: "จำนวนเงิน (บาท)", Key: "amount_baht", Kind: colBaht, Width: 16},
			},
			Rows:   rows,
			Totals: []any{"รวมทั้งหมด", fmt.Sprintf("%d รายการ", len(items)), "", "", "", satangToBaht(sumAmt)},
		},
	}
	return wb, nil
}

func buildMonthlySheet(points []monthlyPoint, marginVisible bool) exportSheet {
	cols := []exportColumn{
		{Header: "เดือน", Key: "month", Kind: colText, Width: 14},
		{Header: "ออเดอร์", Key: "orders_count", Kind: colInt, Width: 12},
		{Header: "จำนวนชิ้น", Key: "qty_total", Kind: colInt, Width: 12},
		{Header: "รายได้ (บาท)", Key: "revenue_baht", Kind: colBaht, Width: 16},
		{Header: "ชำระแล้ว (บาท)", Key: "paid_baht", Kind: colBaht, Width: 16},
	}
	if marginVisible {
		cols = append(cols,
			exportColumn{Header: "ต้นทุน (บาท)", Key: "cost_baht", Kind: colBaht, Width: 16},
			exportColumn{Header: "กำไร (บาท)", Key: "profit_baht", Kind: colBaht, Width: 16},
			exportColumn{Header: "Margin (%)", Key: "margin_percent", Kind: colPercent, Width: 12},
		)
	}
	var sumO, sumQ, sumR, sumP, sumC, sumPr int64
	rows := make([][]any, 0, len(points))
	for _, m := range points {
		sumO += m.OrdersCount
		sumQ += m.QtyTotal
		sumR += m.RevenueSatang
		sumP += m.PaidSatang
		sumC += m.CostSatang
		sumPr += m.ProfitSatang
		row := []any{m.Month, m.OrdersCount, m.QtyTotal, satangToBaht(m.RevenueSatang), satangToBaht(m.PaidSatang)}
		if marginVisible {
			row = append(row, satangToBaht(m.CostSatang), satangToBaht(m.ProfitSatang), bpToPercent(int64(m.MarginBP)))
		}
		rows = append(rows, row)
	}
	tot := []any{"รวมทั้งหมด", sumO, sumQ, satangToBaht(sumR), satangToBaht(sumP)}
	if marginVisible {
		tot = append(tot, satangToBaht(sumC), satangToBaht(sumPr), "")
	}
	return exportSheet{Name: "รายเดือน", Columns: cols, Rows: rows, Totals: tot}
}

func buildChannelsSheet(points []channelPoint) exportSheet {
	rows := make([][]any, 0, len(points))
	var sumO, sumR int64
	for _, c := range points {
		sumO += c.OrdersCount
		sumR += c.RevenueSatang
		rows = append(rows, []any{c.ChannelLabel, c.OrdersCount, satangToBaht(c.RevenueSatang)})
	}
	return exportSheet{
		Name: "ช่องทางส่ง",
		Columns: []exportColumn{
			{Header: "ช่องทางส่ง", Key: "channel_label", Kind: colText, Width: 24},
			{Header: "จำนวนออเดอร์", Key: "orders_count", Kind: colInt, Width: 14},
			{Header: "รายได้ (บาท)", Key: "revenue_baht", Kind: colBaht, Width: 16},
		},
		Rows:   rows,
		Totals: []any{"รวมทั้งหมด", sumO, satangToBaht(sumR)},
	}
}

func buildReportProductsSheet(points []productPoint, marginVisible bool) exportSheet {
	cols := []exportColumn{
		{Header: "หมวดหมู่", Key: "category", Kind: colText, Width: 16},
		{Header: "แบรนด์", Key: "brand", Kind: colText, Width: 18},
		{Header: "ออเดอร์", Key: "orders_count", Kind: colInt, Width: 12},
		{Header: "จำนวนชิ้น", Key: "qty_total", Kind: colInt, Width: 12},
		{Header: "รายได้ (บาท)", Key: "revenue_baht", Kind: colBaht, Width: 16},
	}
	if marginVisible {
		cols = append(cols,
			exportColumn{Header: "ต้นทุน (บาท)", Key: "cost_baht", Kind: colBaht, Width: 16},
			exportColumn{Header: "กำไร (บาท)", Key: "profit_baht", Kind: colBaht, Width: 16},
		)
	}
	var sumO, sumQ, sumR, sumC, sumP int64
	rows := make([][]any, 0, len(points))
	for _, p := range points {
		sumO += p.OrdersCount
		sumQ += p.QtyTotal
		sumR += p.RevenueSatang
		sumC += p.CostSatang
		sumP += p.ProfitSatang
		row := []any{p.Category, p.Brand, p.OrdersCount, p.QtyTotal, satangToBaht(p.RevenueSatang)}
		if marginVisible {
			row = append(row, satangToBaht(p.CostSatang), satangToBaht(p.ProfitSatang))
		}
		rows = append(rows, row)
	}
	tot := []any{"รวมทั้งหมด", "", sumO, sumQ, satangToBaht(sumR)}
	if marginVisible {
		tot = append(tot, satangToBaht(sumC), satangToBaht(sumP))
	}
	return exportSheet{Name: "ยอดขายตามหมวดและแบรนด์", Columns: cols, Rows: rows, Totals: tot}
}

func buildGradesSheet(points []gradePoint) exportSheet {
	rows := make([][]any, 0, len(points))
	for _, g := range points {
		rows = append(rows, []any{g.Dimension, g.GradeCode, g.GradeLabel, g.CustomersCount, satangToBaht(g.RevenueSatang)})
	}
	return exportSheet{
		Name: "เกรดลูกค้า",
		Columns: []exportColumn{
			{Header: "มิติ", Key: "dimension", Kind: colText, Width: 16},
			{Header: "รหัส", Key: "grade_code", Kind: colText, Width: 10},
			{Header: "คำอธิบาย", Key: "grade_label", Kind: colText, Width: 26},
			{Header: "จำนวนลูกค้า", Key: "customers_count", Kind: colInt, Width: 14},
			{Header: "รายได้ (บาท)", Key: "revenue_baht", Kind: colBaht, Width: 16},
		},
		Rows: rows,
	}
}

func buildTopCustomersSheet(points []topCustomerPoint) exportSheet {
	rows := make([][]any, 0, len(points))
	for _, c := range points {
		rows = append(rows, []any{c.Name, c.OrdersCount, satangToBaht(c.RevenueSatang), derefStr(c.PriceGradeCode), derefStr(c.TalkGradeCode), thaiShortDay(derefStr(c.LastPurchaseOn))})
	}
	return exportSheet{
		Name: "ลูกค้าชั้นนำ",
		Columns: []exportColumn{
			{Header: "ลูกค้า", Key: "name", Kind: colText, Width: 24},
			{Header: "ออเดอร์", Key: "orders_count", Kind: colInt, Width: 12},
			{Header: "รายได้ (บาท)", Key: "revenue_baht", Kind: colBaht, Width: 16},
			{Header: "เกรดราคา", Key: "price_grade", Kind: colText, Width: 10},
			{Header: "เกรดคุย", Key: "talk_grade", Kind: colText, Width: 10},
			{Header: "ซื้อล่าสุด", Key: "last_purchase_on", Kind: colText, Width: 14},
		},
		Rows: rows,
	}
}

func (s *Server) buildReportsOverviewExport(ctx context.Context, r *http.Request, marginVisible bool, now string) (exportWorkbook, error) {
	window, reqErr := parseDateRange(r.URL.Query(), s.sales.loc)
	if reqErr != nil {
		return exportWorkbook{}, reqErr
	}
	summary, err := s.sales.ReportSummary(ctx, window)
	if err != nil {
		return exportWorkbook{}, err
	}
	monthly, _ := s.sales.ReportMonthly(ctx, window)
	channels, _ := s.sales.ReportChannels(ctx, window)
	grades, _ := s.sales.ReportGrades(ctx, window)
	topCust, _ := s.sales.ReportTopCustomers(ctx, window)

	wb := exportWorkbook{
		Module:        "reports-overview",
		Title:         "รายงานภาพรวม",
		ExportedAt:    now,
		MarginVisible: marginVisible,
		Filters:       map[string]string{"ช่วงวันที่": formatWindowLabel(window)},
		Totals: map[string]any{
			"orders_count": summary.OrdersCount,
			"revenue_baht": satangToBaht(summary.RevenueSatang),
		},
	}
	extra := [][]any{
		{"จำนวนออเดอร์", summary.OrdersCount},
		{"จำนวนชิ้นรวม", summary.QtyTotal},
		{"รายได้รวม (บาท)", satangToBaht(summary.RevenueSatang)},
		{"ชำระแล้ว (บาท)", satangToBaht(summary.PaidSatang)},
		{"จำนวนลูกค้า", summary.CustomersCount},
	}
	if marginVisible {
		wb.Totals["cost_baht"] = satangToBaht(summary.CostSatang)
		wb.Totals["profit_baht"] = satangToBaht(summary.ProfitSatang)
		extra = append(extra, []any{"ต้นทุนรวม (บาท)", satangToBaht(summary.CostSatang)}, []any{"กำไรรวม (บาท)", satangToBaht(summary.ProfitSatang)}, []any{"Margin (%)", bpToPercent(int64(summary.MarginBP))})
	}
	wb.Sheets = []exportSheet{
		buildSummarySheet(wb, extra...),
		buildMonthlySheet(monthly, marginVisible),
		buildChannelsSheet(channels),
		buildGradesSheet(grades),
		buildTopCustomersSheet(topCust),
	}
	return wb, nil
}

func (s *Server) buildReportsSalesExport(ctx context.Context, r *http.Request, marginVisible bool, now string) (exportWorkbook, error) {
	window, reqErr := parseDateRange(r.URL.Query(), s.sales.loc)
	if reqErr != nil {
		return exportWorkbook{}, reqErr
	}
	summary, err := s.sales.ReportSummary(ctx, window)
	if err != nil {
		return exportWorkbook{}, err
	}
	monthly, _ := s.sales.ReportMonthly(ctx, window)
	heatmap, _ := s.sales.ReportSalesHeatmap(ctx, window, "day")

	dayRows := make([][]any, 0)
	if heatmap != nil {
		for _, cell := range heatmap.Cells {
			if dc, ok := cell.(heatmapDayCell); ok {
				dayRows = append(dayRows, []any{thaiShortDay(dc.Day), dc.OrdersCount, satangToBaht(dc.RevenueSatang)})
			}
		}
	}

	wb := exportWorkbook{
		Module:        "reports-sales",
		Title:         "รายงานยอดขายและเวลา",
		ExportedAt:    now,
		MarginVisible: marginVisible,
		Filters:       map[string]string{"ช่วงวันที่": formatWindowLabel(window)},
		Totals: map[string]any{
			"orders_count": summary.OrdersCount,
			"revenue_baht": satangToBaht(summary.RevenueSatang),
		},
	}
	extra := [][]any{
		{"จำนวนออเดอร์", summary.OrdersCount},
		{"รายได้รวม (บาท)", satangToBaht(summary.RevenueSatang)},
	}
	if marginVisible {
		wb.Totals["profit_baht"] = satangToBaht(summary.ProfitSatang)
		extra = append(extra, []any{"ต้นทุนรวม (บาท)", satangToBaht(summary.CostSatang)}, []any{"กำไรรวม (บาท)", satangToBaht(summary.ProfitSatang)})
	}
	wb.Sheets = []exportSheet{
		buildSummarySheet(wb, extra...),
		buildMonthlySheet(monthly, marginVisible),
		{
			Name: "ยอดขายรายวัน",
			Columns: []exportColumn{
				{Header: "วันที่", Key: "day", Kind: colText, Width: 16},
				{Header: "ออเดอร์", Key: "orders", Kind: colInt, Width: 12},
				{Header: "รายได้ (บาท)", Key: "revenue_baht", Kind: colBaht, Width: 16},
			},
			Rows: dayRows,
		},
	}
	return wb, nil
}

func (s *Server) buildReportsProductsExport(ctx context.Context, r *http.Request, marginVisible bool, now string) (exportWorkbook, error) {
	window, reqErr := parseDateRange(r.URL.Query(), s.sales.loc)
	if reqErr != nil {
		return exportWorkbook{}, reqErr
	}
	products, err := s.sales.ReportProducts(ctx, window)
	if err != nil {
		return exportWorkbook{}, err
	}
	wb := exportWorkbook{
		Module:        "reports-products",
		Title:         "รายงานสินค้าและหมวดหมู่",
		ExportedAt:    now,
		MarginVisible: marginVisible,
		Filters:       map[string]string{"ช่วงวันที่": formatWindowLabel(window)},
	}
	wb.Sheets = []exportSheet{
		buildSummarySheet(wb, []any{"จำนวนกลุ่มสินค้า", len(products)}),
		buildReportProductsSheet(products, marginVisible),
	}
	return wb, nil
}

func (s *Server) buildReportsCustomersExport(ctx context.Context, r *http.Request, marginVisible bool, now string) (exportWorkbook, error) {
	window, reqErr := parseDateRange(r.URL.Query(), s.sales.loc)
	if reqErr != nil {
		return exportWorkbook{}, reqErr
	}
	topCust, err := s.sales.ReportTopCustomers(ctx, window)
	if err != nil {
		return exportWorkbook{}, err
	}
	grades, _ := s.sales.ReportGrades(ctx, window)
	wb := exportWorkbook{
		Module:        "reports-customers",
		Title:         "รายงานลูกค้าและเกรด",
		ExportedAt:    now,
		MarginVisible: marginVisible,
		Filters:       map[string]string{"ช่วงวันที่": formatWindowLabel(window)},
	}
	wb.Sheets = []exportSheet{
		buildSummarySheet(wb, []any{"ลูกค้าชั้นนำที่ส่งออก", len(topCust)}),
		buildTopCustomersSheet(topCust),
		buildGradesSheet(grades),
	}
	return wb, nil
}

func (s *Server) buildReportsChannelsExport(ctx context.Context, r *http.Request, marginVisible bool, now string) (exportWorkbook, error) {
	window, reqErr := parseDateRange(r.URL.Query(), s.sales.loc)
	if reqErr != nil {
		return exportWorkbook{}, reqErr
	}
	channels, err := s.sales.ReportChannels(ctx, window)
	if err != nil {
		return exportWorkbook{}, err
	}
	wb := exportWorkbook{
		Module:        "reports-channels",
		Title:         "รายงานช่องทางและจัดส่ง",
		ExportedAt:    now,
		MarginVisible: marginVisible,
		Filters:       map[string]string{"ช่วงวันที่": formatWindowLabel(window)},
	}
	wb.Sheets = []exportSheet{
		buildSummarySheet(wb, []any{"จำนวนช่องทาง", len(channels)}),
		buildChannelsSheet(channels),
	}
	return wb, nil
}

func (s *Server) buildAllExport(ctx context.Context, r *http.Request, marginVisible bool, now string) (exportWorkbook, error) {
	window, reqErr := parseDateRange(r.URL.Query(), s.sales.loc)
	if reqErr != nil {
		return exportWorkbook{}, reqErr
	}
	ordersWB, err := s.buildOrdersExport(ctx, r, marginVisible, now)
	if err != nil {
		return exportWorkbook{}, err
	}
	customersWB, err := s.buildCustomersExport(ctx, r, marginVisible, now)
	if err != nil {
		return exportWorkbook{}, err
	}
	productsWB, err := s.buildProductsExport(ctx, r, marginVisible, now)
	if err != nil {
		return exportWorkbook{}, err
	}
	paymentsWB, err := s.buildPaymentsExport(ctx, r, marginVisible, now)
	if err != nil {
		return exportWorkbook{}, err
	}
	dispoWB, err := s.buildDispositionsExport(ctx, r, marginVisible, now)
	if err != nil {
		return exportWorkbook{}, err
	}
	channels, _ := s.sales.ReportChannels(ctx, window)

	wb := exportWorkbook{
		Module:        "all",
		Title:         "ข้อมูลรวมทั้งระบบ (Master Export)",
		ExportedAt:    now,
		MarginVisible: marginVisible,
		Filters:       map[string]string{"ช่วงวันที่": formatWindowLabel(window)},
	}
	wb.Sheets = []exportSheet{
		buildSummarySheet(wb,
			[]any{"รวมทั้งหมด", "ออเดอร์, รายการสินค้า, รายเดือน, ลูกค้า, สินค้า, รับชำระ, แชทไม่ปิดการขาย, ช่องทางส่ง"},
		),
	}
	// Append data sheets (skip each child's สรุป sheet).
	wb.Sheets = append(wb.Sheets, ordersWB.Sheets[1:]...)
	wb.Sheets = append(wb.Sheets, customersWB.Sheets[1:]...)
	wb.Sheets = append(wb.Sheets, productsWB.Sheets[1:]...)
	wb.Sheets = append(wb.Sheets, paymentsWB.Sheets[1:]...)
	wb.Sheets = append(wb.Sheets, dispoWB.Sheets[1:]...)
	wb.Sheets = append(wb.Sheets, buildChannelsSheet(channels))
	return wb, nil
}

type customSheetSpec struct {
	sourceMod string
	sheetName string
}

var customSheetSpecs = map[string]customSheetSpec{
	"orders_list":          {sourceMod: "orders", sheetName: "ออเดอร์"},
	"order_items":          {sourceMod: "orders", sheetName: "รายการสินค้า"},
	"payments_list":        {sourceMod: "payments", sheetName: "รับชำระ"},
	"payments_summary":     {sourceMod: "payments", sheetName: "สรุปตามวิธีชำระ"},
	"dispositions_list":    {sourceMod: "dispositions", sheetName: "แชทไม่ปิดการขาย"},
	"customers_list":       {sourceMod: "customers", sheetName: "ลูกค้า"},
	"membership_tiers":     {sourceMod: "membership", sheetName: "ระดับสมาชิก"},
	"membership_frequency": {sourceMod: "membership", sheetName: "ความถี่การซื้อ"},
	"membership_brands":    {sourceMod: "membership", sheetName: "แบรนด์ยอดนิยม"},
	"membership_scores":    {sourceMod: "membership", sheetName: "รายชื่อและคะแนน"},
	"products_list":        {sourceMod: "products", sheetName: "สินค้า"},
	"report_monthly":       {sourceMod: "reports-sales", sheetName: "รายเดือน"},
	"report_daily":         {sourceMod: "reports-sales", sheetName: "ยอดขายรายวัน"},
	"report_categories":    {sourceMod: "reports-products", sheetName: "ยอดขายตามหมวดและแบรนด์"},
	"report_channels":      {sourceMod: "reports-channels", sheetName: "ช่องทางส่ง"},
	"report_grades":        {sourceMod: "reports-customers", sheetName: "เกรดลูกค้า"},
	"report_top_customers": {sourceMod: "reports-customers", sheetName: "ลูกค้าชั้นนำ"},
}

func (s *Server) buildExportModuleByName(ctx context.Context, r *http.Request, mod string, marginVisible bool, now string) (exportWorkbook, error) {
	switch mod {
	case "orders":
		return s.buildOrdersExport(ctx, r, marginVisible, now)
	case "customers":
		return s.buildCustomersExport(ctx, r, marginVisible, now)
	case "membership":
		return s.buildMembershipExport(ctx, marginVisible, now)
	case "products":
		return s.buildProductsExport(ctx, r, marginVisible, now)
	case "payments":
		return s.buildPaymentsExport(ctx, r, marginVisible, now)
	case "dispositions":
		return s.buildDispositionsExport(ctx, r, marginVisible, now)
	case "reports-overview":
		return s.buildReportsOverviewExport(ctx, r, marginVisible, now)
	case "reports-sales":
		return s.buildReportsSalesExport(ctx, r, marginVisible, now)
	case "reports-products":
		return s.buildReportsProductsExport(ctx, r, marginVisible, now)
	case "reports-customers":
		return s.buildReportsCustomersExport(ctx, r, marginVisible, now)
	case "reports-channels":
		return s.buildReportsChannelsExport(ctx, r, marginVisible, now)
	default:
		return exportWorkbook{}, &requestError{code: "invalid_module", message: "unknown export module: " + mod}
	}
}

func (s *Server) buildCustomExport(ctx context.Context, r *http.Request, marginVisible bool, now string) (exportWorkbook, error) {
	window, reqErr := parseDateRange(r.URL.Query(), s.sales.loc)
	if reqErr != nil {
		return exportWorkbook{}, reqErr
	}

	rawSheets := strings.TrimSpace(r.URL.Query().Get("sheets"))
	rawModules := strings.TrimSpace(r.URL.Query().Get("modules"))

	cache := make(map[string]exportWorkbook)
	loadMod := func(mod string) (exportWorkbook, error) {
		if wb, ok := cache[mod]; ok {
			return wb, nil
		}
		wb, err := s.buildExportModuleByName(ctx, r, mod, marginVisible, now)
		if err != nil {
			return exportWorkbook{}, err
		}
		cache[mod] = wb
		return wb, nil
	}

	dataSheets := make([]exportSheet, 0, 18)
	includedLabels := make([]string, 0, 18)
	seenSheets := map[string]struct{}{"สรุป": {}}

	if rawSheets != "" {
		seenKeys := make(map[string]struct{})
		for _, part := range strings.Split(rawSheets, ",") {
			key := strings.ToLower(strings.TrimSpace(part))
			if key == "" {
				continue
			}
			if _, dup := seenKeys[key]; dup {
				continue
			}
			seenKeys[key] = struct{}{}

			spec, ok := customSheetSpecs[key]
			if !ok {
				return exportWorkbook{}, &requestError{code: "invalid_sheet", message: "unknown export sheet: " + key}
			}
			child, err := loadMod(spec.sourceMod)
			if err != nil {
				return exportWorkbook{}, err
			}
			for _, sheet := range child.Sheets {
				if sheet.Name != spec.sheetName {
					continue
				}
				if _, exists := seenSheets[sheet.Name]; exists {
					continue
				}
				seenSheets[sheet.Name] = struct{}{}
				dataSheets = append(dataSheets, sheet)
				includedLabels = append(includedLabels, sheet.Name)
				break
			}
		}
		if len(dataSheets) == 0 {
			return exportWorkbook{}, &requestError{code: "invalid_sheets", message: "กรุณาเลือกอย่างน้อย 1 รายการที่ต้องการส่งออก"}
		}
	} else {
		if rawModules == "" {
			return exportWorkbook{}, &requestError{code: "invalid_modules", message: "กรุณาเลือกอย่างน้อย 1 ส่วนที่ต้องการส่งออก"}
		}
		seenMod := make(map[string]struct{})
		for _, part := range strings.Split(rawModules, ",") {
			mod := strings.ToLower(strings.TrimSpace(part))
			if mod == "" {
				continue
			}
			if _, dup := seenMod[mod]; dup {
				continue
			}
			seenMod[mod] = struct{}{}
			child, err := loadMod(mod)
			if err != nil {
				return exportWorkbook{}, err
			}
			includedLabels = append(includedLabels, child.Title)
			start := 0
			if len(child.Sheets) > 1 && child.Sheets[0].Name == "สรุป" {
				start = 1
			}
			for _, sheet := range child.Sheets[start:] {
				if _, exists := seenSheets[sheet.Name]; exists {
					continue
				}
				seenSheets[sheet.Name] = struct{}{}
				dataSheets = append(dataSheets, sheet)
			}
		}
		if len(dataSheets) == 0 {
			return exportWorkbook{}, &requestError{code: "invalid_modules", message: "กรุณาเลือกอย่างน้อย 1 ส่วนที่ต้องการส่งออก"}
		}
	}

	wb := exportWorkbook{
		Module:        "custom",
		Title:         "ส่งออกข้อมูลแบบกำหนดเอง (Custom Export)",
		ExportedAt:    now,
		MarginVisible: marginVisible,
		Filters: map[string]string{
			"ช่วงวันที่":  formatWindowLabel(window),
			"ชีตที่เลือก": strings.Join(includedLabels, ", "),
		},
	}
	wb.Sheets = make([]exportSheet, 0, len(dataSheets)+1)
	wb.Sheets = append(wb.Sheets, buildSummarySheet(wb,
		[]any{"จำนวนชีตที่เลือก", len(dataSheets)},
	))
	wb.Sheets = append(wb.Sheets, dataSheets...)
	return wb, nil
}
