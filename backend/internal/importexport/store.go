package importexport

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Querier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}

type PGStore struct {
	q Querier
}

func NewPGStore(q Querier) *PGStore {
	return &PGStore{q: q}
}

var _ Store = (*PGStore)(nil)

// The importer accepts a pool for dry runs and a transaction for applies.
var _ Querier = (*pgxpool.Pool)(nil)

const productColumns = `
	id, sku, name, brand, model, category,
	price_satang, regular_price_satang, sale_price_satang, cost_satang,
	image_url, source_url, image_source_url, source_checked_at, catalog_colors,
	spec, spec_source_url, image_path`

func (s *PGStore) FindBySKU(ctx context.Context, sku string) ([]CatalogProduct, error) {
	rows, err := s.q.Query(ctx, `
		SELECT`+productColumns+`
		  FROM products
		 WHERE deleted_at IS NULL
		   AND (sku = $1 OR lower(btrim(sku)) = lower(btrim($1)))
		 ORDER BY (sku = $1) DESC, id`, sku)
	if err != nil {
		return nil, err
	}
	return scanProducts(rows)
}

func (s *PGStore) FindByBrandModel(ctx context.Context, brand, model string) ([]CatalogProduct, error) {
	rows, err := s.q.Query(ctx, `
		SELECT`+productColumns+`
		  FROM products
		 WHERE deleted_at IS NULL
		   AND brand IS NOT NULL
		   AND model IS NOT NULL
		   AND regexp_replace(lower(btrim(brand)), '\s+', ' ', 'g') = $1
		   AND regexp_replace(lower(btrim(model)), '\s+', ' ', 'g') = $2
		 ORDER BY id`, normalizeKey(brand), normalizeKey(model))
	if err != nil {
		return nil, err
	}
	return scanProducts(rows)
}

func (s *PGStore) ListVariants(ctx context.Context, productID int64) ([]CatalogVariant, error) {
	rows, err := s.q.Query(ctx, `
		SELECT id, sku, attributes
		  FROM product_variants
		 WHERE product_id = $1
		 ORDER BY id`, productID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var variants []CatalogVariant
	for rows.Next() {
		var variant CatalogVariant
		var raw []byte
		if err := rows.Scan(&variant.ID, &variant.SKU, &raw); err != nil {
			return nil, err
		}
		if len(raw) > 0 {
			if err := json.Unmarshal(raw, &variant.Attributes); err != nil {
				return nil, fmt.Errorf("decode variant %d attributes: %w", variant.ID, err)
			}
		}
		variants = append(variants, variant)
	}
	return variants, rows.Err()
}

func (s *PGStore) CreateProduct(ctx context.Context, product NewProduct) (int64, error) {
	// slug is NOT NULL and unique, and a failed INSERT would abort the whole
	// import transaction in Postgres. So pick a free slug with a SELECT first,
	// then do exactly one INSERT.
	slug, err := s.freeSlug(ctx, slugifyName(product.Name))
	if err != nil {
		return 0, err
	}

	var id int64
	err = s.q.QueryRow(ctx, `
		INSERT INTO products (
			slug, sku, name, type, price_satang, regular_price_satang, sale_price_satang,
			cost_satang, category, brand, model, image_url, source_url,
			image_source_url, source_checked_at, catalog_colors, spec, spec_source_url,
			image_path
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
		RETURNING id`,
		slug, product.SKU, product.Name, product.Type, product.PriceSatang,
		product.RegularPriceSatang, product.SalePriceSatang, product.CostSatang,
		product.Category, product.Brand, product.Model, product.ImageURL,
		product.SourceURL, product.ImageSourceURL, product.SourceCheckedAt,
		emptyIfNil(product.CatalogColors), emptySpec(product.Spec), nullIfBlank(product.SpecSourceURL),
		nullIfBlank(product.ImagePath),
	).Scan(&id)
	if err != nil {
		return 0, err
	}
	return id, nil
}

// freeSlug returns base, or base-2, base-3 ... until the slug is unused.
func (s *PGStore) freeSlug(ctx context.Context, base string) (string, error) {
	for attempt := 1; attempt <= 60; attempt++ {
		candidate := base
		if attempt > 1 {
			candidate = base + "-" + strconv.Itoa(attempt)
		}
		var exists bool
		if err := s.q.QueryRow(ctx,
			`SELECT EXISTS (SELECT 1 FROM products WHERE slug = $1)`, candidate).Scan(&exists); err != nil {
			return "", fmt.Errorf("check slug %q: %w", candidate, err)
		}
		if !exists {
			return candidate, nil
		}
	}
	return "", fmt.Errorf("no free slug for %q after 60 attempts", base)
}

func slugifyName(name string) string {
	var builder strings.Builder
	lastDash := false
	for _, r := range strings.ToLower(name) {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			builder.WriteRune(r)
			lastDash = false
		case r == ' ' || r == '-' || r == '_' || r == '/' || r == '.':
			if !lastDash && builder.Len() > 0 {
				builder.WriteByte('-')
				lastDash = true
			}
		}
	}
	slug := strings.Trim(builder.String(), "-")
	if slug == "" {
		return "product"
	}
	return slug
}

