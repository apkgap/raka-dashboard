# Curated product manifest

`manifest.json` holds the four public-catalog products delegated to this task.
It contains catalog facts only: model identity, cost, list price, source URLs,
and available colors. It intentionally contains **no sale dates, quantities,
COGS allocations, receipts, or stock movements**.

## Run

Run from `backend/`, after `003_product_provenance.sql` and
`004_catalog_colors.sql` are applied:

```bash
export DATABASE_URL="postgres://..."

# dry run: reads the catalog, writes nothing
go run ./cmd/import-products -manifest data/products/manifest.json

# apply updates to existing products
go run ./cmd/import-products -manifest data/products/manifest.json -apply

# also create products that have no unambiguous match
go run ./cmd/import-products -manifest data/products/manifest.json -apply -create
```

The command prints a JSON report. Exit code 1 means a product was blocked, the
run failed, or the transaction was rolled back.

## Amounts

- `cost_satang` is the RAKA purchase cost in THB satang.
- `list_satang` becomes both `products.price_satang` and
  `products.regular_price_satang`.
- `sale_satang: null` means the importer does not manage the sale price.
- No floats are used anywhere; 1 THB = 100 satang.

## Identity rules

1. Exact SKU match wins. SKU is never overwritten, so an existing catalog SKU is
   preserved.
2. Otherwise, exactly one product must match the normalized `brand` + `model`
   pair. If two or more match, the whole run is blocked instead of picking one.
3. If nothing matches, the product is blocked unless `-create` is passed.
4. Names are never fuzzy-matched. Matching a color is exact after normalizing
   case and whitespace.

## Stock and variants

- The importer never writes `stock_qty`, never inserts `stock_movements`, and
  never changes an existing stock quantity.
- Existing `product_variants` are inspected by their `color`/`colour` attribute.
  The manifest records whether each source-confirmed color is matched, missing,
  or duplicated. The importer never creates a variant from a catalog color.
- Source-confirmed colors are stored in `products.catalog_colors` (migration
  `004`). That column describes the model's available colors, not the color of
  any sold unit.
- `sold_unit_color` must be `null`. A public catalog page can confirm available
  colors, but it cannot confirm which color a particular sold unit was.

## Provenance and images

- `products.source_url`, `products.image_source_url`, and
  `products.source_checked_at` record the public evidence.
- Local copies live in `backend/assets/product-images/`; see the adjacent
  `SOURCES.md` for the exact product and image URLs. `local_image_path` is
  repository-relative and is validated by the loader.
- `products.image_url` is set to the public image URL. Reference images are
  model evidence only, not evidence of the color of a sold unit.

## Audit

Applied updates insert an `audit_log` row with `action = 'product.import'` and
the changed columns. Dry runs and second identical runs write nothing because
only real diffs are patched.