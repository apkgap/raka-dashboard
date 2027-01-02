package httpserver

import (
	"context"
	"fmt"
	"math"
	"net/http"
	"strings"

	"github.com/raka-gadget/raka-dashboard/backend/internal/db"
)

type orderDraftChange struct {
	Field  string `json:"field"`
	Label  string `json:"label"`
	Before string `json:"before"`
	After  string `json:"after"`
}

func draftUpdateOrderToolDeclaration() map[string]any {
	return map[string]any{
		"name":        "draft_update_order",
		"description": "Prepare a Draft Preview for updating ANY editable field of an existing order (matching OrderEditSheet: items qty/price/cost, bargained_total_baht, shipping_paid_baht, shipping_actual_baht, fees_baht, status, payment_status, paid_baht, delivery_channel_code, payment_method_code, sale_date, customer_id, tracking_no, shipping_address, is_personal, installment fields, notes). NEVER deletes orders or items, and NEVER writes to DB directly — user must confirm.",
		"parameters": map[string]any{
			"type": "OBJECT",
			"properties": map[string]any{
				"order_id":                   map[string]any{"type": "INTEGER", "description": "Order numeric ID (optional if order_no is provided)"},
				"order_no":                   map[string]any{"type": "STRING", "description": "Order number e.g. ORD-20270101-0001"},
				"customer_id":                map[string]any{"type": "INTEGER", "description": "New owner customer ID"},
				"sale_date":                  map[string]any{"type": "STRING", "description": "Sale date/time ISO e.g. 2027-01-02T12:00"},
				"delivery_channel_code":      map[string]any{"type": "STRING", "description": "Channel code e.g. parcel, mess, pickup, own_delivery, admin_group, other"},
				"payment_method_code":        map[string]any{"type": "STRING", "description": "Payment method code"},
				"shipping_address":           map[string]any{"type": "STRING", "description": "Shipping address"},
				"is_personal":                map[string]any{"type": "BOOLEAN", "description": "Personal second-hand flag"},
				"is_installment":             map[string]any{"type": "BOOLEAN", "description": "Installment plan flag"},
				"installment_interval_value": map[string]any{"type": "INTEGER", "description": "Installment interval number (>=1)"},
				"installment_interval_unit":  map[string]any{"type": "STRING", "description": "day, week, or month"},
				"installment_count":          map[string]any{"type": "INTEGER", "description": "Number of installments (>=1)"},
				"installment_due_date":       map[string]any{"type": "STRING", "description": "YYYY-MM-DD installment due date"},
				"status":                     map[string]any{"type": "STRING", "description": "pending, paid, shipped, refunded, or cancelled"},
				"payment_status":             map[string]any{"type": "STRING", "description": "unpaid, partial, paid, or refunded"},
				"paid_baht":                  map[string]any{"type": "NUMBER", "description": "Amount already paid in THB"},
				"bargained_total_baht":       map[string]any{"type": "NUMBER", "description": "Actual selling total in THB"},
				"shipping_paid_baht":         map[string]any{"type": "NUMBER", "description": "Shipping fee paid by customer in THB"},
				"shipping_actual_baht":       map[string]any{"type": "NUMBER", "description": "Actual shipping fee paid by shop in THB"},
				"fees_baht":                  map[string]any{"type": "NUMBER", "description": "Extra fees in THB"},
				"tracking_no":                map[string]any{"type": "STRING", "description": "Courier tracking number"},
				"notes":                      map[string]any{"type": "STRING", "description": "Order notes"},
				"items": map[string]any{
					"type":        "ARRAY",
					"description": "Existing order items to update (cannot delete items)",
					"items": map[string]any{
						"type": "OBJECT",
						"properties": map[string]any{
							"id":              map[string]any{"type": "INTEGER", "description": "Existing order_items.id"},
							"qty":             map[string]any{"type": "INTEGER", "description": "Quantity (>=1)"},
							"unit_price_baht": map[string]any{"type": "NUMBER", "description": "Unit selling price in THB"},
							"unit_cost_baht":  map[string]any{"type": "NUMBER", "description": "Unit cost in THB (owner only)"},
						},
						"required": []string{"id"},
					},
				},
			},
		},
	}
}

