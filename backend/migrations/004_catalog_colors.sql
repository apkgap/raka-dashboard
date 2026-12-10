-- +goose Up
ALTER TABLE products
    ADD COLUMN catalog_colors text[] NOT NULL DEFAULT '{}',
    ADD CONSTRAINT products_catalog_colors_no_null_elements
        CHECK (array_position(catalog_colors, NULL::text) IS NULL);

COMMENT ON COLUMN products.catalog_colors IS
    'Manufacturer-listed color options for this model, independent of the color or availability of a sold unit.';

-- +goose Down
ALTER TABLE products
    DROP CONSTRAINT IF EXISTS products_catalog_colors_no_null_elements,
    DROP COLUMN IF EXISTS catalog_colors;
