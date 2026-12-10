-- +goose Up
-- Purchase receipts: vendor-side documents that record what was bought and at
-- what cost. They are intentionally decoupled from inventory: inserting a
-- receipt never changes products.stock_qty or product_variants.stock_qty.
-- Receiving stock is a later, explicit stock_movements row (type 'receive')
-- that can be linked back through purchase_receipt_lines.stock_movement_id.
--
-- All money is BIGINT satang. Quantities are integer units.

CREATE TABLE purchase_receipts (
    id                  bigserial PRIMARY KEY,
    receipt_no          text NOT NULL UNIQUE
                        CHECK (btrim(receipt_no) <> ''),
    vendor_name         text NOT NULL
                        CHECK (btrim(vendor_name) <> ''),
    vendor_tax_id       text,
    vendor_document_no  text,
    source              text NOT NULL DEFAULT 'manual'
                        CHECK (source IN ('manual', 'import', 'legacy')),
    source_ref          text,
    received_at         timestamptz NOT NULL,
    currency            char(3) NOT NULL DEFAULT 'THB'
                        CHECK (currency = upper(currency)),
    subtotal_satang     bigint NOT NULL DEFAULT 0 CHECK (subtotal_satang >= 0),
    discount_satang     bigint NOT NULL DEFAULT 0 CHECK (discount_satang >= 0),
    shipping_satang     bigint NOT NULL DEFAULT 0 CHECK (shipping_satang >= 0),
    total_satang        bigint NOT NULL DEFAULT 0 CHECK (total_satang >= 0),
    note                text,
    received_by         bigint REFERENCES users(id) ON DELETE SET NULL,
    created_by          bigint NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    idempotency_key     text UNIQUE,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT purchase_receipts_total_matches_parts
        CHECK (total_satang = subtotal_satang - discount_satang + shipping_satang)
);

CREATE INDEX idx_purchase_receipts_received_at
    ON purchase_receipts (received_at DESC);
CREATE INDEX idx_purchase_receipts_vendor_name
    ON purchase_receipts (lower(btrim(vendor_name)));

-- A vendor document number is the natural idempotency key for a paper or PDF
-- receipt. Names are compared case- and whitespace-insensitively because the
-- same vendor is often typed differently across imports.
CREATE UNIQUE INDEX uq_purchase_receipts_vendor_document
    ON purchase_receipts (lower(btrim(vendor_name)), vendor_document_no)
    WHERE vendor_document_no IS NOT NULL;

-- External source identity for imported receipts (for example a row id from a
-- supplier export). Kept separate from the vendor's own document number.
CREATE UNIQUE INDEX uq_purchase_receipts_source_ref
    ON purchase_receipts (source, source_ref)
    WHERE source_ref IS NOT NULL;

CREATE TABLE purchase_receipt_lines (
    id                  bigserial PRIMARY KEY,
    receipt_id          bigint NOT NULL
                        REFERENCES purchase_receipts(id) ON DELETE CASCADE,
    line_no             integer NOT NULL CHECK (line_no > 0),
    product_id          bigint NOT NULL
                        REFERENCES products(id) ON DELETE RESTRICT,
    variant_id          bigint
                        REFERENCES product_variants(id) ON DELETE RESTRICT,
    name_snapshot       text NOT NULL
                        CHECK (btrim(name_snapshot) <> ''),
    sku_snapshot        text,
    vendor_sku          text,
    qty                 integer NOT NULL CHECK (qty > 0),
    unit_cost_satang    bigint NOT NULL CHECK (unit_cost_satang >= 0),
    line_cost_satang    bigint GENERATED ALWAYS AS (unit_cost_satang * qty) STORED,
    stock_movement_id   bigint
                        REFERENCES stock_movements(id) ON DELETE SET NULL,
    note                text,
    created_at          timestamptz NOT NULL DEFAULT now(),
    UNIQUE (receipt_id, line_no)
);

CREATE INDEX idx_purchase_receipt_lines_receipt
    ON purchase_receipt_lines (receipt_id);
CREATE INDEX idx_purchase_receipt_lines_product
    ON purchase_receipt_lines (product_id);
CREATE INDEX idx_purchase_receipt_lines_variant
    ON purchase_receipt_lines (variant_id);

