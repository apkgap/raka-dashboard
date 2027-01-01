package httpserver

import (
	"context"
	"fmt"
	"strings"
)

type assistantChartSeries struct {
	Name   string    `json:"name"`
	Kind   string    `json:"kind,omitempty"` // "revenue" | "profit" | "orders"
	Values []float64 `json:"values"`
}

type assistantChartData struct {
	Type     string                 `json:"type"` // "bar" | "line" | "pie"
	Title    string                 `json:"title"`
	Subtitle string                 `json:"subtitle,omitempty"`
	Unit     string                 `json:"unit,omitempty"`
	Labels   []string               `json:"labels"`
	Series   []assistantChartSeries `json:"series"`
}

// STRICT ALLOWLIST: Read-only business tools only.
// Never query users, sessions, password_hash, account names, settings,
// assistant_settings, API keys, tokens, or audit_log.
func assistantReadToolDeclarations() []map[string]any {
	return []map[string]any{
		{
			"name":        "get_order_detail",
			"description": "Read-only: get full business details of one order by order_no or order_id, including items, shipping, payment status, is_personal, customer name/grades, and profit/cost (owner only).",
			"parameters": map[string]any{
				"type": "OBJECT",
				"properties": map[string]any{
					"order_no": map[string]any{"type": "STRING", "description": "Order number e.g. ORD-20261230-0002"},
					"order_id": map[string]any{"type": "INTEGER", "description": "Numeric order ID"},
				},
			},
		},
		{
			"name":        "search_orders",
			"description": "Read-only: search orders by keyword (order_no, customer name, item name, notes), date range (from/to YYYY-MM-DD), status, or is_personal flag.",
			"parameters": map[string]any{
				"type": "OBJECT",
				"properties": map[string]any{
					"query":       map[string]any{"type": "STRING", "description": "Optional keyword matching order_no, customer, product name, or notes"},
					"from":        map[string]any{"type": "STRING", "description": "Start date YYYY-MM-DD (optional)"},
					"to":          map[string]any{"type": "STRING", "description": "End date YYYY-MM-DD (optional)"},
					"status":      map[string]any{"type": "STRING", "description": "Order status filter (optional)"},
					"is_personal": map[string]any{"type": "BOOLEAN", "description": "Filter personal second-hand orders if specified"},
					"limit":       map[string]any{"type": "INTEGER", "description": "Max rows (default 15, max 30)"},
				},
			},
		},
		{
			"name":        "search_chat_threads",
			"description": "Read-only: search saved customer chat threads and unclosed/lost chat dispositions (แชทที่ไม่ปิดการขาย).",
			"parameters": map[string]any{
				"type": "OBJECT",
				"properties": map[string]any{
					"query": map[string]any{"type": "STRING", "description": "Optional keyword matching display name, notes, or disposition detail"},
					"limit": map[string]any{"type": "INTEGER", "description": "Max rows (default 15, max 30)"},
				},
			},
		},
		{
			"name":        "list_payments",
			"description": "Read-only: list payment transactions (in/out) and totals for an optional YYYY-MM-DD date range or order_no. Does not expose user/staff accounts.",
			"parameters": map[string]any{
				"type": "OBJECT",
				"properties": map[string]any{
					"from":     map[string]any{"type": "STRING", "description": "Start date YYYY-MM-DD (optional)"},
					"to":       map[string]any{"type": "STRING", "description": "End date YYYY-MM-DD (optional)"},
					"order_no": map[string]any{"type": "STRING", "description": "Optional order_no filter"},
					"limit":    map[string]any{"type": "INTEGER", "description": "Max rows (default 20, max 40)"},
				},
			},
		},
		{
			"name":        "get_customer_detail",
			"description": "Read-only: get customer profile (business fields only: name, social_url, grades, totals) and recent orders by customer_id or name.",
			"parameters": map[string]any{
				"type": "OBJECT",
				"properties": map[string]any{
					"customer_id": map[string]any{"type": "INTEGER", "description": "Customer ID"},
					"name":        map[string]any{"type": "STRING", "description": "Customer name keyword if customer_id is unknown"},
				},
			},
		},
		{
			"name":        "get_sales_chart",
			"description": "Read-only: build a live interactive chart rendered directly in the chat UI. Supports group_by: daily, monthly, channel, or product.",
			"parameters": map[string]any{
				"type": "OBJECT",
				"properties": map[string]any{
					"group_by":   map[string]any{"type": "STRING", "description": "One of: daily, monthly, channel, product"},
					"chart_type": map[string]any{"type": "STRING", "description": "Optional: bar, line, or pie"},
					"from":       map[string]any{"type": "STRING", "description": "Start date YYYY-MM-DD (optional)"},
					"to":         map[string]any{"type": "STRING", "description": "End date YYYY-MM-DD (optional)"},
					"limit":      map[string]any{"type": "INTEGER", "description": "Max points/bars (default 12 for monthly/product, 31 for daily)"},
				},
				"required": []string{"group_by"},
			},
		},
	}
}

