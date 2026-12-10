-- +goose Up
-- Readable product URLs.
--
-- A numeric id in the address bar invites enumeration (walk /products/1..N and
-- copy the catalog), and it tells nobody what the page is. slug holds a stable
-- readable key derived from the name once, at insert time; it is never rebuilt
-- on rename, so a link survives an edit.
--
-- Rows whose name has no Latin characters get "p-<id>", because a Thai name
-- slugifies to nothing.

ALTER TABLE products ADD COLUMN slug text;

UPDATE products
   SET slug = NULLIF(
           btrim(
               regexp_replace(
                   regexp_replace(lower(btrim(name)), '[^a-z0-9]+', '-', 'g'),
                   '^-+|-+$', '', 'g'
               ),
               '-'
           ),
           ''
       );

UPDATE products
   SET slug = 'p-' || id
 WHERE slug IS NULL;

-- Two products may share a name, so the first keeps the clean slug and later
-- rows get a numeric suffix in id order.
-- Suffix with the row id rather than a running number: a product literally
-- named "Foo 2" already slugs to foo-2, so a positional suffix would collide
-- with it.
WITH ranked AS (
    SELECT id, slug, row_number() OVER (PARTITION BY slug ORDER BY id) AS position
    FROM products
)
UPDATE products p
   SET slug = r.slug || '-' || p.id
  FROM ranked r
 WHERE p.id = r.id AND r.position > 1;

ALTER TABLE products
    ALTER COLUMN slug SET NOT NULL;

CREATE UNIQUE INDEX products_slug_key ON products (slug);

ALTER TABLE products
    ADD CONSTRAINT products_slug_format
        CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

COMMENT ON COLUMN products.slug IS
    'Stable readable URL key. Derived from the name when the row is created and never rewritten on rename.';

-- +goose Down
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_slug_format;
DROP INDEX IF EXISTS products_slug_key;
ALTER TABLE products DROP COLUMN IF EXISTS slug;