// writableProductColumns deliberately excludes stock_qty, type, and sku.
// Updating cost or price must never move inventory or rename identity.
var writableProductColumns = map[string]struct{}{
	"name":                 {},
	"brand":                {},
	"model":                {},
	"category":             {},
	"price_satang":         {},
	"regular_price_satang": {},
	"sale_price_satang":    {},
	"cost_satang":          {},
	"image_url":            {},
	"source_url":           {},
	"image_source_url":     {},
	"source_checked_at":    {},
	"catalog_colors":       {},
	"spec":                 {},
	"spec_source_url":      {},
	"image_path":           {},
}

func (s *PGStore) UpdateProduct(ctx context.Context, id int64, patch ProductPatch) error {
	if patch.Empty() {
		return nil
	}

	assignments := make([]string, 0, len(patch.Values))
	args := make([]any, 0, len(patch.Values)+1)
	for _, value := range patch.Values {
		if _, ok := writableProductColumns[value.Column]; !ok {
			return fmt.Errorf("refusing to update non-whitelisted product column %q", value.Column)
		}
		args = append(args, value.Value)
		assignments = append(assignments, fmt.Sprintf("%s = $%d", value.Column, len(args)))
	}
	args = append(args, id)

	query := "UPDATE products SET " + strings.Join(assignments, ", ") +
		fmt.Sprintf(" WHERE id = $%d AND deleted_at IS NULL", len(args))

	tag, err := s.q.Exec(ctx, query, args...)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return fmt.Errorf("update product %d: expected 1 row, got %d", id, tag.RowsAffected())
	}

	if _, err := s.q.Exec(ctx, `
		INSERT INTO audit_log (action, entity, entity_id, after)
		VALUES ('product.import', 'product', $1, $2::jsonb)`,
		strconv.FormatInt(id, 10), auditPayload(patch),
	); err != nil {
		return fmt.Errorf("audit product %d: %w", id, err)
	}
	return nil
}

func auditPayload(patch ProductPatch) string {
	changed := make(map[string]any, len(patch.Values))
	for _, value := range patch.Values {
		changed[value.Column] = value.Value
	}
	payload, err := json.Marshal(map[string]any{"changed": changed})
	if err != nil {
		return "{}"
	}
	return string(payload)
}

func scanProducts(rows pgx.Rows) ([]CatalogProduct, error) {
	defer rows.Close()

	var products []CatalogProduct
	for rows.Next() {
		var product CatalogProduct
		if err := rows.Scan(
			&product.ID, &product.SKU, &product.Name, &product.Brand,
			&product.Model, &product.Category, &product.PriceSatang,
			&product.RegularPriceSatang, &product.SalePriceSatang,
			&product.CostSatang, &product.ImageURL, &product.SourceURL,
			&product.ImageSourceURL, &product.SourceCheckedAt,
			&product.CatalogColors, &product.Spec, &product.SpecSourceURL,
			&product.ImagePath,
		); err != nil {
			return nil, err
		}
		products = append(products, product)
	}
	return products, rows.Err()
}

func nullIfBlank(value string) any {
	if value == "" {
		return nil
	}
	return value
}

// The manifest may omit a list or a spec map. The columns are NOT NULL with an
// empty default, so an absent value has to be sent as empty, never as NULL.
func emptyIfNil(values []string) []string {
	if values == nil {
		return []string{}
	}
	return values
}

func emptySpec(spec map[string]string) map[string]string {
	if spec == nil {
		return map[string]string{}
	}
	return spec
}