func (s *Server) executeReadTool(ctx context.Context, name string, args map[string]any, marginVisible bool) (map[string]any, *assistantChartData, bool) {
	switch name {
	case "get_order_detail":
		return s.toolGetOrderDetail(ctx, args, marginVisible), nil, true
	case "search_orders":
		return s.toolSearchOrders(ctx, args, marginVisible), nil, true
	case "search_chat_threads":
		return s.toolSearchChatThreads(ctx, args), nil, true
	case "list_payments":
		return s.toolListPayments(ctx, args), nil, true
	case "get_customer_detail":
		return s.toolGetCustomerDetail(ctx, args, marginVisible), nil, true
	case "get_sales_chart":
		res, chart := s.toolGetSalesChart(ctx, args, marginVisible)
		return res, chart, true
	default:
		return nil, nil, false
	}
}

func (s *Server) toolGetOrderDetail(ctx context.Context, args map[string]any, marginVisible bool) map[string]any {
	orderNo := stringArg(args, "order_no")
	orderID := int64(intArg(args, "order_id", 0))
	if orderNo == "" && orderID <= 0 {
		return map[string]any{"error": "กรุณาระบุ order_no หรือ order_id"}
	}

	var (
		id, totalSatang, shipPaid, shipActual, fees, costTotal, paidTotal, dueTotal, profitSatang int64
		no, saleDay, status, payStatus, delivery, customerName, notes, og                         string
		isPersonal, createdByAI                                                                   bool
	)
	err := s.pool.QueryRow(ctx, `
SELECT o.id, o.order_no, to_char(o.sale_date AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD'),
       o.status, o.payment_status, COALESCE(o.delivery_method, ''),
       COALESCE(c.name, ''), COALESCE(c.overall_grade, ''),
       o.bargained_total_satang, o.shipping_paid_satang, o.shipping_actual_satang,
       o.fees_satang, o.cost_total_satang, o.paid_total_satang, o.due_total_satang, o.profit_satang,
       o.is_personal, o.created_by_ai, COALESCE(o.notes, '')
FROM orders o
LEFT JOIN customers c ON c.id = o.customer_id
WHERE ($1 <> '' AND o.order_no ILIKE $1) OR ($2 > 0 AND o.id = $2)
LIMIT 1`, orderNo, orderID).Scan(
		&id, &no, &saleDay, &status, &payStatus, &delivery,
		&customerName, &og,
		&totalSatang, &shipPaid, &shipActual,
		&fees, &costTotal, &paidTotal, &dueTotal, &profitSatang,
		&isPersonal, &createdByAI, &notes,
	)
	if err != nil {
		return map[string]any{"error": "ไม่พบออเดอร์ที่ระบุ"}
	}

	rows, err := s.pool.Query(ctx, `
SELECT name_snapshot, COALESCE(sku_snapshot, ''), qty, unit_price_satang, unit_cost_satang, line_price_satang
FROM order_items
WHERE order_id = $1
ORDER BY id ASC`, id)
	items := make([]map[string]any, 0, 4)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var iName, iSKU string
			var qty int
			var uPrice, uCost, lPrice int64
			if rows.Scan(&iName, &iSKU, &qty, &uPrice, &uCost, &lPrice) == nil {
				it := map[string]any{
					"name":            iName,
					"sku":             iSKU,
					"qty":             qty,
					"unit_price_baht": float64(uPrice) / 100.0,
					"line_price_baht": float64(lPrice) / 100.0,
				}
				if marginVisible {
					it["unit_cost_baht"] = float64(uCost) / 100.0
				}
				items = append(items, it)
			}
		}
	}

	out := map[string]any{
		"id":                 id,
		"order_no":           no,
		"sale_date":          saleDay,
		"status":             status,
		"payment_status":     payStatus,
		"delivery_method":    delivery,
		"customer_name":      customerName,
		"customer_grade":     og,
		"items_total_baht":   float64(totalSatang) / 100.0,
		"shipping_paid_baht": float64(shipPaid) / 100.0,
		"shipping_actual_baht": float64(shipActual) / 100.0,
		"fees_baht":          float64(fees) / 100.0,
		"paid_baht":          float64(paidTotal) / 100.0,
		"due_baht":           float64(dueTotal) / 100.0,
		"is_personal":        isPersonal,
		"created_by_ai":      createdByAI,
		"notes":              notes,
		"items":              items,
	}
	if marginVisible {
		out["cost_total_baht"] = float64(costTotal) / 100.0
		out["profit_baht"] = float64(profitSatang) / 100.0
	}
	return out
}