-- One receipt line may be fulfilled by at most one stock movement, and one
-- stock movement may satisfy at most one receipt line. This keeps the future
-- receiving link unambiguous without creating any stock rows here.
CREATE UNIQUE INDEX uq_purchase_receipt_lines_stock_movement
    ON purchase_receipt_lines (stock_movement_id)
    WHERE stock_movement_id IS NOT NULL;

-- Allow a composite foreign key so a line cannot pair a variant with a
-- different product. product_variants.id is already unique on its own; this
-- extra key exists only to make (variant_id, product_id) referencable.
ALTER TABLE product_variants
    ADD CONSTRAINT uq_product_variants_id_product UNIQUE (id, product_id);

ALTER TABLE purchase_receipt_lines
    ADD CONSTRAINT fk_purchase_receipt_lines_variant_product
    FOREIGN KEY (variant_id, product_id)
    REFERENCES product_variants (id, product_id)
    ON DELETE RESTRICT;

CREATE TRIGGER trg_purchase_receipts_updated_at
    BEFORE UPDATE ON purchase_receipts
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Header subtotal must equal the sum of its lines. The check is deferred so a
-- header and its lines can be inserted in any order inside one transaction,
-- while a committed receipt can never disagree with its lines.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION assert_purchase_receipt_lines_total() RETURNS trigger AS $$
DECLARE
    v_receipt_id bigint;
    v_receipt_ids bigint[];
    v_subtotal   bigint;
    v_line_total bigint;
BEGIN
    IF TG_TABLE_NAME = 'purchase_receipt_lines' THEN
        IF TG_OP = 'DELETE' THEN
            v_receipt_ids := ARRAY[OLD.receipt_id];
        ELSIF TG_OP = 'UPDATE' AND OLD.receipt_id <> NEW.receipt_id THEN
            v_receipt_ids := ARRAY[OLD.receipt_id, NEW.receipt_id];
        ELSE
            v_receipt_ids := ARRAY[NEW.receipt_id];
        END IF;
    ELSE
        v_receipt_ids := ARRAY[NEW.id];
    END IF;

    FOREACH v_receipt_id IN ARRAY v_receipt_ids LOOP
        SELECT r.subtotal_satang
          INTO v_subtotal
          FROM purchase_receipts r
         WHERE r.id = v_receipt_id;

        IF NOT FOUND THEN
            CONTINUE;
        END IF;

        SELECT COALESCE(SUM(l.line_cost_satang), 0)::bigint
          INTO v_line_total
          FROM purchase_receipt_lines l
         WHERE l.receipt_id = v_receipt_id;

        IF v_line_total <> v_subtotal THEN
            RAISE EXCEPTION 'purchase_receipt_subtotal_mismatch: receipt % subtotal %, lines %',
                v_receipt_id, v_subtotal, v_line_total
                USING ERRCODE = 'check_violation';
        END IF;
    END LOOP;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;
-- +goose StatementEnd

CREATE CONSTRAINT TRIGGER trg_purchase_receipt_lines_total
    AFTER INSERT OR DELETE OR UPDATE OF receipt_id, qty, unit_cost_satang
    ON purchase_receipt_lines
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION assert_purchase_receipt_lines_total();

CREATE CONSTRAINT TRIGGER trg_purchase_receipts_subtotal_total
    AFTER INSERT OR UPDATE OF subtotal_satang
    ON purchase_receipts
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION assert_purchase_receipt_lines_total();

COMMENT ON TABLE purchase_receipts IS
    'Vendor inbound documents. Recording a receipt does not change stock.';
COMMENT ON TABLE purchase_receipt_lines IS
    'Receipt line costs in satang. stock_movement_id is reserved for a later explicit receiving step.';

-- +goose Down
DROP TRIGGER IF EXISTS trg_purchase_receipts_subtotal_total
    ON purchase_receipts;
DROP TRIGGER IF EXISTS trg_purchase_receipt_lines_total
    ON purchase_receipt_lines;
DROP FUNCTION IF EXISTS assert_purchase_receipt_lines_total();

DROP TRIGGER IF EXISTS trg_purchase_receipts_updated_at
    ON purchase_receipts;

ALTER TABLE purchase_receipt_lines
    DROP CONSTRAINT IF EXISTS fk_purchase_receipt_lines_variant_product;

ALTER TABLE product_variants
    DROP CONSTRAINT IF EXISTS uq_product_variants_id_product;

DROP TABLE IF EXISTS purchase_receipt_lines;
DROP TABLE IF EXISTS purchase_receipts;
