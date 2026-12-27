package httpserver

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Sentinels the product handlers turn into contract error codes. Everything
// else is a 500.
var (
	errProductNotFound   = errors.New("product not found")
	errSKUTaken          = errors.New("sku already in use")
	errInsufficientStock = errors.New("stock would go below zero")
	errStockOutOfRange   = errors.New("stock quantity out of range")
)

// productService holds the ad-hoc SQL for the products catalogue and its stock
// ledger. sqlc is not installed for this surface, so the queries are
// hand-written like salesService.
type productService struct {
	pool *pgxpool.Pool
	loc  *time.Location
}

func newProductService(pool *pgxpool.Pool) *productService {
	return &productService{pool: pool, loc: bangkokLocation()}
}

// rowScanner is satisfied by both pgx.Row and pgx.Rows, so one scan helper
// serves the list, the detail and the single-row reads.
type rowScanner interface {
	Scan(dest ...any) error
}

func (s *productService) formatTimestamp(value *time.Time) *string {
	if value == nil {
		return nil
	}
	formatted := value.In(s.loc).Format(time.RFC3339)
	return &formatted
}

// ---------------------------------------------------------------------------
// Payloads
// ---------------------------------------------------------------------------

// productListItem is the product summary shared by GET /products and the
// detail payload. Contract order: identity, catalogue, pricing, stock, sales.
type productListItem struct {
	ID                int64   `json:"id"`
	Slug              string  `json:"slug"`
	Name              string  `json:"name"`
	SKU               *string `json:"sku"`
	Brand             *string `json:"brand"`
	Model             *string `json:"model"`
	Category          *string `json:"category"`
	Type              string  `json:"type"`
	Status            string  `json:"status"`
	PriceSatang       int64   `json:"price_satang"`
	CostSatang        int64   `json:"cost_satang"`
	CostSource        string  `json:"cost_source"`
	ImagePath         *string `json:"image_path"`
	StockQty          int32   `json:"stock_qty"`
	StockTracked      bool    `json:"stock_tracked"`
	LowStockThreshold int32   `json:"low_stock_threshold"`
	AllowOversell     bool    `json:"allow_oversell"`
	MarginBP          int64   `json:"margin_bp"`
	UnitsSold         int64   `json:"units_sold"`
	RevenueSatang     int64   `json:"revenue_satang"`
	LastSoldOn        *string `json:"last_sold_on"`
}

// productRecord is the list item plus the provenance columns. The embedded
// list item keeps the list fields first in the JSON object.
type productRecord struct {
	productListItem
	RegularPriceSatang int64    `json:"regular_price_satang"`
	SalePriceSatang    *int64   `json:"sale_price_satang"`
	ImageURL           *string  `json:"image_url"`
	SourceURL          *string  `json:"source_url"`
	CatalogColors      []string `json:"catalog_colors"`
	CreatedAt          *string  `json:"created_at"`
	UpdatedAt          *string  `json:"updated_at"`
}

type productPayload struct {
	Product *productRecord `json:"product"`
}

type productVariant struct {
	ID          int64           `json:"id"`
	SKU         *string         `json:"sku"`
	Attributes  json.RawMessage `json:"attributes"`
	PriceSatang int64           `json:"price_satang"`
	CostSatang  int64           `json:"cost_satang"`
	StockQty    int32           `json:"stock_qty"`
}

type stockMovement struct {
	ID         int64   `json:"id"`
	Type       string  `json:"type"`
	QtyDelta   int32   `json:"qty_delta"`
	StockAfter int32   `json:"stock_after"`
	Reason     *string `json:"reason"`
	CreatedAt  *string `json:"created_at"`
	OrderID    *int64  `json:"order_id"`
}

type productOrderLine struct {
	OrderID         int64   `json:"order_id"`
	OrderNo         string  `json:"order_no"`
	SaleDay         *string `json:"sale_day"`
	Qty             int32   `json:"qty"`
	LinePriceSatang int64   `json:"line_price_satang"`
	LineCostSatang  int64   `json:"line_cost_satang"`
}

type productDetailPayload struct {
	Product   *productRecord     `json:"product"`
	Variants  []productVariant   `json:"variants"`
	Movements []stockMovement    `json:"movements"`
	Orders    []productOrderLine `json:"orders"`
}

