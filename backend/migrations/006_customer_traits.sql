-- +goose Up
-- Customer/deal condition tables ported from sales_report_fb_chats.xlsx.
--
-- The workbook carries seven conditions that were previously unmodelled:
-- gender, price negotiation grade, urgency grade, talk grade, customer type,
-- preferred delivery channel, preferred payment method. Each one becomes its
-- own dimension table so the value is a real foreign key instead of free text.
-- Each grade table also carries the rule that makes the grade actionable
-- (margin floor, delivery SLA, prepayment requirement).
--
-- chat_threads separates the Facebook chat label from the customer identity.
-- The workbook identifies a sale by chat label ("Anuwat JL (Order 2)") while
-- the CRM sheet identifies the person ("Anuwat JL"); 63 of 202 sale rows carry
-- such a suffix, so the label cannot be the customer key.
--
-- order_dispositions holds the workbook sheet that records chats which never
-- became an order (refund, no stock, blocked, personal chat, ...).

-- ---------------------------------------------------------------------------
-- Dimension tables
-- ---------------------------------------------------------------------------

CREATE TABLE genders (
    id          smallserial PRIMARY KEY,
    code        text NOT NULL UNIQUE CHECK (code IN ('M', 'F', 'U')),
    label_th    text NOT NULL CHECK (btrim(label_th) <> ''),
    sort_rank   smallint NOT NULL DEFAULT 0
);

COMMENT ON TABLE genders IS
    'Gender as declared by the customer. U = not disclosed.';

CREATE TABLE price_grades (
    id                      smallserial PRIMARY KEY,
    code                    char(1) NOT NULL UNIQUE CHECK (code IN ('A', 'B', 'C', 'D', 'E', 'F')),
    label_th                text NOT NULL CHECK (btrim(label_th) <> ''),
    description             text,
    rounds_min              smallint CHECK (rounds_min IS NULL OR rounds_min >= 0),
    rounds_max              smallint CHECK (rounds_max IS NULL OR rounds_max >= 0),
    typical_discount_satang bigint CHECK (typical_discount_satang IS NULL OR typical_discount_satang >= 0),
    min_margin_pct          numeric(5, 2) NOT NULL DEFAULT 0 CHECK (min_margin_pct >= 0 AND min_margin_pct <= 100),
    severity                smallint NOT NULL CHECK (severity >= 0),
    CONSTRAINT price_grades_rounds_order
        CHECK (rounds_max IS NULL OR rounds_min IS NULL OR rounds_max >= rounds_min)
);

COMMENT ON TABLE price_grades IS
    'How hard the customer bargains. A = pays full price, F = bargains without intent to buy.';
COMMENT ON COLUMN price_grades.min_margin_pct IS
    'Lowest gross margin still allowed when selling to this grade; POS refuses below it.';

CREATE TABLE urgency_grades (
    id          smallserial PRIMARY KEY,
    code        char(1) NOT NULL UNIQUE CHECK (code IN ('A', 'B', 'C', 'D', 'E', 'F')),
    label_th    text NOT NULL CHECK (btrim(label_th) <> ''),
    description text,
    sla_hours   smallint NOT NULL CHECK (sla_hours > 0),
    severity    smallint NOT NULL CHECK (severity >= 0)
);

COMMENT ON TABLE urgency_grades IS
    'How impatient the customer is while waiting for delivery. sla_hours is the delivery promise for this grade.';

CREATE TABLE talk_grades (
    id                  smallserial PRIMARY KEY,
    code                char(1) NOT NULL UNIQUE CHECK (code IN ('A', 'B', 'C', 'D', 'E', 'F')),
    label_th            text NOT NULL CHECK (btrim(label_th) <> ''),
    description         text,
    risk_level          text NOT NULL DEFAULT 'none' CHECK (risk_level IN ('none', 'watch', 'block')),
    requires_prepayment boolean NOT NULL DEFAULT false,
    severity            smallint NOT NULL CHECK (severity >= 0)
);

COMMENT ON TABLE talk_grades IS
    'How easy the conversation is. E/F are the grades that burn time or lose money.';
COMMENT ON COLUMN talk_grades.requires_prepayment IS
    'Prepaid in full before an order is accepted; set for grades that cancel after ordering.';

CREATE TABLE customer_types (
    id          smallserial PRIMARY KEY,
    code        text NOT NULL UNIQUE CHECK (btrim(code) <> ''),
    label_th    text NOT NULL CHECK (btrim(label_th) <> ''),
    is_reseller boolean NOT NULL DEFAULT false,
    is_repeat   boolean NOT NULL DEFAULT false,
    sort_rank   smallint NOT NULL DEFAULT 0,
    CONSTRAINT customer_types_repeat_excludes_reseller
        CHECK (NOT (is_reseller AND is_repeat))
);

