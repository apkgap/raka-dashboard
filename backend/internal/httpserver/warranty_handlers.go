package httpserver

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"
)

type warrantySection struct {
	Title string   `json:"title"`
	Items []string `json:"items"`
}

type warrantyPolicy struct {
	ShopName     string            `json:"shop_name"`
	DocTitle     string            `json:"doc_title"`
	DocCode      string            `json:"doc_code"`
	WarrantyDays int               `json:"warranty_days"`
	IntroText    string            `json:"intro_text"`
	Sections     []warrantySection `json:"sections"`
	FooterNote   string            `json:"footer_note"`
	ContactText  string            `json:"contact_text"`
	UpdatedAt    *time.Time        `json:"updated_at,omitempty"`
}

func (s *Server) handleGetWarrantyPolicy(w http.ResponseWriter, r *http.Request) {
	var p warrantyPolicy
	var sectionsRaw []byte
	err := s.pool.QueryRow(r.Context(), `
SELECT shop_name, doc_title, doc_code, warranty_days, intro_text, sections, footer_note, contact_text, updated_at
FROM warranty_policy
WHERE id = 1`).Scan(&p.ShopName, &p.DocTitle, &p.DocCode, &p.WarrantyDays, &p.IntroText, &sectionsRaw, &p.FooterNote, &p.ContactText, &p.UpdatedAt)
	if err != nil {
		s.log.Error("get warranty policy", "error", err)
		writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถโหลดเงื่อนไขการรับประกันได้")
		return
	}
	if len(sectionsRaw) > 0 {
		_ = json.Unmarshal(sectionsRaw, &p.Sections)
	}
	if p.Sections == nil {
		p.Sections = []warrantySection{}
	}
	writeData(w, http.StatusOK, p)
}

func (s *Server) handleUpdateWarrantyPolicy(w http.ResponseWriter, r *http.Request) {
	var req warrantyPolicy
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "รูปแบบข้อมูลไม่ถูกต้อง")
		return
	}

	req.ShopName = strings.TrimSpace(req.ShopName)
	req.DocTitle = strings.TrimSpace(req.DocTitle)
	req.DocCode = strings.TrimSpace(req.DocCode)
	req.IntroText = strings.TrimSpace(req.IntroText)
	req.FooterNote = strings.TrimSpace(req.FooterNote)
	req.ContactText = strings.TrimSpace(req.ContactText)

	if req.ShopName == "" {
		req.ShopName = "RAKA GADGET"
	}
	if req.DocTitle == "" {
		req.DocTitle = "เงื่อนไขและข้อกำหนดการรับประกันสินค้า"
	}
	if req.DocCode == "" {
		req.DocCode = "RK-WR-14D"
	}
	if req.WarrantyDays <= 0 || req.WarrantyDays > 3650 {
		writeError(w, http.StatusBadRequest, "invalid_warranty_days", "จำนวนวันรับประกันต้องอยู่ระหว่าง 1 ถึง 3,650 วัน")
		return
	}

	cleanSections := make([]warrantySection, 0, len(req.Sections))
	for _, sec := range req.Sections {
		title := strings.TrimSpace(sec.Title)
		items := make([]string, 0, len(sec.Items))
		for _, it := range sec.Items {
			if t := strings.TrimSpace(it); t != "" {
				items = append(items, t)
			}
		}
		if title == "" && len(items) == 0 {
			continue
		}
		cleanSections = append(cleanSections, warrantySection{
			Title: title,
			Items: items,
		})
	}
	sectionsJSON, err := json.Marshal(cleanSections)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "encode_error", "ไม่สามารถบันทึกหมวดหมู่เงื่อนไขได้")
		return
	}

	var updatedAt *time.Time
	err = s.pool.QueryRow(r.Context(), `
INSERT INTO warranty_policy (id, shop_name, doc_title, doc_code, warranty_days, intro_text, sections, footer_note, contact_text, updated_at)
VALUES (1, $1, $2, $3, $4, $5, $6::jsonb, $7, $8, now())
ON CONFLICT (id) DO UPDATE SET
  shop_name     = EXCLUDED.shop_name,
  doc_title     = EXCLUDED.doc_title,
  doc_code      = EXCLUDED.doc_code,
  warranty_days = EXCLUDED.warranty_days,
  intro_text    = EXCLUDED.intro_text,
  sections      = EXCLUDED.sections,
  footer_note   = EXCLUDED.footer_note,
  contact_text  = EXCLUDED.contact_text,
  updated_at    = now()
RETURNING updated_at`,
		req.ShopName, req.DocTitle, req.DocCode, req.WarrantyDays, req.IntroText, string(sectionsJSON), req.FooterNote, req.ContactText,
	).Scan(&updatedAt)
	if err != nil {
		s.log.Error("update warranty policy", "error", err)
		writeError(w, http.StatusInternalServerError, "db_error", "ไม่สามารถบันทึกเงื่อนไขการรับประกันได้")
		return
	}

	req.Sections = cleanSections
	req.UpdatedAt = updatedAt
	writeData(w, http.StatusOK, req)
}