func optStrVal(p *string) string {
	if p == nil || strings.TrimSpace(*p) == "" {
		return "-"
	}
	return strings.TrimSpace(*p)
}

func fmtBahtVal(satang int64) string {
	b := float64(satang) / 100.0
	if b == math.Trunc(b) {
		return fmt.Sprintf("%.0f บาท", b)
	}
	return fmt.Sprintf("%.2f บาท", b)
}

func fmtBoolTH(v bool) string {
	if v {
		return "ใช่"
	}
	return "ไม่"
}

func bahtToSatang(v float64) int64 {
	if v < 0 || math.IsNaN(v) || math.IsInf(v, 0) {
		return 0
	}
	return int64(math.Round(v * 100))
}

func (s *Server) buildUpdateOrderDraft(ctx context.Context, args map[string]any, marginVisible bool) (map[string]any, *assistantPendingAction) {
	orderID := int64(intArg(args, "order_id", 0))
	orderNo := stringArg(args, "order_no")
	if orderID <= 0 && orderNo != "" {
		if resolved, err := s.sales.ResolveOrderID(ctx, orderNo); err == nil {
			orderID = resolved
		}
	}
	if orderID <= 0 {
		return map[string]any{"error": "ไม่พบ order_id หรือ order_no กรุณาค้นหาด้วย search_orders หรือ get_order_detail ก่อน"}, nil
	}

	cur, err := s.sales.Order(ctx, orderID)
	if err != nil || cur == nil || cur.Order == nil {
		return map[string]any{"error": fmt.Sprintf("ไม่พบออเดอร์ #%d", orderID)}, nil
	}
	o := cur.Order

	payload := copyMap(args)
	payload["order_id"] = o.ID
	payload["order_no"] = o.OrderNo

	// Strictly strip cost fields from non-owner payloads.
	if !marginVisible {
		delete(payload, "unit_cost_baht")
		delete(payload, "cost_baht")
	}

	changes := make([]orderDraftChange, 0, 12)
	addChange := func(field, label, before, after string) {
		if before != after {
			changes = append(changes, orderDraftChange{
				Field:  field,
				Label:  label,
				Before: before,
				After:  after,
			})
		}
	}

	if hasKey(payload, "customer_id") {
		cid := int64(intArg(payload, "customer_id", 0))
		if cid > 0 && cid != o.CustomerID {
			var newName string
			_ = s.pool.QueryRow(ctx, `SELECT name FROM customers WHERE id = $1`, cid).Scan(&newName)
			after := fmt.Sprintf("#%d", cid)
			if newName != "" {
				after = fmt.Sprintf("%s (#%d)", newName, cid)
			}
			addChange("customer_id", "ลูกค้า", o.CustomerName, after)
		}
	}
	if hasKey(payload, "sale_date") {
		if sd := stringArg(payload, "sale_date"); sd != "" {
			addChange("sale_date", "วันที่ขาย", o.SaleDate, sd)
		}
	}
	if hasKey(payload, "delivery_channel_code") {
		addChange("delivery_channel_code", "ช่องทางส่ง", optStrVal(o.DeliveryChannelCode), stringArg(payload, "delivery_channel_code"))
	}
	if hasKey(payload, "payment_method_code") {
		addChange("payment_method_code", "ช่องทางชำระ", optStrVal(o.PaymentMethodCode), stringArg(payload, "payment_method_code"))
	}
	if hasKey(payload, "shipping_address") {
		addChange("shipping_address", "ที่อยู่จัดส่ง", optStrVal(o.ShippingAddress), stringArg(payload, "shipping_address"))
	}
	if hasKey(payload, "is_personal") {
		addChange("is_personal", "บัญชีส่วนตัว", fmtBoolTH(o.IsPersonal), fmtBoolTH(boolArg(payload, "is_personal")))
	}
	if hasKey(payload, "is_installment") {
		addChange("is_installment", "ผ่อนชำระ", fmtBoolTH(o.IsInstallment), fmtBoolTH(boolArg(payload, "is_installment")))
	}
	if hasKey(payload, "installment_due_date") {
		addChange("installment_due_date", "กำหนดชำระผ่อน", optStrVal(o.InstallmentDueDate), stringArg(payload, "installment_due_date"))
	}
	if hasKey(payload, "installment_count") {
		oldCnt := "-"
		if o.InstallmentCount != nil {
			oldCnt = fmt.Sprintf("%d งวด", *o.InstallmentCount)
		}
		addChange("installment_count", "จำนวนงวดผ่อน", oldCnt, fmt.Sprintf("%d งวด", intArg(payload, "installment_count", 1)))
	}
	if hasKey(payload, "installment_interval_value") || hasKey(payload, "installment_interval_unit") {
		oldInt := "-"
		if o.InstallmentIntervalValue != nil && o.InstallmentIntervalUnit != nil {
			oldInt = fmt.Sprintf("%d %s", *o.InstallmentIntervalValue, *o.InstallmentIntervalUnit)
		}
		nv := intArg(payload, "installment_interval_value", 1)
		nu := stringArg(payload, "installment_interval_unit")
		if nu == "" && o.InstallmentIntervalUnit != nil {
			nu = *o.InstallmentIntervalUnit
		}
		addChange("installment_interval", "รอบผ่อน", oldInt, fmt.Sprintf("%d %s", nv, nu))
	}
	if hasKey(payload, "status") {
		addChange("status", "สถานะออเดอร์", o.Status, stringArg(payload, "status"))
	}
	if hasKey(payload, "payment_status") {
		addChange("payment_status", "สถานะชำระ", o.PaymentStatus, stringArg(payload, "payment_status"))
	}
	if hasKey(payload, "tracking_no") {
		addChange("tracking_no", "เลขพัสดุ (Tracking)", optStrVal(o.TrackingNo), stringArg(payload, "tracking_no"))
	}
	if hasKey(payload, "notes") {
		addChange("notes", "หมายเหตุ", optStrVal(o.Notes), stringArg(payload, "notes"))
	}

	// Simulate financial totals after applying the proposed edit.
	newBargained := o.RevenueSatang
	if hasKey(payload, "bargained_total_baht") {
		newBargained = bahtToSatang(floatArg(payload, "bargained_total_baht", 0))
		addChange("bargained_total_baht", "ยอดขายจริง", fmtBahtVal(o.RevenueSatang), fmtBahtVal(newBargained))
	}
	newShipPaid := o.ShippingPaidSatang
	if hasKey(payload, "shipping_paid_baht") {
		newShipPaid = bahtToSatang(floatArg(payload, "shipping_paid_baht", 0))
		addChange("shipping_paid_baht", "ค่าส่งที่เก็บลูกค้า", fmtBahtVal(o.ShippingPaidSatang), fmtBahtVal(newShipPaid))
	}
	newShipActual := o.ShippingActualSatang
	if hasKey(payload, "shipping_actual_baht") {
		newShipActual = bahtToSatang(floatArg(payload, "shipping_actual_baht", 0))
		addChange("shipping_actual_baht", "ค่าส่งจริงที่ร้านจ่าย", fmtBahtVal(o.ShippingActualSatang), fmtBahtVal(newShipActual))
	}
	newFees := o.FeesSatang
	if hasKey(payload, "fees_baht") {
		newFees = bahtToSatang(floatArg(payload, "fees_baht", 0))
		addChange("fees_baht", "ค่าธรรมเนียม", fmtBahtVal(o.FeesSatang), fmtBahtVal(newFees))
	}
	if hasKey(payload, "paid_baht") {
		newPaid := bahtToSatang(floatArg(payload, "paid_baht", 0))
		addChange("paid_baht", "ยอดที่รับชำระแล้ว", fmtBahtVal(o.PaidSatang), fmtBahtVal(newPaid))
	}

	// Item-level updates (map by existing order_items.id).
	curItemsByID := make(map[int64]orderItemLine, len(cur.Items))
	for _, it := range cur.Items {
		curItemsByID[it.ID] = it
	}
	newCostTotal := o.CostSatang
	if rawItems, ok := payload["items"].([]any); ok && len(rawItems) > 0 {
		sanitizedItems := make([]any, 0, len(rawItems))
		recalcCost := int64(0)
		seen := map[int64]bool{}
		for _, ri := range rawItems {
			m, ok := ri.(map[string]any)
			if !ok {
				continue
			}
			itemID := int64(intArg(m, "id", 0))
			orig, exists := curItemsByID[itemID]
			if !exists {
				continue
			}
			seen[itemID] = true
			qty := intArg(m, "qty", int(orig.Qty))
			if qty < 1 {
				qty = 1
			}
			unitPrice := orig.UnitPriceSatang
			if hasKey(m, "unit_price_baht") {
				unitPrice = bahtToSatang(floatArg(m, "unit_price_baht", 0))
			}
			unitCost := orig.UnitCostSatang
			if marginVisible && hasKey(m, "unit_cost_baht") {
				unitCost = bahtToSatang(floatArg(m, "unit_cost_baht", 0))
			}
			recalcCost += int64(qty) * unitCost
			if qty != int(orig.Qty) {
				addChange("item_qty", orig.Name+" (จำนวน)", fmt.Sprintf("%d", orig.Qty), fmt.Sprintf("%d", qty))
			}
			if unitPrice != orig.UnitPriceSatang {
				addChange("item_price", orig.Name+" (ราคาขาย/หน่วย)", fmtBahtVal(orig.UnitPriceSatang), fmtBahtVal(unitPrice))
			}
			if marginVisible && unitCost != orig.UnitCostSatang {
				addChange("item_cost", orig.Name+" (ต้นทุน/หน่วย)", fmtBahtVal(orig.UnitCostSatang), fmtBahtVal(unitCost))
			}
			cleanItem := map[string]any{
				"id":              itemID,
				"qty":             qty,
				"unit_price_baht": float64(unitPrice) / 100.0,
			}
			if marginVisible {
				cleanItem["unit_cost_baht"] = float64(unitCost) / 100.0
			}
			sanitizedItems = append(sanitizedItems, cleanItem)
		}
		for id, orig := range curItemsByID {
			if !seen[id] {
				recalcCost += orig.LineCostSatang
			}
		}
		newCostTotal = recalcCost
		payload["items"] = sanitizedItems
	}

	netTotalSatang := newBargained + newShipPaid
	estProfitSatang := netTotalSatang - newCostTotal - newShipActual - newFees
	payload["net_total_baht"] = float64(netTotalSatang) / 100.0
	if marginVisible {
		payload["estimated_profit_baht"] = float64(estProfitSatang) / 100.0
	} else {
		delete(payload, "estimated_profit_baht")
	}

	warnings := make([]string, 0, 3)
	if marginVisible {
		if newCostTotal <= 0 {
			warnings = append(warnings, "ต้นทุนรวมเป็น 0 บาท กรุณาตรวจสอบต้นทุนก่อนยืนยัน")
		}
		if estProfitSatang < 0 {
			warnings = append(warnings, fmt.Sprintf("หลังแก้ไขออเดอร์นี้จะขาดทุนประมาณ %.0f บาท", float64(-estProfitSatang)/100.0))
		}
	}
	if newShipActual > newShipPaid && newShipActual > 0 {
		warnings = append(warnings, fmt.Sprintf("ค่าส่งจริง (%.0f) สูงกว่าที่เก็บลูกค้า (%.0f) ร้านช่วยออก %.0f บาท",
			float64(newShipActual)/100.0, float64(newShipPaid)/100.0, float64(newShipActual-newShipPaid)/100.0))
	}
	if len(warnings) > 0 {
		payload["warnings"] = warnings
	}
	payload["changes"] = changes

	draft := &assistantPendingAction{
		Type:    "update_order",
		Title:   fmt.Sprintf("ร่างแก้ไขออเดอร์ %s (รอยืนยัน)", o.OrderNo),
		Summary: fmt.Sprintf("แก้ไข %d รายการ · %s", len(changes), o.CustomerName),
		Payload: payload,
	}
	return map[string]any{
		"status":        "draft_created",
		"order_no":      o.OrderNo,
		"changes_count": len(changes),
		"note":          "Draft preview sent to user. Ask user to review changes and click ยืนยันบันทึก to save.",
	}, draft
}