COMMENT ON TABLE customer_types IS
    'Casual buyer, repeat buyer, reseller, or a chat that never closed.';

CREATE TABLE relationship_types (
    id        smallserial PRIMARY KEY,
    code      text NOT NULL UNIQUE CHECK (btrim(code) <> ''),
    label_th  text NOT NULL CHECK (btrim(label_th) <> ''),
    sort_rank smallint NOT NULL DEFAULT 0
);

COMMENT ON TABLE relationship_types IS
    'How the shop knows this person. Not present in the workbook; seeded from customer type and refined by hand.';

CREATE TABLE delivery_channels (
    id            smallserial PRIMARY KEY,
    code          text NOT NULL UNIQUE CHECK (btrim(code) <> ''),
    label_th      text NOT NULL CHECK (btrim(label_th) <> ''),
    needs_tracking boolean NOT NULL DEFAULT false,
    sort_rank     smallint NOT NULL DEFAULT 0
);

COMMENT ON TABLE delivery_channels IS
    'How the goods reach the customer: courier parcel, same-day messenger, pickup, or through a group admin.';

CREATE TABLE payment_methods (
    id        smallserial PRIMARY KEY,
    code      text NOT NULL UNIQUE CHECK (btrim(code) <> ''),
    label_th  text NOT NULL CHECK (btrim(label_th) <> ''),
    kind      text NOT NULL DEFAULT 'bank' CHECK (kind IN ('bank', 'cash', 'wallet', 'deposit', 'admin', 'other')),
    sort_rank smallint NOT NULL DEFAULT 0
);

COMMENT ON TABLE payment_methods IS
    'Which account or rail the money arrives on. payments.method keeps the coarse mechanism (transfer, deposit, ...).';

CREATE TABLE sales_sources (
    id        smallserial PRIMARY KEY,
    code      text NOT NULL UNIQUE CHECK (btrim(code) <> ''),
    label_th  text NOT NULL CHECK (btrim(label_th) <> ''),
    sort_rank smallint NOT NULL DEFAULT 0
);

COMMENT ON TABLE sales_sources IS
    'Where the record of the sale came from (encrypted chat, sales system, preorder system, plain chat).';

CREATE TABLE disposition_types (
    id          smallserial PRIMARY KEY,
    code        text NOT NULL UNIQUE CHECK (btrim(code) <> ''),
    label_th    text NOT NULL CHECK (btrim(label_th) <> ''),
    is_negative boolean NOT NULL DEFAULT true,
    sort_rank   smallint NOT NULL DEFAULT 0
);

COMMENT ON TABLE disposition_types IS
    'Why a chat did not become a counted sale.';

-- ---------------------------------------------------------------------------
-- Chat threads
-- ---------------------------------------------------------------------------

CREATE TABLE chat_threads (
    id           bigserial PRIMARY KEY,
    platform     text NOT NULL DEFAULT 'facebook' CHECK (btrim(platform) <> ''),
    display_name text NOT NULL CHECK (btrim(display_name) <> ''),
    customer_id  bigint REFERENCES customers(id) ON DELETE RESTRICT,
    source_id    smallint NOT NULL REFERENCES sales_sources(id) ON DELETE RESTRICT,
    external_ref text,
    first_seen_on date,
    last_seen_on  date,
    is_primary    boolean NOT NULL DEFAULT false,
    notes         text,
    import_id     bigint REFERENCES workbook_imports(id) ON DELETE RESTRICT,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chat_threads_platform_display_name_key UNIQUE (platform, display_name),
    CONSTRAINT chat_threads_seen_order
        CHECK (first_seen_on IS NULL OR last_seen_on IS NULL OR last_seen_on >= first_seen_on)
);

CREATE INDEX idx_chat_threads_customer_id ON chat_threads (customer_id);
CREATE INDEX idx_chat_threads_external_ref ON chat_threads (external_ref) WHERE external_ref IS NOT NULL;
CREATE INDEX idx_chat_threads_display_name_trgm ON chat_threads USING gin (display_name gin_trgm_ops);

CREATE TRIGGER trg_chat_threads_updated_at
    BEFORE UPDATE ON chat_threads
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE chat_threads IS
    'One row per conversation identity. A customer may own several: "Anuwat JL", "Anuwat JL (Order 2)".';
