package httpserver

import (
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

var singleGradeCodeRe = regexp.MustCompile(`^[A-Z0-9]$`)

type createDimensionRequest struct {
	Code                  string   `json:"code"`
	LabelTH               string   `json:"label_th"`
	Description           *string  `json:"description,omitempty"`
	RoundsMin             *int     `json:"rounds_min,omitempty"`
	RoundsMax             *int     `json:"rounds_max,omitempty"`
	TypicalDiscountSatang *int64   `json:"typical_discount_satang,omitempty"`
	MinMarginPct          *float64 `json:"min_margin_pct,omitempty"`
	SLAHours              *int     `json:"sla_hours,omitempty"`
	RiskLevel             string   `json:"risk_level,omitempty"`
	RequiresPrepayment    bool     `json:"requires_prepayment,omitempty"`
	IsReseller            bool     `json:"is_reseller,omitempty"`
	IsRepeat              bool     `json:"is_repeat,omitempty"`
	NeedsTracking         bool     `json:"needs_tracking,omitempty"`
	Kind                  string   `json:"kind,omitempty"`
	IsNegative            *bool    `json:"is_negative,omitempty"`
}

func writeDimensionDBError(w http.ResponseWriter, s *Server, op string, err error) {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.Code {
		case "23505":
			writeError(w, http.StatusConflict, "duplicate_code", "รหัสนี้มีอยู่ในระบบแล้ว")
			return
		case "23514", "22P02", "22001":
			writeError(w, http.StatusBadRequest, "invalid_input", "ข้อมูลไม่ถูกต้องตามเงื่อนไขของฐานข้อมูล")
			return
		}
	}
	s.salesFailure(w, op, err)
}

