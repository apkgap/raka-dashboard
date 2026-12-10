-- +goose Up
-- Provenance for curated catalog data imported from public brand/vendor pages.
-- These columns describe where a product record and its reference image came
-- from. They never describe the color/variant of a unit that was actually sold.

ALTER TABLE products
    ADD COLUMN source_url        text,
    ADD COLUMN image_source_url  text,
    ADD COLUMN source_checked_at timestamptz;

ALTER TABLE products
    ADD CONSTRAINT products_source_url_https
        CHECK (source_url IS NULL OR source_url LIKE 'https://%'),
    ADD CONSTRAINT products_image_source_url_https
        CHECK (image_source_url IS NULL OR image_source_url LIKE 'https://%');

COMMENT ON COLUMN products.source_url IS
    'Public product page used to verify model, list price, and available colors.';
COMMENT ON COLUMN products.image_source_url IS
    'Public URL of the catalog reference image. Not evidence of the sold unit color.';

-- +goose Down
ALTER TABLE products
    DROP CONSTRAINT IF EXISTS products_image_source_url_https,
    DROP CONSTRAINT IF EXISTS products_source_url_https;

ALTER TABLE products
    DROP COLUMN IF EXISTS source_checked_at,
    DROP COLUMN IF EXISTS image_source_url,
    DROP COLUMN IF EXISTS source_url;