COMMENT ON COLUMN chat_threads.display_name IS
    'Chat label exactly as it appears in the workbook, suffix included. Never rewritten.';
COMMENT ON COLUMN chat_threads.external_ref IS
    'Reference to another system found in the row, for example "Raka SR#1878".';

-- ---------------------------------------------------------------------------
-- Customer conditions
-- ---------------------------------------------------------------------------

ALTER TABLE customers
    ADD COLUMN gender_id               smallint REFERENCES genders(id) ON DELETE RESTRICT,
    ADD COLUMN price_grade_id           smallint REFERENCES price_grades(id) ON DELETE RESTRICT,
    ADD COLUMN urgency_grade_id         smallint REFERENCES urgency_grades(id) ON DELETE RESTRICT,
    ADD COLUMN talk_grade_id            smallint REFERENCES talk_grades(id) ON DELETE RESTRICT,
    ADD COLUMN customer_type_id         smallint REFERENCES customer_types(id) ON DELETE RESTRICT,
    ADD COLUMN relationship_id          smallint REFERENCES relationship_types(id) ON DELETE RESTRICT,
    ADD COLUMN preferred_channel_id     smallint REFERENCES delivery_channels(id) ON DELETE RESTRICT,
    ADD COLUMN preferred_payment_method_id smallint REFERENCES payment_methods(id) ON DELETE RESTRICT,
    ADD COLUMN traits_source            text CHECK (traits_source IN ('workbook', 'manual', 'derived')),
    ADD COLUMN traits_updated_at        timestamptz,
    ADD COLUMN traits_sale_date         timestamptz;

CREATE INDEX idx_customers_price_grade_id ON customers (price_grade_id);
CREATE INDEX idx_customers_talk_grade_id ON customers (talk_grade_id);
CREATE INDEX idx_customers_customer_type_id ON customers (customer_type_id);

COMMENT ON COLUMN customers.traits_source IS
    'workbook = taken from the CRM sheet; manual = set by a human; derived = copied from the latest sale by trigger.';
COMMENT ON COLUMN customers.traits_sale_date IS
    'Sale date the current traits were derived from, so an out-of-order import cannot roll them back.';

-- ---------------------------------------------------------------------------
-- Order conditions (snapshot at sale time)
-- ---------------------------------------------------------------------------

ALTER TABLE orders
    ADD COLUMN chat_thread_id        bigint REFERENCES chat_threads(id) ON DELETE RESTRICT,
    ADD COLUMN chat_name             text,
    ADD COLUMN source_id             smallint REFERENCES sales_sources(id) ON DELETE RESTRICT,
    ADD COLUMN gender_id             smallint REFERENCES genders(id) ON DELETE RESTRICT,
    ADD COLUMN price_grade_id        smallint REFERENCES price_grades(id) ON DELETE RESTRICT,
    ADD COLUMN urgency_grade_id      smallint REFERENCES urgency_grades(id) ON DELETE RESTRICT,
    ADD COLUMN talk_grade_id         smallint REFERENCES talk_grades(id) ON DELETE RESTRICT,
    ADD COLUMN customer_type_id      smallint REFERENCES customer_types(id) ON DELETE RESTRICT,
    ADD COLUMN delivery_channel_id   smallint REFERENCES delivery_channels(id) ON DELETE RESTRICT,
    ADD COLUMN preferred_channel_id  smallint REFERENCES delivery_channels(id) ON DELETE RESTRICT,
    ADD COLUMN payment_method_id     smallint REFERENCES payment_methods(id) ON DELETE RESTRICT,
    ADD COLUMN tracking_no           text,
    ADD COLUMN settlement_note       text,
    ADD COLUMN list_price_total_satang bigint CHECK (list_price_total_satang IS NULL OR list_price_total_satang >= 0),
    ADD COLUMN list_profit_satang    bigint,
    ADD COLUMN legacy_profit_satang  bigint,
    ADD COLUMN source_sheet          text,
    ADD COLUMN source_row            integer CHECK (source_row IS NULL OR source_row > 0),
    ADD COLUMN import_id             bigint REFERENCES workbook_imports(id) ON DELETE RESTRICT;

CREATE INDEX idx_orders_chat_thread_id ON orders (chat_thread_id);
CREATE INDEX idx_orders_price_grade_id ON orders (price_grade_id);
CREATE INDEX idx_orders_source_id ON orders (source_id);

COMMENT ON COLUMN orders.chat_name IS
    'Chat label as written on the sale row. Frozen at sale time, so a customer rename never rewrites history.';
