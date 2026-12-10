-- +goose Up
-- Say "unknown" instead of "0".
--
-- Two numbers on a product mean something different from what a zero suggests:
--
--   cost_satang = 0    the row came from the workbook, which recorded no cost.
--                      Rendering that as ฿0 makes the margin look like 100%.
--   stock_qty   = 0    nothing was ever counted for this product. The import
--                      deliberately writes no stock movements, so a red
--                      "out of stock" badge on 134 rows is a lie.
--
-- Both get an explicit state column instead of overloading zero.

ALTER TABLE products
    ADD COLUMN cost_source text NOT NULL DEFAULT 'unknown',
    ADD COLUMN stock_tracked boolean NOT NULL DEFAULT true;

ALTER TABLE products
    ADD CONSTRAINT products_cost_source_values
        CHECK (cost_source IN ('unknown', 'sale_lines', 'workbook', 'manual'));

COMMENT ON COLUMN products.cost_source IS
    'Where cost_satang came from. unknown means nobody knows yet, so margin must not be shown.';
COMMENT ON COLUMN products.stock_tracked IS
    'false = stock was never counted for this row (imported catalog). Stock 0 then means "not counted", not "sold out".';

-- Cost that came from actual sale lines during the backfill.
UPDATE products p
   SET cost_source = 'sale_lines'
 WHERE p.cost_satang > 0
   AND EXISTS (SELECT 1 FROM order_items oi WHERE oi.product_id = p.id);

-- Everything else still carries a 0 we cannot vouch for.
UPDATE products
   SET cost_source = 'unknown'
 WHERE cost_satang = 0;

-- Rows with no stock movement at all were never counted.
UPDATE products p
   SET stock_tracked = false
 WHERE NOT EXISTS (SELECT 1 FROM stock_movements sm WHERE sm.product_id = p.id);

-- +goose Down
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_cost_source_values;
ALTER TABLE products
    DROP COLUMN IF EXISTS stock_tracked,
    DROP COLUMN IF EXISTS cost_source;
