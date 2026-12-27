-- +goose Up
-- Non-enumerable random URL slugs for customers.
--
-- A numeric id in /customers/{id} invites scraping/enumeration (walk 1..N and
-- pull every customer record). Each customer gets a random, non-sequential
-- slug prefixed with "cus-" (10 lowercase hex chars from gen_random_uuid()).
-- It is generated once on insert and never rewritten on rename.

ALTER TABLE customers
    ADD COLUMN slug text;

UPDATE customers
   SET slug = 'cus-' || substr(md5(gen_random_uuid()::text), 1, 10)
 WHERE slug IS NULL;

ALTER TABLE customers
    ALTER COLUMN slug SET DEFAULT ('cus-' || substr(md5(gen_random_uuid()::text), 1, 10)),
    ALTER COLUMN slug SET NOT NULL;

CREATE UNIQUE INDEX customers_slug_key ON customers (slug);

ALTER TABLE customers
    ADD CONSTRAINT customers_slug_format
        CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

COMMENT ON COLUMN customers.slug IS
    'Stable non-enumerable URL key (cus-<10 hex>). Generated once on insert and never rewritten on rename.';

-- +goose Down
ALTER TABLE customers DROP CONSTRAINT IF EXISTS customers_slug_format;
DROP INDEX IF EXISTS customers_slug_key;
ALTER TABLE customers DROP COLUMN IF EXISTS slug;