type stockAdjustmentPayload struct {
	Product  *productRecord `json:"product"`
	Movement *stockMovement `json:"movement"`
}

type facetValue struct {
	Value string `json:"value"`
	Count int64  `json:"count"`
}

type productFacetsPayload struct {
	Categories []facetValue `json:"categories"`
	Brands     []facetValue `json:"brands"`
	Statuses   []facetValue `json:"statuses"`
}

// productAuditState is the before/after snapshot written to audit_log.
type productAuditState struct {
	Name               string  `json:"name"`
	SKU                *string `json:"sku"`
	Brand              *string `json:"brand"`
	Model              *string `json:"model"`
	Category           *string `json:"category"`
	Type               string  `json:"type"`
	Status             string  `json:"status"`
	PriceSatang        int64   `json:"price_satang"`
	CostSatang         int64   `json:"cost_satang"`
	RegularPriceSatang int64   `json:"regular_price_satang"`
	LowStockThreshold  int32   `json:"low_stock_threshold"`
	AllowOversell      bool    `json:"allow_oversell"`
	StockQty           int32   `json:"stock_qty"`
}

func (p *productRecord) auditState() productAuditState {
	return productAuditState{
		Name:               p.Name,
		SKU:                p.SKU,
		Brand:              p.Brand,
		Model:              p.Model,
		Category:           p.Category,
		Type:               p.Type,
		Status:             p.Status,
		PriceSatang:        p.PriceSatang,
		CostSatang:         p.CostSatang,
		RegularPriceSatang: p.RegularPriceSatang,
		LowStockThreshold:  p.LowStockThreshold,
		AllowOversell:      p.AllowOversell,
		StockQty:           p.StockQty,
	}
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

// productSalesAggregate rolls the lifetime sold units, revenue and last sale
// day up per product in one pass, so the list never becomes N+1 queries.
// Cancelled and refunded orders do not count as sales.
const productSalesAggregate = `
LEFT JOIN (
    SELECT oi.product_id,
           SUM(oi.qty)::bigint AS units_sold,
           SUM(oi.line_price_satang)::bigint AS revenue_satang,
           MAX((o.sale_date AT TIME ZONE 'Asia/Bangkok')::date) AS last_sold_on
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE oi.product_id IS NOT NULL
      AND o.status NOT IN ('cancelled', 'refunded')
    GROUP BY oi.product_id
) sales ON sales.product_id = p.id`

const productListColumns = `p.id, p.slug, p.name, p.sku, p.brand, p.model, p.category, p.type, p.status,
       p.price_satang, p.cost_satang, p.cost_source, p.image_path, p.stock_qty, p.stock_tracked,
       p.low_stock_threshold, p.allow_oversell,
       CASE WHEN p.price_satang = 0 THEN 0
            ELSE (p.price_satang - p.cost_satang) * 10000 / p.price_satang END AS margin_bp,
       COALESCE(sales.units_sold, 0)::bigint AS units_sold,
       COALESCE(sales.revenue_satang, 0)::bigint AS revenue_satang,
       to_char(sales.last_sold_on, 'YYYY-MM-DD') AS last_sold_on`

const productRecordColumns = productListColumns + `,
       p.regular_price_satang, p.sale_price_satang, p.image_url,
       p.source_url, p.catalog_colors, p.created_at, p.updated_at`

const productAuditColumns = `SELECT name, sku, brand, model, category, type, status,
       price_satang, cost_satang, regular_price_satang, low_stock_threshold,
       allow_oversell, stock_qty
FROM products WHERE id = $1 AND deleted_at IS NULL`

func scanProductListItem(row rowScanner) (productListItem, error) {
	var item productListItem
	err := row.Scan(&item.ID, &item.Slug, &item.Name, &item.SKU, &item.Brand, &item.Model,
		&item.Category, &item.Type, &item.Status, &item.PriceSatang, &item.CostSatang,
		&item.CostSource, &item.ImagePath, &item.StockQty, &item.StockTracked, &item.LowStockThreshold,
		&item.AllowOversell, &item.MarginBP, &item.UnitsSold, &item.RevenueSatang,
		&item.LastSoldOn)
	return item, err
}

func (s *productService) scanProductRecord(row rowScanner) (*productRecord, error) {
	var record productRecord
	var createdAt, updatedAt time.Time

	err := row.Scan(&record.ID, &record.Slug, &record.Name, &record.SKU, &record.Brand,
		&record.Model, &record.Category, &record.Type, &record.Status, &record.PriceSatang,
		&record.CostSatang, &record.CostSource, &record.ImagePath, &record.StockQty,
		&record.StockTracked,
		&record.LowStockThreshold, &record.AllowOversell, &record.MarginBP,
		&record.UnitsSold, &record.RevenueSatang, &record.LastSoldOn,
		&record.RegularPriceSatang, &record.SalePriceSatang, &record.ImageURL,
		&record.SourceURL, &record.CatalogColors, &createdAt, &updatedAt)
	if err != nil {
		return nil, err
	}

	if record.CatalogColors == nil {
		record.CatalogColors = []string{}
	}
	record.CreatedAt = s.formatTimestamp(&createdAt)
	record.UpdatedAt = s.formatTimestamp(&updatedAt)
	return &record, nil
}

func (s *productService) productRecordByID(ctx context.Context, db dbHandle, id int64) (*productRecord, error) {
	query := `SELECT ` + productRecordColumns + `
FROM products p` + productSalesAggregate + `
WHERE p.id = $1 AND p.deleted_at IS NULL`

	record, err := s.scanProductRecord(db.QueryRow(ctx, query, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errProductNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("product %d: %w", id, err)
	}
	return record, nil
}

func (s *productService) productAuditState(ctx context.Context, db dbHandle, id int64, forUpdate bool) (*productAuditState, error) {
	query := productAuditColumns
	if forUpdate {
		query += " FOR UPDATE"
	}

	var state productAuditState
	err := db.QueryRow(ctx, query, id).Scan(&state.Name, &state.SKU, &state.Brand, &state.Model,
		&state.Category, &state.Type, &state.Status, &state.PriceSatang, &state.CostSatang,
		&state.RegularPriceSatang, &state.LowStockThreshold, &state.AllowOversell, &state.StockQty)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errProductNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("product %d audit state: %w", id, err)
	}
	return &state, nil
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

func (s *productService) productListWhere(params productListParams) (string, []any) {
	clauses := []string{"p.deleted_at IS NULL"}
	args := make([]any, 0, 6)

	add := func(clause string, value any) {
		args = append(args, value)
		clauses = append(clauses, fmt.Sprintf(clause, len(args)))
	}

	if params.query != "" {
		args = append(args, params.query)
		placeholder := len(args)
		clauses = append(clauses, fmt.Sprintf(
			`(p.name ILIKE '%%' || $%d || '%%' OR COALESCE(p.sku, '') ILIKE '%%' || $%d || '%%'`+
				` OR COALESCE(p.model, '') ILIKE '%%' || $%d || '%%')`,
			placeholder, placeholder, placeholder))
	}
	if params.status != "" {
		add(`p.status = $%d`, params.status)
	}
	if params.category != "" {
		add(`p.category = $%d`, params.category)
	}
	if params.brand != "" {
		add(`p.brand = $%d`, params.brand)
	}
	switch params.stock {
	case "low":
		clauses = append(clauses, "p.stock_qty <= p.low_stock_threshold")
	case "out":
		clauses = append(clauses, "p.stock_qty <= 0")
	}

	return " WHERE " + strings.Join(clauses, " AND "), args
}

func (s *productService) Products(ctx context.Context, params productListParams) (*pagePayload[productListItem], error) {
	where, args := s.productListWhere(params)

	var total int64
	if err := s.pool.QueryRow(ctx, `SELECT count(*) FROM products p`+where, args...).Scan(&total); err != nil {
		return nil, fmt.Errorf("count products: %w", err)
	}

	orderBy := "p.name " + sqlDir(params.dir, "ASC") + ", p.id ASC"
	switch params.sort {
	case "brand":
		orderBy = "COALESCE(p.brand, '') " + sqlDir(params.dir, "ASC") + ", p.name ASC, p.id ASC"
	case "price":
		orderBy = "p.price_satang " + sqlDir(params.dir, "DESC") + ", p.name ASC, p.id ASC"
	case "cost":
		orderBy = "p.cost_satang " + sqlDir(params.dir, "DESC") + ", p.name ASC, p.id ASC"
	case "sold":
		orderBy = "COALESCE(sales.qty_sold, 0) " + sqlDir(params.dir, "DESC") + ", p.name ASC, p.id ASC"
	case "revenue":
		orderBy = "COALESCE(sales.revenue_satang, 0) " + sqlDir(params.dir, "DESC") + ", p.name ASC, p.id ASC"
	case "stock":
		orderBy = "p.stock_qty " + sqlDir(params.dir, "ASC") + ", p.name ASC, p.id ASC"
	case "status":
		orderBy = "p.status " + sqlDir(params.dir, "ASC") + ", p.name ASC, p.id ASC"
	}

	query := `SELECT ` + productListColumns + `
FROM products p` + productSalesAggregate + where + " ORDER BY " + orderBy +
		fmt.Sprintf(" LIMIT $%d OFFSET $%d", len(args)+1, len(args)+2)
	pageArgs := append(append([]any{}, args...), params.limit, (params.page-1)*params.limit)

	items, err := collectRows(ctx, s.pool, query, pageArgs, func(row pgx.Rows) (productListItem, error) {
		return scanProductListItem(row)
	})
	if err != nil {
		return nil, fmt.Errorf("list products: %w", err)
	}

	return &pagePayload[productListItem]{
		Items: items,
		Page:  params.page,
		Limit: params.limit,
		Total: total,
	}, nil
}

// ---------------------------------------------------------------------------
// Facets
// ---------------------------------------------------------------------------

func (s *productService) Facets(ctx context.Context) (*productFacetsPayload, error) {
	categories, err := s.facetsFor(ctx, "category")
	if err != nil {
		return nil, err
	}
	brands, err := s.facetsFor(ctx, "brand")
	if err != nil {
		return nil, err
	}
	statuses, err := s.facetsFor(ctx, "status")
	if err != nil {
		return nil, err
	}

	return &productFacetsPayload{
		Categories: categories,
		Brands:     brands,
		Statuses:   statuses,
	}, nil
}

// facetsFor counts one low-cardinality products column. column comes from the
// fixed facetColumn map below, never from request input.
func (s *productService) facetsFor(ctx context.Context, column string) ([]facetValue, error) {
	query := `SELECT ` + column + `, count(*)::bigint
FROM products
WHERE deleted_at IS NULL AND ` + column + ` IS NOT NULL AND btrim(` + column + `) <> ''
GROUP BY ` + column + `
ORDER BY count(*) DESC, ` + column + ` ASC`

	items, err := collectRows(ctx, s.pool, query, nil, func(row pgx.Rows) (facetValue, error) {
		var item facetValue
		err := row.Scan(&item.Value, &item.Count)
		return item, err
	})
	if err != nil {
		return nil, fmt.Errorf("product %s facets: %w", column, err)
	}
	return items, nil
}

// ---------------------------------------------------------------------------
// Detail
// ---------------------------------------------------------------------------

// ProductByRef resolves a product slug, then loads the full record.
// Raw numeric ids are rejected to prevent catalog enumeration.
func (s *productService) ProductByRef(ctx context.Context, ref string) (*productDetailPayload, error) {
	record, err := s.productRecordByRef(ctx, ref)
	if err != nil {
		return nil, err
	}
	return s.productDetail(ctx, *record)
}

// ResolveID maps a product slug route parameter to the numeric id used by
// mutation handlers. Raw numeric ids are rejected.
func (s *productService) ResolveID(ctx context.Context, ref string) (int64, error) {
	record, err := s.productRecordByRef(ctx, ref)
	if err != nil {
		return 0, err
	}
	return record.ID, nil
}

func (s *productService) Product(ctx context.Context, id int64) (*productDetailPayload, error) {
	record, err := s.productRecordByID(ctx, s.pool, id)
	if err != nil {
		return nil, err
	}
	return s.productDetail(ctx, *record)
}

func (s *productService) productDetail(ctx context.Context, record productRecord) (*productDetailPayload, error) {
	id := record.ID

	variants, err := collectRows(ctx, s.pool,
		`SELECT id, sku, attributes, price_satang, cost_satang, stock_qty
		 FROM product_variants WHERE product_id = $1 ORDER BY id`,
		[]any{id},
		func(row pgx.Rows) (productVariant, error) {
			var item productVariant
			var attributes []byte
			if err := row.Scan(&item.ID, &item.SKU, &attributes, &item.PriceSatang, &item.CostSatang, &item.StockQty); err != nil {
				return item, err
			}
			if len(attributes) == 0 {
				attributes = []byte("{}")
			}
			item.Attributes = json.RawMessage(attributes)
			return item, nil
		})
	if err != nil {
		return nil, fmt.Errorf("product %d variants: %w", id, err)
	}

	movements, err := collectRows(ctx, s.pool,
		`SELECT id, type, qty_delta, stock_after, reason, created_at, order_id
		 FROM stock_movements WHERE product_id = $1
		 ORDER BY created_at DESC, id DESC LIMIT 50`,
		[]any{id},
		func(row pgx.Rows) (stockMovement, error) {
			var item stockMovement
			var createdAt time.Time
			if err := row.Scan(&item.ID, &item.Type, &item.QtyDelta, &item.StockAfter, &item.Reason, &createdAt, &item.OrderID); err != nil {
				return item, err
			}
			item.CreatedAt = s.formatTimestamp(&createdAt)
			return item, nil
		})
	if err != nil {
		return nil, fmt.Errorf("product %d movements: %w", id, err)
	}

	orders, err := collectRows(ctx, s.pool,
		`SELECT o.id, o.order_no,
		        to_char((o.sale_date AT TIME ZONE 'Asia/Bangkok')::date, 'YYYY-MM-DD'),
		        oi.qty, oi.line_price_satang, oi.line_cost_satang
		 FROM order_items oi
		 JOIN orders o ON o.id = oi.order_id
		 WHERE oi.product_id = $1 AND o.status NOT IN ('cancelled', 'refunded')
		 ORDER BY o.sale_date DESC, oi.id DESC LIMIT 20`,
		[]any{id},
		func(row pgx.Rows) (productOrderLine, error) {
			var item productOrderLine
			err := row.Scan(&item.OrderID, &item.OrderNo, &item.SaleDay, &item.Qty,
				&item.LinePriceSatang, &item.LineCostSatang)
			return item, err
		})
	if err != nil {
		return nil, fmt.Errorf("product %d orders: %w", id, err)
	}

	return &productDetailPayload{
		Product:   &record,
		Variants:  variants,
		Movements: movements,
		Orders:    orders,
	}, nil
}

// ---------------------------------------------------------------------------
// Create / update
// ---------------------------------------------------------------------------

// skuTaken answers the case-insensitive uniqueness check the contract requires.
// Soft-deleted rows keep their unique index entry, so they count too.
func (s *productService) skuTaken(ctx context.Context, db dbHandle, sku string, excludeID int64) (bool, error) {
	var taken bool
	err := db.QueryRow(ctx,
		`SELECT EXISTS (SELECT 1 FROM products WHERE lower(sku) = lower($1) AND id <> $2)`,
		sku, excludeID).Scan(&taken)
	if err != nil {
		return false, fmt.Errorf("check sku: %w", err)
	}
	return taken, nil
}

// writeProductAudit appends one products audit_log row inside the caller's
// transaction.
func writeProductAudit(ctx context.Context, tx pgx.Tx, action string, entityID int64, before, after any, actor *int64) error {
	return writeAudit(ctx, tx, action, "product", entityID, before, after, actor)
}

func (s *productService) CreateProduct(ctx context.Context, fields productFields, actor *int64) (*productRecord, error) {
	sku := fields.SKU.trimmed()

	status := "active"
	if fields.Status.present {
		status = fields.Status.value
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin product create: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if sku != nil {
		taken, err := s.skuTaken(ctx, tx, *sku, 0)
		if err != nil {
			return nil, err
		}
		if taken {
			return nil, errSKUTaken
		}
	}

	name := ""
	if fields.Name.trimmed() != nil {
		name = *fields.Name.trimmed()
	}
	slugBase := slugify(name)

	var id int64
	for attempt := 1; attempt <= 20; attempt++ {
		candidate := slugBase
		if attempt > 1 {
			candidate = fmt.Sprintf("%s-%d", slugBase, attempt)
		}
		costSource := "unknown"
		if fields.CostSatang.orZero() > 0 {
			costSource = "manual"
		}
		err = tx.QueryRow(ctx, `INSERT INTO products (
        slug, name, sku, brand, model, category, type, status,
        price_satang, cost_satang, cost_source, regular_price_satang,
        low_stock_threshold, allow_oversell
    ) VALUES ($1, $2, $3, $4, $5, $6, 'simple', $7, $8, $9, $10, $11, $12, $13)
    RETURNING id`,
			candidate, fields.Name.trimmed(), sku, fields.Brand.trimmed(), fields.Model.trimmed(),
			fields.Category.trimmed(), status, fields.PriceSatang.orZero(), fields.CostSatang.orZero(),
			costSource, fields.RegularPriceSatang.orZero(), int32(fields.LowStockThreshold.orZero()),
			fields.AllowOversell.value).Scan(&id)
		if err == nil {
			break
		}
		if isUniqueViolation(err) && !strings.Contains(err.Error(), "slug") {
			return nil, errSKUTaken
		}
		if !isUniqueViolation(err) {
			return nil, fmt.Errorf("insert product: %w", err)
		}
	}
	if err != nil {
		return nil, fmt.Errorf("insert product: %w", err)
	}

	record, err := s.productRecordByID(ctx, tx, id)
	if err != nil {
		return nil, err
	}

	after := record.auditState()
	if err := writeProductAudit(ctx, tx, "product.create", id, nil, after, actor); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit product create: %w", err)
	}
	return record, nil
}

func (s *productService) UpdateProduct(ctx context.Context, id int64, fields productFields, actor *int64) (*productRecord, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin product update: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	before, err := s.productAuditState(ctx, tx, id, true)
	if err != nil {
		return nil, err
	}

	assignments := make([]string, 0, 11)
	args := make([]any, 0, 12)

	set := func(column string, value any) {
		args = append(args, value)
		assignments = append(assignments, fmt.Sprintf("%s = $%d", column, len(args)))
	}

	if fields.Name.present {
		set("name", fields.Name.trimmed())
	}
	if fields.SKU.present {
		sku := fields.SKU.trimmed()
		if sku != nil {
			taken, err := s.skuTaken(ctx, tx, *sku, id)
			if err != nil {
				return nil, err
			}
			if taken {
				return nil, errSKUTaken
			}
		}
		// A null or blank sku clears the column; it is never stored as ''.
		set("sku", sku)
	}
	if fields.Brand.present {
		set("brand", fields.Brand.trimmed())
	}
	if fields.Model.present {
		set("model", fields.Model.trimmed())
	}
	if fields.Category.present {
		set("category", fields.Category.trimmed())
	}
	if fields.PriceSatang.present {
		set("price_satang", fields.PriceSatang.value)
	}
	if fields.CostSatang.present {
		set("cost_satang", fields.CostSatang.value)
		if fields.CostSatang.value > 0 {
			set("cost_source", "manual")
		} else {
			set("cost_source", "unknown")
		}
	}
	if fields.RegularPriceSatang.present {
		set("regular_price_satang", fields.RegularPriceSatang.value)
	}
	if fields.LowStockThreshold.present {
		set("low_stock_threshold", int32(fields.LowStockThreshold.value))
	}
	if fields.AllowOversell.present {
		set("allow_oversell", fields.AllowOversell.value)
	}
	if fields.Status.present {
		set("status", fields.Status.value)
	}

	// An empty patch writes nothing and leaves no audit row behind.
	if len(assignments) == 0 {
		return s.productRecordByID(ctx, tx, id)
	}

	query := "UPDATE products SET " + strings.Join(assignments, ", ") +
		fmt.Sprintf(" WHERE id = $%d AND deleted_at IS NULL", len(args)+1)
	tag, err := tx.Exec(ctx, query, append(args, id)...)
	if isUniqueViolation(err) {
		return nil, errSKUTaken
	}
	if err != nil {
		return nil, fmt.Errorf("update product %d: %w", id, err)
	}
	if tag.RowsAffected() != 1 {
		return nil, errProductNotFound
	}

	after, err := s.productAuditState(ctx, tx, id, false)
	if err != nil {
		return nil, err
	}
	if err := writeProductAudit(ctx, tx, "product.update", id, before, after, actor); err != nil {
		return nil, err
	}

	record, err := s.productRecordByID(ctx, tx, id)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit product %d update: %w", id, err)
	}
	return record, nil
}

// ---------------------------------------------------------------------------
// Stock
// ---------------------------------------------------------------------------

// wouldOversell is the pre-check the contract asks for: the trigger enforces
// the same rule, but the API answers 409 before any row is inserted.
func wouldOversell(stockQty, qtyDelta int32, allowOversell bool) bool {
	if allowOversell {
		return false
	}
	return int64(stockQty)+int64(qtyDelta) < 0
}

// maxStockQty is the products.stock_qty INTEGER ceiling.
const maxStockQty = math.MaxInt32

func (s *productService) AdjustStock(ctx context.Context, id int64, qtyDelta int32, reason *string, actor *int64) (*stockAdjustmentPayload, error) {
	if qtyDelta == 0 {
		return nil, errStockOutOfRange
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin stock adjustment: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var stockQty int32
	var allowOversell bool
	err = tx.QueryRow(ctx,
		`SELECT stock_qty, allow_oversell FROM products WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
		id).Scan(&stockQty, &allowOversell)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errProductNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("read product %d stock: %w", id, err)
	}

	if wouldOversell(stockQty, qtyDelta, allowOversell) {
		return nil, errInsufficientStock
	}
	if int64(stockQty)+int64(qtyDelta) > maxStockQty {
		return nil, errStockOutOfRange
	}

	// Counting stock once means the row is tracked from now on, so a later
	// zero is a real zero instead of "never counted".
	if _, err := tx.Exec(ctx,
		`UPDATE products SET stock_tracked = true WHERE id = $1 AND NOT stock_tracked`,
		id); err != nil {
		return nil, fmt.Errorf("mark product %d tracked: %w", id, err)
	}

	// The BEFORE INSERT trigger computes stock_after and updates
	// products.stock_qty, so this is the whole write.
	var movement stockMovement
	var createdAt time.Time
	err = tx.QueryRow(ctx,
		`INSERT INTO stock_movements (product_id, type, qty_delta, reason, created_by)
		 VALUES ($1, 'adjustment', $2, $3, $4)
		 RETURNING id, type, qty_delta, stock_after, reason, created_at, order_id`,
		id, qtyDelta, reason, actor).
		Scan(&movement.ID, &movement.Type, &movement.QtyDelta, &movement.StockAfter,
			&movement.Reason, &createdAt, &movement.OrderID)
	if isInsufficientStockError(err) {
		return nil, errInsufficientStock
	}
	if err != nil {
		return nil, fmt.Errorf("insert stock movement for product %d: %w", id, err)
	}
	movement.CreatedAt = s.formatTimestamp(&createdAt)

	auditAfter := map[string]any{
		"stock_qty":   stockQty + qtyDelta,
		"qty_delta":   qtyDelta,
		"movement_id": movement.ID,
	}
	if err := writeProductAudit(ctx, tx, "product.stock_adjust", id,
		map[string]any{"stock_qty": stockQty}, auditAfter, actor); err != nil {
		return nil, err
	}

	record, err := s.productRecordByID(ctx, tx, id)
	if err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit stock adjustment for product %d: %w", id, err)
	}

	return &stockAdjustmentPayload{Product: record, Movement: &movement}, nil
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

// isInsufficientStockError recognises the trigger's guard in case a concurrent
// writer won the race after our own pre-check.
func isInsufficientStockError(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && strings.Contains(pgErr.Message, "insufficient_stock")
}

// slugify builds the readable URL key: lowercase, accents dropped, runs of
// anything else collapsed to a single dash. A name with no Latin characters
// yields "", which the caller replaces with a numeric fallback.
func slugify(name string) string {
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
		slug = "product"
	}
	return slug
}

// productRecordByRef resolves a product by its slug only.
// Raw numeric ids are rejected to prevent catalog enumeration.
func (s *productService) productRecordByRef(ctx context.Context, ref string) (*productRecord, error) {
	ref = strings.TrimSpace(ref)
	if ref == "" {
		return nil, errProductNotFound
	}
	query := `SELECT ` + productRecordColumns + `
FROM products p` + productSalesAggregate + `
WHERE p.slug = $1 AND p.deleted_at IS NULL`
	record, err := s.scanProductRecord(s.pool.QueryRow(ctx, query, ref))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, errProductNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("product %q: %w", ref, err)
	}
	return record, nil
}
