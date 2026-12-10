-- +goose Up
-- Catalog specs.
--
-- The workbook only carries a sale line name, so every catalog fact a shop
-- needs (switch type, connection, weight, battery, sensor, layout) had nowhere
-- to live. spec holds verified facts from the manufacturer or distributor page,
-- spec_source_url is the page those facts were read from.
--
-- spec stays behind a source URL on purpose: a fact without a citation cannot
-- be told apart from a guess, and a guess about specs becomes a wrong answer to
-- a customer.

ALTER TABLE products
    ADD COLUMN spec jsonb NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN spec_source_url text;

ALTER TABLE products
    ADD CONSTRAINT products_spec_is_object
        CHECK (jsonb_typeof(spec) = 'object'),
    ADD CONSTRAINT products_spec_source_https
        CHECK (spec_source_url IS NULL OR spec_source_url LIKE 'https://%'),
    ADD CONSTRAINT products_spec_needs_source
        CHECK (spec = '{}'::jsonb OR spec_source_url IS NOT NULL);

COMMENT ON COLUMN products.spec IS
    'Verified catalog facts as a flat JSON object, for example {"switch":"magnetic","connection":"2.4GHz / wired"}.';
COMMENT ON COLUMN products.spec_source_url IS
    'Page the spec facts were read from. Required whenever spec is not empty.';

-- +goose Down
ALTER TABLE products
    DROP CONSTRAINT IF EXISTS products_spec_needs_source,
    DROP CONSTRAINT IF EXISTS products_spec_source_https,
    DROP CONSTRAINT IF EXISTS products_spec_is_object;

ALTER TABLE products
    DROP COLUMN IF EXISTS spec_source_url,
    DROP COLUMN IF EXISTS spec;