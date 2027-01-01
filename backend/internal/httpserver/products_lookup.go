package httpserver

import (
	"context"
	"net/http"
	"strings"
)

type productLookupMatch struct {
	productListItem
	MatchType string `json:"match_type"`
}

func (s *productService) LookupByCode(ctx context.Context, rawCode string, limit int) ([]productLookupMatch, error) {
	code := strings.TrimSpace(rawCode)
	if code == "" {
		return []productLookupMatch{}, nil
	}
	if limit <= 0 || limit > 20 {
		limit = 10
	}

	pattern := "%" + escapeLike(code) + "%"
	rows, err := s.pool.Query(ctx, `
SELECT `+productListColumns+`,
       CASE
           WHEN lower(COALESCE(p.sku, '')) = lower($1) THEN 'exact_sku'
           WHEN lower(COALESCE(p.sku, '')) LIKE lower($2) ESCAPE '\' THEN 'sku'
           ELSE 'name'
       END AS match_type
FROM products p
`+productSalesAggregate+`
WHERE p.deleted_at IS NULL
  AND (
      lower(COALESCE(p.sku, '')) = lower($1)
      OR lower(COALESCE(p.sku, '')) LIKE lower($2) ESCAPE '\'
      OR lower(COALESCE(p.model, '')) LIKE lower($2) ESCAPE '\'
      OR lower(p.name) LIKE lower($2) ESCAPE '\'
  )
ORDER BY
    CASE
        WHEN lower(COALESCE(p.sku, '')) = lower($1) THEN 0
        WHEN lower(COALESCE(p.sku, '')) LIKE lower($2) ESCAPE '\' THEN 1
        WHEN lower(COALESCE(p.model, '')) LIKE lower($2) ESCAPE '\' THEN 2
        ELSE 3
    END,
    CASE WHEN p.status = 'active' THEN 0 ELSE 1 END,
    p.name
LIMIT $3`, code, pattern, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	matches := make([]productLookupMatch, 0, limit)
	for rows.Next() {
		var m productLookupMatch
		if err := rows.Scan(
			&m.ID, &m.Slug, &m.Name, &m.SKU, &m.Brand, &m.Model,
			&m.Category, &m.Type, &m.Status, &m.PriceSatang, &m.CostSatang,
			&m.CostSource, &m.ImagePath, &m.StockQty, &m.StockTracked, &m.LowStockThreshold,
			&m.AllowOversell, &m.MarginBP, &m.UnitsSold, &m.RevenueSatang,
			&m.LastSoldOn, &m.MatchType,
		); err != nil {
			return nil, err
		}
		matches = append(matches, m)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return matches, nil
}

func escapeLike(input string) string {
	replacer := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)
	return replacer.Replace(input)
}

func (s *Server) handleProductLookup(w http.ResponseWriter, r *http.Request) {
	code := strings.TrimSpace(r.URL.Query().Get("code"))
	if code == "" {
		writeData(w, http.StatusOK, map[string]any{"code": "", "items": []productLookupMatch{}})
		return
	}

	items, err := s.products.LookupByCode(r.Context(), code, 10)
	if err != nil {
		s.salesFailure(w, "lookup product by code", err)
		return
	}
	writeData(w, http.StatusOK, map[string]any{
		"code":  code,
		"items": items,
	})
}