func (s *Server) toolSearchOrders(ctx context.Context, args map[string]any, marginVisible bool) map[string]any {
	query := stringArg(args, "query")
	fromStr := stringArg(args, "from")
	toStr := stringArg(args, "to")
	status := stringArg(args, "status")
	limit := intArg(args, "limit", 15)
	if limit < 1 {
		limit = 15
	}
	if limit > 30 {
		limit = 30
	}

	var from, to, isPersonalFilter any
	if fromStr != "" {
		from = fromStr
	}
	if toStr != "" {
		to = toStr
	}
	if hasKey(args, "is_personal") {
		isPersonalFilter = boolArg(args, "is_personal")
	}

	rows, err := s.pool.Query(ctx, `
SELECT o.id, o.order_no, to_char(o.sale_date AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD'),
       o.status, o.payment_status, COALESCE(c.name, ''),
       o.bargained_total_satang, o.cost_total_satang, o.profit_satang,
       o.is_personal, o.created_by_ai,
       COALESCE((SELECT string_agg(oi.name_snapshot, ', ') FROM order_items oi WHERE oi.order_id = o.id), '')
FROM orders o
LEFT JOIN customers c ON c.id = o.customer_id
WHERE ($1 = '' OR o.order_no ILIKE '%' || $1 || '%'
       OR COALESCE(c.name, '') ILIKE '%' || $1 || '%'
       OR COALESCE(o.notes, '') ILIKE '%' || $1 || '%'
       OR EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.name_snapshot ILIKE '%' || $1 || '%'))
  AND ($2::date IS NULL OR (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date >= $2::date)
  AND ($3::date IS NULL OR (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date <= $3::date)
  AND ($4 = '' OR o.status = $4)
  AND ($5::boolean IS NULL OR o.is_personal = $5::boolean)
ORDER BY o.sale_date DESC, o.id DESC
LIMIT $6`, query, from, to, status, isPersonalFilter, limit)
	if err != nil {
		return map[string]any{"error": err.Error()}
	}
	defer rows.Close()

	items := make([]map[string]any, 0, limit)
	for rows.Next() {
		var id, rev, cost, profit int64
		var no, saleDay, st, pst, cust, itemNames string
		var personal, createdByAI bool
		if rows.Scan(&id, &no, &saleDay, &st, &pst, &cust, &rev, &cost, &profit, &personal, &createdByAI, &itemNames) == nil {
			entry := map[string]any{
				"id":             id,
				"order_no":       no,
				"sale_date":      saleDay,
				"status":         st,
				"payment_status": pst,
				"customer_name":  cust,
				"items":          itemNames,
				"total_baht":     float64(rev) / 100.0,
				"is_personal":    personal,
				"created_by_ai":  createdByAI,
			}
			if marginVisible {
				entry["cost_baht"] = float64(cost) / 100.0
				entry["profit_baht"] = float64(profit) / 100.0
			}
			items = append(items, entry)
		}
	}
	return map[string]any{"orders": items, "count": len(items)}
}

