-- +goose Up
-- Local product image.
--
-- products.image_url points at the page we found the product on, which is a
-- remote URL: hotlinking it breaks when the shop moves an image, and it leaks
-- our traffic to them. image_path is the file we actually serve, relative to
-- backend/assets/product-images.
--
-- The webp extension is not enforced in SQL because the column is a path, not a
-- format: a future optimizer may switch to avif without a migration.

ALTER TABLE products ADD COLUMN image_path text;

ALTER TABLE products
    ADD CONSTRAINT products_image_path_safe
        CHECK (image_path IS NULL OR image_path ~ '^[a-zA-Z0-9][a-zA-Z0-9._-]*$');

COMMENT ON COLUMN products.image_path IS
    'File name under backend/assets/product-images that the API serves at /media/products/{name}.';

-- +goose Down
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_image_path_safe;
ALTER TABLE products DROP COLUMN IF EXISTS image_path;