COMMENT ON COLUMN orders.settlement_note IS
    'Free text from the settlement column: received in full, received as a lump to split later, slip on file.';
COMMENT ON COLUMN orders.preferred_channel_id IS
    'Delivery channel the customer asked for at the time of the sale (workbook column I), as opposed to delivery_channel_id which is how it actually shipped (column R).';
COMMENT ON COLUMN orders.list_price_total_satang IS
    'Asking price from the source file, when the row carried one. Null means there was no list price to compare.';
COMMENT ON COLUMN orders.legacy_profit_satang IS
    'Profit exactly as written in the source file. The sheet is hand-maintained, so 15 of 217 rows differ from any formula; this column is what reconciliation compares against.';
COMMENT ON COLUMN orders.list_profit_satang IS
    'Profit against the asking price, as written in the source file. Present for 13 rows only.';

-- The workbook category is authoritative for a line whose product name is a
-- bundle or a description and therefore never became a catalog row.
ALTER TABLE order_items
    ADD COLUMN category_snapshot text,
    ADD COLUMN brand_snapshot    text;

ALTER TABLE payments ADD COLUMN payment_method_id smallint REFERENCES payment_methods(id) ON DELETE RESTRICT;

COMMENT ON COLUMN order_items.category_snapshot IS
    'Category written on the source row. Used when product_id is null, because a bundle name never resolves to a catalog product.';

COMMENT ON COLUMN payments.payment_method_id IS
    'Which account/rail the money arrived on. payments.method stays the coarse mechanism.';

-- ---------------------------------------------------------------------------
-- Dispositions: chats that never became a counted sale
-- ---------------------------------------------------------------------------

CREATE TABLE order_dispositions (
    id                  bigserial PRIMARY KEY,
    occurred_on         date,
    period_text         text,
    chat_thread_id      bigint REFERENCES chat_threads(id) ON DELETE RESTRICT,
    raw_chat_name       text NOT NULL CHECK (btrim(raw_chat_name) <> ''),
    source_id           smallint NOT NULL REFERENCES sales_sources(id) ON DELETE RESTRICT,
    disposition_type_id smallint NOT NULL REFERENCES disposition_types(id) ON DELETE RESTRICT,
    detail              text NOT NULL CHECK (btrim(detail) <> ''),
    amount_satang       bigint CHECK (amount_satang IS NULL OR amount_satang >= 0),
    linked_order_id     bigint REFERENCES orders(id) ON DELETE SET NULL,
    import_id           bigint REFERENCES workbook_imports(id) ON DELETE RESTRICT,
    source_row          integer CHECK (source_row IS NULL OR source_row > 0),
    created_at          timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT order_dispositions_when_present
        CHECK (occurred_on IS NOT NULL OR (period_text IS NOT NULL AND btrim(period_text) <> ''))
);

CREATE INDEX idx_order_dispositions_occurred_on ON order_dispositions (occurred_on DESC);
CREATE INDEX idx_order_dispositions_chat_thread_id ON order_dispositions (chat_thread_id);
CREATE INDEX idx_order_dispositions_type ON order_dispositions (disposition_type_id);

COMMENT ON TABLE order_dispositions IS
    'Conversations that did not produce a counted sale, from the "แชทที่ยกเลิกหรือสอบถาม" sheet.';
COMMENT ON COLUMN order_dispositions.period_text IS
    'For rows that name a period instead of a date, such as "2026-01..12".';

-- ---------------------------------------------------------------------------
-- Reconciliation gate
-- ---------------------------------------------------------------------------

CREATE TABLE workbook_reconciliations (
    id          bigserial PRIMARY KEY,
    import_id   bigint NOT NULL REFERENCES workbook_imports(id) ON DELETE RESTRICT,
    sheet_name  text NOT NULL CHECK (btrim(sheet_name) <> ''),
    metric      text NOT NULL CHECK (btrim(metric) <> ''),
    excel_value bigint NOT NULL,
    db_value    bigint NOT NULL,
    matches     boolean NOT NULL GENERATED ALWAYS AS (excel_value = db_value) STORED,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT workbook_reconciliations_key UNIQUE (import_id, sheet_name, metric)
);

CREATE INDEX idx_workbook_reconciliations_import ON workbook_reconciliations (import_id);