func (s *Server) toolSearchChatThreads(ctx context.Context, args map[string]any) map[string]any {
	query := stringArg(args, "query")
	limit := intArg(args, "limit", 15)
	if limit < 1 {
		limit = 15
	}
	if limit > 30 {
		limit = 30
	}

	rows, err := s.pool.Query(ctx, `
SELECT od.id, COALESCE(to_char(od.occurred_on, 'YYYY-MM-DD'), COALESCE(od.period_text, '')),
       od.raw_chat_name, COALESCE(ss.label_th, ss.code, ''),
       COALESCE(dt.label_th, dt.code, ''), od.detail,
       COALESCE(od.amount_satang, 0)
FROM order_dispositions od
LEFT JOIN sales_sources ss ON ss.id = od.source_id
LEFT JOIN disposition_types dt ON dt.id = od.disposition_type_id
WHERE ($1 = '' OR od.raw_chat_name ILIKE '%' || $1 || '%' OR od.detail ILIKE '%' || $1 || '%' OR COALESCE(dt.label_th, '') ILIKE '%' || $1 || '%')
ORDER BY od.occurred_on DESC NULLS LAST, od.id DESC
LIMIT $2`, query, limit)
	dispositions := make([]map[string]any, 0, limit)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var id, amt int64
			var when, chatName, source, dType, detail string
			if rows.Scan(&id, &when, &chatName, &source, &dType, &detail, &amt) == nil {
				dispositions = append(dispositions, map[string]any{
					"id":          id,
					"date":        when,
					"chat_name":   chatName,
					"source":      source,
					"reason":      dType,
					"detail":      detail,
					"amount_baht": float64(amt) / 100.0,
				})
			}
		}
	}

	tRows, err := s.pool.Query(ctx, `
SELECT ct.id, ct.platform, ct.display_name, COALESCE(to_char(ct.last_seen_on, 'YYYY-MM-DD'), ''),
       COALESCE(ct.notes, ''), ct.customer_id IS NOT NULL
FROM chat_threads ct
WHERE ($1 = '' OR ct.display_name ILIKE '%' || $1 || '%' OR COALESCE(ct.notes, '') ILIKE '%' || $1 || '%')
ORDER BY ct.last_seen_on DESC NULLS LAST, ct.id DESC
LIMIT $2`, query, limit)
	threads := make([]map[string]any, 0, limit)
	if err == nil {
		defer tRows.Close()
		for tRows.Next() {
			var id int64
			var platform, name, lastSeen, notes string
			var linked bool
			if tRows.Scan(&id, &platform, &name, &lastSeen, &notes, &linked) == nil {
				threads = append(threads, map[string]any{
					"id":              id,
					"platform":        platform,
					"display_name":    name,
					"last_seen_on":    lastSeen,
					"linked_customer": linked,
					"notes":           notes,
				})
			}
		}
	}

	return map[string]any{
		"unclosed_dispositions": dispositions,
		"chat_threads":          threads,
	}
}