func (s *Server) handleDimensionCreate(w http.ResponseWriter, r *http.Request) {
	group := strings.TrimSpace(chi.URLParam(r, "group"))
	var req createDimensionRequest
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20))
	if err := dec.Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "รูปแบบข้อมูล JSON ไม่ถูกต้อง")
		return
	}

	code := strings.TrimSpace(req.Code)
	label := strings.TrimSpace(req.LabelTH)
	if code == "" {
		writeError(w, http.StatusBadRequest, "missing_code", "กรุณากรอกรหัส")
		return
	}
	if label == "" {
		writeError(w, http.StatusBadRequest, "missing_label", "กรุณากรอกป้ายชื่อ")
		return
	}

	ctx := r.Context()
	pool := s.sales.pool

	switch group {
	case "genders":
		var item genderDimension
		err := pool.QueryRow(ctx,
			`INSERT INTO genders (code, label_th, sort_rank)
			 VALUES ($1, $2, COALESCE((SELECT MAX(sort_rank) + 10 FROM genders), 10))
			 RETURNING id, code, label_th, sort_rank`,
			code, label,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.SortRank)
		if err != nil {
			writeDimensionDBError(w, s, "create gender", err)
			return
		}
		writeData(w, http.StatusCreated, item)

	case "price_grades":
		code = strings.ToUpper(code)
		if !singleGradeCodeRe.MatchString(code) {
			writeError(w, http.StatusBadRequest, "invalid_code", "รหัสเกรดต้องเป็นตัวอักษรภาษาอังกฤษตัวใหญ่หรือตัวเลข 1 ตัว (เช่น S, G, 1)")
			return
		}
		margin := 0.0
		if req.MinMarginPct != nil {
			if *req.MinMarginPct < 0 || *req.MinMarginPct > 100 {
				writeError(w, http.StatusBadRequest, "invalid_margin", "Margin ขั้นต่ำต้องอยู่ระหว่าง 0–100%")
				return
			}
			margin = *req.MinMarginPct
		}
		if req.RoundsMin != nil && *req.RoundsMin < 0 {
			writeError(w, http.StatusBadRequest, "invalid_rounds", "จำนวนรอบต่อรองต้องไม่ติดลบ")
			return
		}
		if req.RoundsMax != nil && *req.RoundsMax < 0 {
			writeError(w, http.StatusBadRequest, "invalid_rounds", "จำนวนรอบต่อรองต้องไม่ติดลบ")
			return
		}
		if req.RoundsMin != nil && req.RoundsMax != nil && *req.RoundsMax < *req.RoundsMin {
			writeError(w, http.StatusBadRequest, "invalid_rounds", "รอบสูงสุดต้องไม่น้อยกว่ารอบต่ำสุด")
			return
		}
		if req.TypicalDiscountSatang != nil && *req.TypicalDiscountSatang < 0 {
			writeError(w, http.StatusBadRequest, "invalid_discount", "ส่วนลดปกติต้องไม่ติดลบ")
			return
		}
		var item priceGradeDimension
		err := pool.QueryRow(ctx,
			`INSERT INTO price_grades (code, label_th, description, rounds_min, rounds_max, typical_discount_satang, min_margin_pct, severity)
			 VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE((SELECT MAX(severity) + 10 FROM price_grades), 10))
			 RETURNING id, code, label_th, description, rounds_min, rounds_max, typical_discount_satang, min_margin_pct::float8, severity`,
			code, label, req.Description, req.RoundsMin, req.RoundsMax, req.TypicalDiscountSatang, margin,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.Description, &item.RoundsMin,
			&item.RoundsMax, &item.TypicalDiscountSatang, &item.MinMarginPct, &item.Severity)
		if err != nil {
			writeDimensionDBError(w, s, "create price grade", err)
			return
		}
		writeData(w, http.StatusCreated, item)

	case "urgency_grades":
		code = strings.ToUpper(code)
		if !singleGradeCodeRe.MatchString(code) {
			writeError(w, http.StatusBadRequest, "invalid_code", "รหัสเกรดต้องเป็นตัวอักษรภาษาอังกฤษตัวใหญ่หรือตัวเลข 1 ตัว (เช่น S, G, 1)")
			return
		}
		sla := 24
		if req.SLAHours != nil {
			sla = *req.SLAHours
		}
		if sla <= 0 {
			writeError(w, http.StatusBadRequest, "invalid_sla", "SLA (ชั่วโมง) ต้องมากกว่า 0")
			return
		}
		var item urgencyGradeDimension
		err := pool.QueryRow(ctx,
			`INSERT INTO urgency_grades (code, label_th, sla_hours, severity)
			 VALUES ($1, $2, $3, COALESCE((SELECT MAX(severity) + 10 FROM urgency_grades), 10))
			 RETURNING id, code, label_th, sla_hours, severity`,
			code, label, sla,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.SLAHours, &item.Severity)
		if err != nil {
			writeDimensionDBError(w, s, "create urgency grade", err)
			return
		}
		writeData(w, http.StatusCreated, item)

	case "talk_grades":
		code = strings.ToUpper(code)
		if !singleGradeCodeRe.MatchString(code) {
			writeError(w, http.StatusBadRequest, "invalid_code", "รหัสเกรดต้องเป็นตัวอักษรภาษาอังกฤษตัวใหญ่หรือตัวเลข 1 ตัว (เช่น S, G, 1)")
			return
		}
		risk := strings.TrimSpace(req.RiskLevel)
		if risk == "" {
			risk = "none"
		}
		if risk != "none" && risk != "watch" && risk != "block" {
			writeError(w, http.StatusBadRequest, "invalid_risk", "ระดับความเสี่ยงต้องเป็น none, watch หรือ block")
			return
		}
		var item talkGradeDimension
		err := pool.QueryRow(ctx,
			`INSERT INTO talk_grades (code, label_th, risk_level, requires_prepayment, severity)
			 VALUES ($1, $2, $3, $4, COALESCE((SELECT MAX(severity) + 10 FROM talk_grades), 10))
			 RETURNING id, code, label_th, risk_level, requires_prepayment, severity`,
			code, label, risk, req.RequiresPrepayment,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.RiskLevel, &item.RequiresPrepayment, &item.Severity)
		if err != nil {
			writeDimensionDBError(w, s, "create talk grade", err)
			return
		}
		writeData(w, http.StatusCreated, item)

	case "customer_types":
		if req.IsReseller && req.IsRepeat {
			writeError(w, http.StatusBadRequest, "invalid_flags", "เลือกได้เพียงอย่างใดอย่างหนึ่งระหว่าง รีเซล และ ซื้อซ้ำ")
			return
		}
		var item customerTypeDimension
		err := pool.QueryRow(ctx,
			`INSERT INTO customer_types (code, label_th, is_reseller, is_repeat, sort_rank)
			 VALUES ($1, $2, $3, $4, COALESCE((SELECT MAX(sort_rank) + 10 FROM customer_types), 10))
			 RETURNING id, code, label_th, is_reseller, is_repeat`,
			code, label, req.IsReseller, req.IsRepeat,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.IsReseller, &item.IsRepeat)
		if err != nil {
			writeDimensionDBError(w, s, "create customer type", err)
			return
		}
		writeData(w, http.StatusCreated, item)

	case "relationship_types":
		var item relationshipTypeDimension
		err := pool.QueryRow(ctx,
			`INSERT INTO relationship_types (code, label_th, sort_rank)
			 VALUES ($1, $2, COALESCE((SELECT MAX(sort_rank) + 10 FROM relationship_types), 10))
			 RETURNING id, code, label_th`,
			code, label,
		).Scan(&item.ID, &item.Code, &item.LabelTH)
		if err != nil {
			writeDimensionDBError(w, s, "create relationship type", err)
			return
		}
		writeData(w, http.StatusCreated, item)

	case "delivery_channels":
		var item deliveryChannelDimension
		err := pool.QueryRow(ctx,
			`INSERT INTO delivery_channels (code, label_th, needs_tracking, sort_rank)
			 VALUES ($1, $2, $3, COALESCE((SELECT MAX(sort_rank) + 10 FROM delivery_channels), 10))
			 RETURNING id, code, label_th, needs_tracking`,
			code, label, req.NeedsTracking,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.NeedsTracking)
		if err != nil {
			writeDimensionDBError(w, s, "create delivery channel", err)
			return
		}
		writeData(w, http.StatusCreated, item)

	case "payment_methods":
		kind := strings.TrimSpace(req.Kind)
		if kind == "" {
			kind = "bank"
		}
		switch kind {
		case "bank", "cash", "wallet", "deposit", "admin", "other":
		default:
			writeError(w, http.StatusBadRequest, "invalid_kind", "ประเภทวิธีชำระเงินไม่ถูกต้อง")
			return
		}
		var item paymentMethodDimension
		err := pool.QueryRow(ctx,
			`INSERT INTO payment_methods (code, label_th, kind, sort_rank)
			 VALUES ($1, $2, $3, COALESCE((SELECT MAX(sort_rank) + 10 FROM payment_methods), 10))
			 RETURNING id, code, label_th, kind`,
			code, label, kind,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.Kind)
		if err != nil {
			writeDimensionDBError(w, s, "create payment method", err)
			return
		}
		writeData(w, http.StatusCreated, item)

	case "sales_sources":
		var item salesSourceDimension
		err := pool.QueryRow(ctx,
			`INSERT INTO sales_sources (code, label_th, sort_rank)
			 VALUES ($1, $2, COALESCE((SELECT MAX(sort_rank) + 10 FROM sales_sources), 10))
			 RETURNING id, code, label_th`,
			code, label,
		).Scan(&item.ID, &item.Code, &item.LabelTH)
		if err != nil {
			writeDimensionDBError(w, s, "create sales source", err)
			return
		}
		writeData(w, http.StatusCreated, item)

	case "disposition_types":
		isNeg := true
		if req.IsNegative != nil {
			isNeg = *req.IsNegative
		}
		var item dispositionTypeDimension
		err := pool.QueryRow(ctx,
			`INSERT INTO disposition_types (code, label_th, is_negative, sort_rank)
			 VALUES ($1, $2, $3, COALESCE((SELECT MAX(sort_rank) + 10 FROM disposition_types), 10))
			 RETURNING id, code, label_th, is_negative`,
			code, label, isNeg,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.IsNegative)
		if err != nil {
			writeDimensionDBError(w, s, "create disposition type", err)
			return
		}
		writeData(w, http.StatusCreated, item)

	default:
		writeError(w, http.StatusBadRequest, "invalid_group", "ไม่พบกลุ่มเงื่อนไขที่ระบุ")
	}
}