COMMENT ON TABLE workbook_reconciliations IS
    'Per-sheet totals read from the workbook next to the totals the database produced. An import with any mismatch is rejected.';

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION derive_customer_traits() RETURNS trigger AS $$
BEGIN
    IF NEW.customer_id IS NULL THEN
        RETURN NEW;
    END IF;

    UPDATE customers c SET
        gender_id          = COALESCE(NEW.gender_id, c.gender_id),
        price_grade_id     = COALESCE(NEW.price_grade_id, c.price_grade_id),
        urgency_grade_id   = COALESCE(NEW.urgency_grade_id, c.urgency_grade_id),
        talk_grade_id      = COALESCE(NEW.talk_grade_id, c.talk_grade_id),
        customer_type_id   = COALESCE(NEW.customer_type_id, c.customer_type_id),
        preferred_channel_id = COALESCE(NEW.delivery_channel_id, c.preferred_channel_id),
        preferred_payment_method_id = COALESCE(NEW.payment_method_id, c.preferred_payment_method_id),
        traits_source      = 'derived',
        traits_updated_at  = now(),
        traits_sale_date   = NEW.sale_date
    WHERE c.id = NEW.customer_id
      AND (c.traits_source IS NULL OR c.traits_source = 'derived')
      AND (c.traits_sale_date IS NULL OR NEW.sale_date >= c.traits_sale_date);

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
-- +goose StatementEnd

CREATE TRIGGER trg_orders_derive_customer_traits
    AFTER INSERT OR UPDATE OF price_grade_id, urgency_grade_id, talk_grade_id,
        customer_type_id, delivery_channel_id, payment_method_id, gender_id ON orders
    FOR EACH ROW EXECUTE FUNCTION derive_customer_traits();

COMMENT ON FUNCTION derive_customer_traits() IS
    'Copies sale-time conditions onto the customer unless traits were set from the workbook or by hand.';

-- +goose Down
DROP TRIGGER IF EXISTS trg_orders_derive_customer_traits ON orders;
DROP FUNCTION IF EXISTS derive_customer_traits();

ALTER TABLE order_items
    DROP COLUMN IF EXISTS category_snapshot,
    DROP COLUMN IF EXISTS brand_snapshot;

ALTER TABLE payments DROP COLUMN IF EXISTS payment_method_id;

ALTER TABLE orders
    DROP COLUMN IF EXISTS import_id,
    DROP COLUMN IF EXISTS source_row,
    DROP COLUMN IF EXISTS source_sheet,
    DROP COLUMN IF EXISTS legacy_profit_satang,
    DROP COLUMN IF EXISTS list_profit_satang,
    DROP COLUMN IF EXISTS list_price_total_satang,
    DROP COLUMN IF EXISTS settlement_note,
    DROP COLUMN IF EXISTS tracking_no,
    DROP COLUMN IF EXISTS payment_method_id,
    DROP COLUMN IF EXISTS delivery_channel_id,
    DROP COLUMN IF EXISTS preferred_channel_id,
    DROP COLUMN IF EXISTS customer_type_id,
    DROP COLUMN IF EXISTS talk_grade_id,
    DROP COLUMN IF EXISTS urgency_grade_id,
    DROP COLUMN IF EXISTS price_grade_id,
    DROP COLUMN IF EXISTS gender_id,
    DROP COLUMN IF EXISTS source_id,
    DROP COLUMN IF EXISTS chat_name,
    DROP COLUMN IF EXISTS chat_thread_id;

ALTER TABLE customers
    DROP COLUMN IF EXISTS traits_sale_date,
    DROP COLUMN IF EXISTS traits_updated_at,
    DROP COLUMN IF EXISTS traits_source,
    DROP COLUMN IF EXISTS preferred_payment_method_id,
    DROP COLUMN IF EXISTS preferred_channel_id,
    DROP COLUMN IF EXISTS relationship_id,
    DROP COLUMN IF EXISTS customer_type_id,
    DROP COLUMN IF EXISTS talk_grade_id,
    DROP COLUMN IF EXISTS urgency_grade_id,
    DROP COLUMN IF EXISTS price_grade_id,
    DROP COLUMN IF EXISTS gender_id;

DROP TABLE IF EXISTS workbook_reconciliations;
DROP TABLE IF EXISTS order_dispositions;
DROP TABLE IF EXISTS chat_threads;

DROP TABLE IF EXISTS disposition_types;
DROP TABLE IF EXISTS sales_sources;
DROP TABLE IF EXISTS payment_methods;
DROP TABLE IF EXISTS delivery_channels;
DROP TABLE IF EXISTS relationship_types;
DROP TABLE IF EXISTS customer_types;
DROP TABLE IF EXISTS talk_grades;
DROP TABLE IF EXISTS urgency_grades;
DROP TABLE IF EXISTS price_grades;
DROP TABLE IF EXISTS genders;