func (s *Server) toolListPayments(ctx context.Context, args map[string]any) map[string]any {
	fromStr := stringArg(args, "from")
	toStr := stringArg(args, "to")
	orderNo := stringArg(args, "order_no")
	limit := intArg(args, "limit", 20)
	if limit < 1 {
		limit = 20
	}
	if limit > 40 {
		limit = 40
	}
	var from, to any
	if fromStr != "" {
		from = fromStr
	}
	if toStr != "" {
		to = toStr
	}

	var inSatang, outSatang int64
	_ = s.pool.QueryRow(ctx, `
SELECT COALESCE(SUM(CASE WHEN p.direction = 'in' THEN p.amount_satang ELSE 0 END), 0)::bigint,
       COALESCE(SUM(CASE WHEN p.direction = 'out' THEN p.amount_satang ELSE 0 END), 0)::bigint
FROM payments p
JOIN orders o ON o.id = p.order_id
WHERE ($1::date IS NULL OR (p.paid_at AT TIME ZONE 'Asia/Bangkok')::date >= $1::date)
  AND ($2::date IS NULL OR (p.paid_at AT TIME ZONE 'Asia/Bangkok')::date <= $2::date)
  AND ($3 = '' OR o.order_no ILIKE $3)`, from, to, orderNo).Scan(&inSatang, &outSatang)

	rows, err := s.pool.Query(ctx, `
SELECT p.id, o.order_no, COALESCE(c.name, ''), p.direction, p.amount_satang, p.method,
       to_char(p.paid_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI'),
       COALESCE(p.note, '')
FROM payments p
JOIN orders o ON o.id = p.order_id
LEFT JOIN customers c ON c.id = o.customer_id
WHERE ($1::date IS NULL OR (p.paid_at AT TIME ZONE 'Asia/Bangkok')::date >= $1::date)
  AND ($2::date IS NULL OR (p.paid_at AT TIME ZONE 'Asia/Bangkok')::date <= $2::date)
  AND ($3 = '' OR o.order_no ILIKE $3)
ORDER BY p.paid_at DESC, p.id DESC
LIMIT $4`, from, to, orderNo, limit)
	if err != nil {
		return map[string]any{"error": err.Error()}
	}
	defer rows.Close()

	items := make([]map[string]any, 0, limit)
	for rows.Next() {
		var id, amt int64
		var no, cust, dir, method, paidAt, note string
		if rows.Scan(&id, &no, &cust, &dir, &amt, &method, &paidAt, &note) == nil {
			items = append(items, map[string]any{
				"id":            id,
				"order_no":      no,
				"customer_name": cust,
				"direction":     dir,
				"amount_baht":   float64(amt) / 100.0,
				"method":        method,
				"paid_at":       paidAt,
				"note":          note,
			})
		}
	}
	return map[string]any{
		"total_in_baht":  float64(inSatang) / 100.0,
		"total_out_baht": float64(outSatang) / 100.0,
		"net_baht":       float64(inSatang-outSatang) / 100.0,
		"payments":       items,
	}
}

func (s *Server) toolGetCustomerDetail(ctx context.Context, args map[string]any, marginVisible bool) map[string]any {
	cid := int64(intArg(args, "customer_id", 0))
	name := stringArg(args, "name")
	if cid <= 0 && name == "" {
		return map[string]any{"error": "กรุณาระบุ customer_id หรือ name"}
	}

	var (
		id, totalSpent, totalProfit, ordersCount int64
		cName, social, phone, pg, tg, ug, og     string
		overallScore                             *float64
		createdByAI                              bool
	)
	err := s.pool.QueryRow(ctx, `
SELECT c.id, c.name, COALESCE(c.social_url, ''), COALESCE(c.phone, ''),
       COALESCE(pg.code, ''), COALESCE(tg.code, ''), COALESCE(ug.code, ''),
       COALESCE(c.overall_grade, ''), c.overall_score, c.created_by_ai,
       COALESCE((SELECT count(*)::bigint FROM orders o WHERE o.customer_id = c.id AND o.status IN ('paid','packing','shipped','delivered')), 0),
       COALESCE((SELECT SUM(o.bargained_total_satang)::bigint FROM orders o WHERE o.customer_id = c.id AND o.status IN ('paid','packing','shipped','delivered')), 0),
       COALESCE((SELECT SUM(o.profit_satang)::bigint FROM orders o WHERE o.customer_id = c.id AND o.status IN ('paid','packing','shipped','delivered')), 0)
FROM customers c
LEFT JOIN price_grades pg ON pg.id = c.price_grade_id
LEFT JOIN talk_grades tg ON tg.id = c.talk_grade_id
LEFT JOIN urgency_grades ug ON ug.id = c.urgency_grade_id
WHERE c.deleted_at IS NULL
  AND (($1 > 0 AND c.id = $1) OR ($2 <> '' AND c.name ILIKE '%' || $2 || '%'))
ORDER BY c.id DESC
LIMIT 1`, cid, name).Scan(&id, &cName, &social, &phone, &pg, &tg, &ug, &og, &overallScore, &createdByAI, &ordersCount, &totalSpent, &totalProfit)
	if err != nil {
		return map[string]any{"error": "ไม่พบลูกค้าที่ระบุ"}
	}

	rows, err := s.pool.Query(ctx, `
SELECT order_no, to_char(sale_date AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD'),
       status, bargained_total_satang, profit_satang, is_personal
FROM orders
WHERE customer_id = $1
ORDER BY sale_date DESC, id DESC
LIMIT 10`, id)
	recent := make([]map[string]any, 0, 10)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var no, day, st string
			var rev, prof int64
			var personal bool
			if rows.Scan(&no, &day, &st, &rev, &prof, &personal) == nil {
				item := map[string]any{
					"order_no":    no,
					"sale_date":   day,
					"status":      st,
					"total_baht":  float64(rev) / 100.0,
					"is_personal": personal,
				}
				if marginVisible {
					item["profit_baht"] = float64(prof) / 100.0
				}
				recent = append(recent, item)
			}
		}
	}

	out := map[string]any{
		"id":               id,
		"name":             cName,
		"social_url":       social,
		"phone":            phone,
		"price_grade":      pg,
		"talk_grade":       tg,
		"urgency_grade":    ug,
		"overall_grade":    og,
		"overall_score":    overallScore,
		"orders_count":     ordersCount,
		"total_spent_baht": float64(totalSpent) / 100.0,
		"created_by_ai":    createdByAI,
		"recent_orders":    recent,
	}
	if marginVisible {
		out["total_profit_baht"] = float64(totalProfit) / 100.0
	}
	return out
}