func (s *Server) handleDimensionUpdate(w http.ResponseWriter, r *http.Request) {
	group := strings.TrimSpace(chi.URLParam(r, "group"))
	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil || id <= 0 {
		writeError(w, http.StatusBadRequest, "invalid_id", "รหัสรายการไม่ถูกต้อง")
		return
	}

	var req createDimensionRequest
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20))
	if err := dec.Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "รูปแบบข้อมูล JSON ไม่ถูกต้อง")
		return
	}

	label := strings.TrimSpace(req.LabelTH)
	if label == "" {
		writeError(w, http.StatusBadRequest, "missing_label", "กรุณากรอกป้ายชื่อ")
		return
	}

	ctx := r.Context()
	pool := s.sales.pool

	handleErr := func(op string, err error) bool {
		if err == nil {
			return false
		}
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "not_found", "ไม่พบรายการเงื่อนไขที่ต้องการแก้ไข")
			return true
		}
		writeDimensionDBError(w, s, op, err)
		return true
	}

	switch group {
	case "genders":
		var item genderDimension
		err := pool.QueryRow(ctx,
			`UPDATE genders SET label_th = $1 WHERE id = $2
			 RETURNING id, code, label_th, sort_rank`,
			label, id,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.SortRank)
		if handleErr("update gender", err) {
			return
		}
		writeData(w, http.StatusOK, item)

	case "price_grades":
		margin := 0.0
		if req.MinMarginPct != nil {
			if *req.MinMarginPct < 0 || *req.MinMarginPct > 100 {
				writeError(w, http.StatusBadRequest, "invalid_margin", "Margin ขั้นต่ำต้องอยู่ระหว่าง 0–100%")
				return
			}
			margin = *req.MinMarginPct
		}
		if req.RoundsMin != nil && *req.RoundsMin < 0 {
			writeError(w, http.StatusBadRequest, "invalid_rounds", "จำนวนรอบต่อรองต้องไม่ติดลบ")
			return
		}
		if req.RoundsMax != nil && *req.RoundsMax < 0 {
			writeError(w, http.StatusBadRequest, "invalid_rounds", "จำนวนรอบต่อรองต้องไม่ติดลบ")
			return
		}
		if req.RoundsMin != nil && req.RoundsMax != nil && *req.RoundsMax < *req.RoundsMin {
			writeError(w, http.StatusBadRequest, "invalid_rounds", "รอบสูงสุดต้องไม่น้อยกว่ารอบต่ำสุด")
			return
		}
		if req.TypicalDiscountSatang != nil && *req.TypicalDiscountSatang < 0 {
			writeError(w, http.StatusBadRequest, "invalid_discount", "ส่วนลดปกติต้องไม่ติดลบ")
			return
		}
		var item priceGradeDimension
		err := pool.QueryRow(ctx,
			`UPDATE price_grades
			 SET label_th = $1, description = $2, rounds_min = $3, rounds_max = $4,
			     typical_discount_satang = $5, min_margin_pct = $6
			 WHERE id = $7
			 RETURNING id, code, label_th, description, rounds_min, rounds_max, typical_discount_satang, min_margin_pct::float8, severity`,
			label, req.Description, req.RoundsMin, req.RoundsMax, req.TypicalDiscountSatang, margin, id,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.Description, &item.RoundsMin,
			&item.RoundsMax, &item.TypicalDiscountSatang, &item.MinMarginPct, &item.Severity)
		if handleErr("update price grade", err) {
			return
		}
		writeData(w, http.StatusOK, item)

	case "urgency_grades":
		sla := 24
		if req.SLAHours != nil {
			sla = *req.SLAHours
		}
		if sla <= 0 {
			writeError(w, http.StatusBadRequest, "invalid_sla", "SLA (ชั่วโมง) ต้องมากกว่า 0")
			return
		}
		var item urgencyGradeDimension
		err := pool.QueryRow(ctx,
			`UPDATE urgency_grades SET label_th = $1, sla_hours = $2 WHERE id = $3
			 RETURNING id, code, label_th, sla_hours, severity`,
			label, sla, id,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.SLAHours, &item.Severity)
		if handleErr("update urgency grade", err) {
			return
		}
		writeData(w, http.StatusOK, item)

	case "talk_grades":
		risk := strings.TrimSpace(req.RiskLevel)
		if risk == "" {
			risk = "none"
		}
		if risk != "none" && risk != "watch" && risk != "block" {
			writeError(w, http.StatusBadRequest, "invalid_risk", "ระดับความเสี่ยงต้องเป็น none, watch หรือ block")
			return
		}
		var item talkGradeDimension
		err := pool.QueryRow(ctx,
			`UPDATE talk_grades SET label_th = $1, risk_level = $2, requires_prepayment = $3 WHERE id = $4
			 RETURNING id, code, label_th, risk_level, requires_prepayment, severity`,
			label, risk, req.RequiresPrepayment, id,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.RiskLevel, &item.RequiresPrepayment, &item.Severity)
		if handleErr("update talk grade", err) {
			return
		}
		writeData(w, http.StatusOK, item)

	case "customer_types":
		if req.IsReseller && req.IsRepeat {
			writeError(w, http.StatusBadRequest, "invalid_flags", "เลือกได้เพียงอย่างใดอย่างหนึ่งระหว่าง รีเซล และ ซื้อซ้ำ")
			return
		}
		var item customerTypeDimension
		err := pool.QueryRow(ctx,
			`UPDATE customer_types SET label_th = $1, is_reseller = $2, is_repeat = $3 WHERE id = $4
			 RETURNING id, code, label_th, is_reseller, is_repeat`,
			label, req.IsReseller, req.IsRepeat, id,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.IsReseller, &item.IsRepeat)
		if handleErr("update customer type", err) {
			return
		}
		writeData(w, http.StatusOK, item)

	case "relationship_types":
		var item relationshipTypeDimension
		err := pool.QueryRow(ctx,
			`UPDATE relationship_types SET label_th = $1 WHERE id = $2
			 RETURNING id, code, label_th`,
			label, id,
		).Scan(&item.ID, &item.Code, &item.LabelTH)
		if handleErr("update relationship type", err) {
			return
		}
		writeData(w, http.StatusOK, item)

	case "delivery_channels":
		var item deliveryChannelDimension
		err := pool.QueryRow(ctx,
			`UPDATE delivery_channels SET label_th = $1, needs_tracking = $2 WHERE id = $3
			 RETURNING id, code, label_th, needs_tracking`,
			label, req.NeedsTracking, id,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.NeedsTracking)
		if handleErr("update delivery channel", err) {
			return
		}
		writeData(w, http.StatusOK, item)

	case "payment_methods":
		kind := strings.TrimSpace(req.Kind)
		if kind == "" {
			kind = "bank"
		}
		switch kind {
		case "bank", "cash", "wallet", "deposit", "admin", "other":
		default:
			writeError(w, http.StatusBadRequest, "invalid_kind", "ประเภทวิธีชำระเงินไม่ถูกต้อง")
			return
		}
		var item paymentMethodDimension
		err := pool.QueryRow(ctx,
			`UPDATE payment_methods SET label_th = $1, kind = $2 WHERE id = $3
			 RETURNING id, code, label_th, kind`,
			label, kind, id,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.Kind)
		if handleErr("update payment method", err) {
			return
		}
		writeData(w, http.StatusOK, item)

	case "sales_sources":
		var item salesSourceDimension
		err := pool.QueryRow(ctx,
			`UPDATE sales_sources SET label_th = $1 WHERE id = $2
			 RETURNING id, code, label_th`,
			label, id,
		).Scan(&item.ID, &item.Code, &item.LabelTH)
		if handleErr("update sales source", err) {
			return
		}
		writeData(w, http.StatusOK, item)

	case "disposition_types":
		isNeg := true
		if req.IsNegative != nil {
			isNeg = *req.IsNegative
		}
		var item dispositionTypeDimension
		err := pool.QueryRow(ctx,
			`UPDATE disposition_types SET label_th = $1, is_negative = $2 WHERE id = $3
			 RETURNING id, code, label_th, is_negative`,
			label, isNeg, id,
		).Scan(&item.ID, &item.Code, &item.LabelTH, &item.IsNegative)
		if handleErr("update disposition type", err) {
			return
		}
		writeData(w, http.StatusOK, item)

	default:
		writeError(w, http.StatusBadRequest, "invalid_group", "ไม่พบกลุ่มเงื่อนไขที่ระบุ")
	}
}