func (s *Server) applyAssistantUpdateOrder(w http.ResponseWriter, r *http.Request, user *db.User, req assistantConfirmRequest) {
	ctx := r.Context()
	p := req.Payload
	orderID := int64(intArg(p, "order_id", 0))
	orderNo := stringArg(p, "order_no")
	if orderID <= 0 && orderNo != "" {
		if resolved, err := s.sales.ResolveOrderID(ctx, orderNo); err == nil {
			orderID = resolved
		}
	}
	if orderID <= 0 {
		writeError(w, http.StatusBadRequest, "invalid_payload", "ไม่พบ order_id")
		return
	}

	cur, err := s.sales.Order(ctx, orderID)
	if err != nil || cur == nil || cur.Order == nil {
		writeError(w, http.StatusNotFound, "order_not_found", "ไม่พบออเดอร์นี้ในระบบ")
		return
	}
	isOwner := user.Role == "owner"

	var upd OrderUpdateRequest
	if hasKey(p, "customer_id") {
		if cid := int64(intArg(p, "customer_id", 0)); cid > 0 {
			upd.CustomerID = &cid
		}
	}
	if hasKey(p, "sale_date") {
		sd := stringArg(p, "sale_date")
		if sd != "" {
			upd.SaleDate = &sd
		}
	}
	if hasKey(p, "delivery_channel_code") {
		v := stringArg(p, "delivery_channel_code")
		upd.DeliveryChannelCode = &v
	}
	if hasKey(p, "payment_method_code") {
		v := stringArg(p, "payment_method_code")
		upd.PaymentMethodCode = &v
	}
	if hasKey(p, "shipping_address") {
		v := stringArg(p, "shipping_address")
		upd.ShippingAddress = &v
	}
	if hasKey(p, "is_personal") {
		v := boolArg(p, "is_personal")
		upd.IsPersonal = &v
	}
	if hasKey(p, "is_installment") {
		v := boolArg(p, "is_installment")
		upd.IsInstallment = &v
	}
	if hasKey(p, "installment_interval_value") {
		v := int32(intArg(p, "installment_interval_value", 1))
		if v >= 1 {
			upd.InstallmentIntervalValue = &v
		}
	}
	if hasKey(p, "installment_interval_unit") {
		v := stringArg(p, "installment_interval_unit")
		if v == "" || v == "day" || v == "week" || v == "month" {
			upd.InstallmentIntervalUnit = &v
		}
	}
	if hasKey(p, "installment_count") {
		v := int32(intArg(p, "installment_count", 1))
		if v >= 1 {
			upd.InstallmentCount = &v
		}
	}
	if hasKey(p, "installment_due_date") {
		v := stringArg(p, "installment_due_date")
		upd.InstallmentDueDate = &v
	}
	if hasKey(p, "status") {
		v := stringArg(p, "status")
		switch v {
		case "pending", "paid", "shipped", "refunded", "cancelled":
			upd.Status = &v
		}
	}
	if hasKey(p, "payment_status") {
		v := stringArg(p, "payment_status")
		switch v {
		case "unpaid", "partial", "paid", "refunded":
			upd.PaymentStatus = &v
		}
	}
	if hasKey(p, "paid_baht") {
		v := bahtToSatang(floatArg(p, "paid_baht", 0))
		upd.PaidTotalSatang = &v
	}
	if hasKey(p, "bargained_total_baht") {
		v := bahtToSatang(floatArg(p, "bargained_total_baht", 0))
		upd.BargainedTotalSatang = &v
	}
	if hasKey(p, "shipping_paid_baht") {
		v := bahtToSatang(floatArg(p, "shipping_paid_baht", 0))
		upd.ShippingPaidSatang = &v
	}
	if hasKey(p, "shipping_actual_baht") {
		v := bahtToSatang(floatArg(p, "shipping_actual_baht", 0))
		upd.ShippingActualSatang = &v
	}
	if hasKey(p, "fees_baht") {
		v := bahtToSatang(floatArg(p, "fees_baht", 0))
		upd.FeesSatang = &v
	}
	if hasKey(p, "tracking_no") {
		v := stringArg(p, "tracking_no")
		upd.TrackingNo = &v
	}
	if hasKey(p, "notes") {
		v := stringArg(p, "notes")
		upd.Notes = &v
	}

	if rawItems, ok := p["items"].([]any); ok && len(rawItems) > 0 {
		curItemsByID := make(map[int64]orderItemLine, len(cur.Items))
		for _, it := range cur.Items {
			curItemsByID[it.ID] = it
		}
		// Build full item list preserving untouched items and blocking cost edits for non-owner.
		updatesByID := make(map[int64]OrderItemUpdateInput, len(rawItems))
		for _, ri := range rawItems {
			m, ok := ri.(map[string]any)
			if !ok {
				continue
			}
			itemID := int64(intArg(m, "id", 0))
			orig, exists := curItemsByID[itemID]
			if !exists {
				continue
			}
			qty := intArg(m, "qty", int(orig.Qty))
			if qty < 1 {
				qty = 1
			}
			price := orig.UnitPriceSatang
			if hasKey(m, "unit_price_baht") {
				price = bahtToSatang(floatArg(m, "unit_price_baht", 0))
			}
			cost := orig.UnitCostSatang
			if isOwner && hasKey(m, "unit_cost_baht") {
				cost = bahtToSatang(floatArg(m, "unit_cost_baht", 0))
			}
			updatesByID[itemID] = OrderItemUpdateInput{
				ID:              itemID,
				Qty:             qty,
				UnitPriceSatang: price,
				UnitCostSatang:  cost,
			}
		}
		if len(updatesByID) > 0 {
			allItems := make([]OrderItemUpdateInput, 0, len(cur.Items))
			for _, orig := range cur.Items {
				if u, found := updatesByID[orig.ID]; found {
					allItems = append(allItems, u)
				} else {
					allItems = append(allItems, OrderItemUpdateInput{
						ID:              orig.ID,
						Qty:             int(orig.Qty),
						UnitPriceSatang: orig.UnitPriceSatang,
						UnitCostSatang:  orig.UnitCostSatang,
					})
				}
			}
			upd.Items = allItems
		}
	}

	actor := &user.ID
	result, err := s.sales.UpdateOrder(ctx, orderID, upd, actor)
	if err != nil {
		s.salesFailure(w, "assistant update order", err)
		return
	}

	finalOrderNo := cur.Order.OrderNo
	if result != nil && result.Order != nil && result.Order.OrderNo != "" {
		finalOrderNo = result.Order.OrderNo
	}
	href := "/orders/" + finalOrderNo
	summary := fmt.Sprintf("แก้ไขออเดอร์ %s เรียบร้อยแล้ว", finalOrderNo)
	s.markAssistantMessageConfirmed(ctx, user.ID, req.MessageID, href, summary)
	writeData(w, http.StatusOK, map[string]any{
		"ok":      true,
		"summary": summary,
		"ref_id":  finalOrderNo,
		"href":    href,
	})
}
