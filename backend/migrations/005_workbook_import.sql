-- +goose Up
-- Historical workbook backfill support.
--
-- This migration adds only additive structures. It does not touch customers,
-- products, orders, payments, or stock. The importer that uses these tables is
-- backend/imports/sales_workbook.sql.
--
-- workbook_imports / workbook_import_rows
--   Every normalized sheet row of a workbook is archived verbatim, keyed by the
--   SHA-256 of the original file plus (sheet_name, row_number). The archive is
--   append-only: UPDATE and DELETE are rejected by trigger so a later import can
--   never rewrite history. A content hash therefore identifies exactly one row
--   set, and the importer refuses to reuse a hash for different rows.
--
-- workbook_customer_keys / workbook_product_keys
--   The workbook identifies customers and products with text keys, while
--   customers.legacy_id / products.legacy_id are bigint. These two tables hold
--   the internal text-key mapping instead of overloading the legacy_id columns,
--   so existing rows are never edited and repeated imports resolve the same
--   record. A product mapping may be 'snapshot', which records that a name was
--   deliberately left unlinked (composite/bundle name, or ambiguous catalog
--   match) and must not be retried on the next import.

CREATE TABLE workbook_imports (
    id              bigserial PRIMARY KEY,
    source_name     text NOT NULL
                    CHECK (btrim(source_name) <> ''),
    content_sha256  text NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT workbook_imports_content_sha256_key UNIQUE (content_sha256),
    CONSTRAINT workbook_imports_content_sha256_format
        CHECK (content_sha256 ~ '^[0-9a-f]{64}$')
);

COMMENT ON TABLE workbook_imports IS
    'One row per archived workbook file. Append-only; content_sha256 is its identity.';
COMMENT ON COLUMN workbook_imports.content_sha256 IS
    'Lowercase hex SHA-256 of the original workbook bytes.';
COMMENT ON COLUMN workbook_imports.source_name IS
    'Original file name as supplied by the operator, for audit only.';

CREATE TABLE workbook_import_rows (
    id          bigserial PRIMARY KEY,
    import_id   bigint NOT NULL
                REFERENCES workbook_imports(id) ON DELETE RESTRICT,
    sheet_name  text NOT NULL
                CHECK (btrim(sheet_name) <> ''),
    row_number  integer NOT NULL
                CHECK (row_number > 0),
    payload     jsonb NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT workbook_import_rows_row_key UNIQUE (import_id, sheet_name, row_number)
);

CREATE INDEX idx_workbook_import_rows_import_id
    ON workbook_import_rows (import_id, sheet_name, row_number);

CREATE INDEX idx_workbook_import_rows_payload
    ON workbook_import_rows USING gin (payload jsonb_path_ops);

COMMENT ON TABLE workbook_import_rows IS
    'Verbatim normalized payload of every sheet row in workbook_imports. Append-only.';
COMMENT ON COLUMN workbook_import_rows.payload IS
    'Normalized sheet row exactly as handed to the importer; never rewritten.';

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION workbook_archive_append_only() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'workbook_archive_append_only: % on % is not allowed',
        TG_OP, TG_TABLE_NAME
        USING HINT = 'Archive tables preserve history; insert a new workbook version instead.';
END;
$$ LANGUAGE plpgsql;
-- +goose StatementEnd

CREATE TRIGGER trg_workbook_imports_append_only
    BEFORE UPDATE OR DELETE ON workbook_imports
    FOR EACH ROW EXECUTE FUNCTION workbook_archive_append_only();

CREATE TRIGGER trg_workbook_import_rows_append_only
    BEFORE UPDATE OR DELETE ON workbook_import_rows
    FOR EACH ROW EXECUTE FUNCTION workbook_archive_append_only();

CREATE TABLE workbook_customer_keys (
    customer_key    text PRIMARY KEY
                    CHECK (btrim(customer_key) <> ''),
    customer_id     bigint NOT NULL
                    REFERENCES customers(id) ON DELETE RESTRICT,
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_workbook_customer_keys_customer
    ON workbook_customer_keys (customer_id);

COMMENT ON TABLE workbook_customer_keys IS
    'Maps a legacy workbook customer key to the customer row it resolved to. A customer is reached through at most one key.';

CREATE TABLE workbook_product_keys (
    product_key       text PRIMARY KEY
                      CHECK (btrim(product_key) <> ''),
    product_name      text NOT NULL
                      CHECK (btrim(product_name) <> ''),
    product_id        bigint
                      REFERENCES products(id) ON DELETE RESTRICT,
    resolution        text NOT NULL
                      CHECK (resolution IN ('linked', 'created', 'snapshot')),
    catalog_eligible  boolean NOT NULL,
    created_at        timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT workbook_product_keys_resolution_target
        CHECK ((resolution = 'snapshot') = (product_id IS NULL)),
    CONSTRAINT workbook_product_keys_created_is_eligible
        CHECK (resolution <> 'created' OR catalog_eligible)
);

CREATE INDEX idx_workbook_product_keys_product
    ON workbook_product_keys (product_id);

COMMENT ON TABLE workbook_product_keys IS
    'Maps a normalized legacy product name to a catalog product, or records that it stays an unlinked historical snapshot.';
COMMENT ON COLUMN workbook_product_keys.resolution IS
    'linked = exactly one existing product name match; created = one archived product row was added; snapshot = intentionally unlinked.';
COMMENT ON COLUMN workbook_product_keys.catalog_eligible IS
    'Whether the source row looked like a single sellable item. Composite names are never catalog linked.';

-- +goose Down
DROP TRIGGER IF EXISTS trg_workbook_import_rows_append_only ON workbook_import_rows;
DROP TRIGGER IF EXISTS trg_workbook_imports_append_only ON workbook_imports;
DROP FUNCTION IF EXISTS workbook_archive_append_only();

DROP TABLE IF EXISTS workbook_product_keys;
DROP TABLE IF EXISTS workbook_customer_keys;
DROP TABLE IF EXISTS workbook_import_rows;
DROP TABLE IF EXISTS workbook_imports;