func (s *Server) toolGetSalesChart(ctx context.Context, args map[string]any, marginVisible bool) (map[string]any, *assistantChartData) {
	groupBy := strings.ToLower(strings.TrimSpace(stringArg(args, "group_by")))
	if groupBy == "" {
		groupBy = "monthly"
	}
	chartType := strings.ToLower(strings.TrimSpace(stringArg(args, "chart_type")))
	fromStr := stringArg(args, "from")
	toStr := stringArg(args, "to")
	limit := intArg(args, "limit", 0)

	var from, to any
	if fromStr != "" {
		from = fromStr
	}
	if toStr != "" {
		to = toStr
	}

	labels := make([]string, 0, 16)
	revVals := make([]float64, 0, 16)
	profVals := make([]float64, 0, 16)
	title := "กราฟยอดขาย"

	switch groupBy {
	case "daily":
		if limit <= 0 || limit > 60 {
			limit = 31
		}
		if chartType == "" {
			chartType = "line"
		}
		title = "ยอดขายรายวัน"
		if marginVisible {
			title = "ยอดขายและกำไรรายวัน"
		}
		rows, err := s.pool.Query(ctx, `
SELECT label, rev, prof FROM (
  SELECT to_char(sale_day, 'YYYY-MM-DD') AS label,
         COALESCE(SUM(bargained_total_satang), 0)::bigint AS rev,
         COALESCE(SUM(profit_satang), 0)::bigint AS prof
  FROM v_order_360
  WHERE `+closedStatuses+`
    AND ($1::date IS NULL OR sale_day >= $1::date)
    AND ($2::date IS NULL OR sale_day <= $2::date)
  GROUP BY sale_day
  ORDER BY sale_day DESC
  LIMIT $3
) t ORDER BY label ASC`, from, to, limit)
		if err != nil {
			return map[string]any{"error": err.Error()}, nil
		}
		defer rows.Close()
		for rows.Next() {
			var lbl string
			var rev, prof int64
			if rows.Scan(&lbl, &rev, &prof) == nil {
				labels = append(labels, lbl)
				revVals = append(revVals, float64(rev)/100.0)
				profVals = append(profVals, float64(prof)/100.0)
			}
		}

	case "channel":
		if limit <= 0 || limit > 12 {
			limit = 10
		}
		if chartType == "" {
			chartType = "pie"
		}
		title = "ยอดขายแยกตามช่องทาง"
		rows, err := s.pool.Query(ctx, `
SELECT COALESCE(NULLIF(source_label, ''), NULLIF(source_code, ''), 'ไม่ระบุ') AS label,
       COALESCE(SUM(bargained_total_satang), 0)::bigint AS rev,
       COALESCE(SUM(profit_satang), 0)::bigint AS prof
FROM v_order_360
WHERE `+closedStatuses+`
  AND ($1::date IS NULL OR sale_day >= $1::date)
  AND ($2::date IS NULL OR sale_day <= $2::date)
GROUP BY 1
ORDER BY rev DESC
LIMIT $3`, from, to, limit)
		if err != nil {
			return map[string]any{"error": err.Error()}, nil
		}
		defer rows.Close()
		for rows.Next() {
			var lbl string
			var rev, prof int64
			if rows.Scan(&lbl, &rev, &prof) == nil {
				labels = append(labels, lbl)
				revVals = append(revVals, float64(rev)/100.0)
				profVals = append(profVals, float64(prof)/100.0)
			}
		}

	case "product":
		if limit <= 0 || limit > 15 {
			limit = 10
		}
		if chartType == "" {
			chartType = "bar"
		}
		title = fmt.Sprintf("สินค้าขายดี %d อันดับแรก", limit)
		rows, err := s.pool.Query(ctx, `
SELECT oi.name_snapshot AS label,
       COALESCE(SUM(oi.line_price_satang), 0)::bigint AS rev,
       COALESCE(SUM(oi.line_price_satang - oi.line_cost_satang), 0)::bigint AS prof
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
WHERE o.status IN ('paid','packing','shipped','delivered')
  AND ($1::date IS NULL OR (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date >= $1::date)
  AND ($2::date IS NULL OR (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date <= $2::date)
GROUP BY oi.name_snapshot
ORDER BY rev DESC
LIMIT $3`, from, to, limit)
		if err != nil {
			return map[string]any{"error": err.Error()}, nil
		}
		defer rows.Close()
		for rows.Next() {
			var lbl string
			var rev, prof int64
			if rows.Scan(&lbl, &rev, &prof) == nil {
				labels = append(labels, lbl)
				revVals = append(revVals, float64(rev)/100.0)
				profVals = append(profVals, float64(prof)/100.0)
			}
		}

	default: // monthly
		groupBy = "monthly"
		if limit <= 0 || limit > 24 {
			limit = 12
		}
		if chartType == "" {
			chartType = "bar"
		}
		title = "ยอดขายรายเดือน"
		if marginVisible {
			title = "ยอดขายและกำไรรายเดือน"
		}
		rows, err := s.pool.Query(ctx, `
SELECT label, rev, prof FROM (
  SELECT to_char(date_trunc('month', sale_day), 'YYYY-MM') AS label,
         COALESCE(SUM(bargained_total_satang), 0)::bigint AS rev,
         COALESCE(SUM(profit_satang), 0)::bigint AS prof
  FROM v_order_360
  WHERE `+closedStatuses+`
    AND ($1::date IS NULL OR sale_day >= $1::date)
    AND ($2::date IS NULL OR sale_day <= $2::date)
  GROUP BY 1
  ORDER BY 1 DESC
  LIMIT $3
) t ORDER BY label ASC`, from, to, limit)
		if err != nil {
			return map[string]any{"error": err.Error()}, nil
		}
		defer rows.Close()
		for rows.Next() {
			var lbl string
			var rev, prof int64
			if rows.Scan(&lbl, &rev, &prof) == nil {
				labels = append(labels, lbl)
				revVals = append(revVals, float64(rev)/100.0)
				profVals = append(profVals, float64(prof)/100.0)
			}
		}
	}

	if chartType != "bar" && chartType != "line" && chartType != "pie" {
		chartType = "bar"
	}

	series := []assistantChartSeries{
		{Name: "ยอดขาย", Kind: "revenue", Values: revVals},
	}
	if marginVisible && chartType != "pie" {
		series = append(series, assistantChartSeries{Name: "กำไรสุทธิ", Kind: "profit", Values: profVals})
	}

	subtitle := "ทั้งหมด"
	if fromStr != "" || toStr != "" {
		subtitle = fmt.Sprintf("%s ถึง %s", fromStr, toStr)
	}

	chart := &assistantChartData{
		Type:     chartType,
		Title:    title,
		Subtitle: subtitle,
		Unit:     "บาท",
		Labels:   labels,
		Series:   series,
	}

	summary := map[string]any{
		"chart_rendered": true,
		"group_by":       groupBy,
		"chart_type":     chartType,
		"title":          title,
		"points_count":   len(labels),
		"labels":         labels,
		"revenue_baht":   revVals,
	}
	if marginVisible {
		summary["profit_baht"] = profVals
	}
	return summary, chart
}
