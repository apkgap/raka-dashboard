-- +goose Up
-- Phase 0-1 schema: standalone back-office (no WooCommerce dependency)

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------------------------
-- Users / sessions
-- ---------------------------------------------------------------------------

CREATE TABLE users (
    id              bigserial PRIMARY KEY,
    email           citext NOT NULL UNIQUE,
    password_hash   text NOT NULL,
    role            text NOT NULL DEFAULT 'staff'
                    CHECK (role IN ('owner', 'admin', 'manager', 'staff', 'viewer')),
    totp_secret_enc bytea,
    is_active       boolean NOT NULL DEFAULT true,
    last_login_at   timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
    id          text PRIMARY KEY,
    user_id     bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    csrf_token  text NOT NULL,
    ip          inet,
    user_agent  text,
    expires_at  timestamptz NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_sessions_user_id ON sessions (user_id);
CREATE INDEX idx_sessions_expires_at ON sessions (expires_at);

-- ---------------------------------------------------------------------------
-- Customers
-- ---------------------------------------------------------------------------

CREATE TABLE customers (
    id                  bigserial PRIMARY KEY,
    legacy_id           bigint UNIQUE,
    name                text NOT NULL,
    phone               text,
    email               citext,
    social_name         text,
    social_url          text,
    sales_channel       text,
    avatar_url          text,
    avatar_attachment_id bigint,
    flag                text NOT NULL DEFAULT ''
                        CHECK (flag IN ('', 'suspicious', 'scammer', 'verified')),
    flag_note           text,
    notes               text,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    deleted_at          timestamptz
);

CREATE INDEX idx_customers_phone ON customers (phone);
CREATE INDEX idx_customers_email ON customers (email);
CREATE INDEX idx_customers_name_trgm ON customers USING gin (name gin_trgm_ops);
CREATE INDEX idx_customers_created_at ON customers (created_at DESC);

-- ---------------------------------------------------------------------------
-- Products / variants
-- ---------------------------------------------------------------------------

CREATE TABLE products (
    id                  bigserial PRIMARY KEY,
    legacy_id           bigint UNIQUE,
    sku                 text UNIQUE,
    name                text NOT NULL,
    type                text NOT NULL DEFAULT 'simple'
                        CHECK (type IN ('simple', 'variable', 'variation')),
    parent_id           bigint REFERENCES products(id) ON DELETE SET NULL,
    price_satang        bigint NOT NULL DEFAULT 0 CHECK (price_satang >= 0),
    regular_price_satang bigint NOT NULL DEFAULT 0 CHECK (regular_price_satang >= 0),
    sale_price_satang   bigint CHECK (sale_price_satang IS NULL OR sale_price_satang >= 0),
    cost_satang         bigint NOT NULL DEFAULT 0 CHECK (cost_satang >= 0),
    stock_qty           integer NOT NULL DEFAULT 0,
    low_stock_threshold integer NOT NULL DEFAULT 0 CHECK (low_stock_threshold >= 0),
    allow_oversell      boolean NOT NULL DEFAULT false,
    status              text NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active', 'archived')),
    category            text,
    brand               text,
    model               text,
    image_url           text,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    deleted_at          timestamptz
);

CREATE INDEX idx_products_parent_id ON products (parent_id);
CREATE INDEX idx_products_status ON products (status);
CREATE INDEX idx_products_name_trgm ON products USING gin (name gin_trgm_ops);
CREATE INDEX idx_products_category ON products (category);

CREATE TABLE product_variants (
    id              bigserial PRIMARY KEY,
    legacy_id       bigint UNIQUE,
    product_id      bigint NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    sku             text UNIQUE,
    attributes      jsonb NOT NULL DEFAULT '{}'::jsonb,
    price_satang    bigint NOT NULL DEFAULT 0 CHECK (price_satang >= 0),
    cost_satang     bigint NOT NULL DEFAULT 0 CHECK (cost_satang >= 0),
    stock_qty       integer NOT NULL DEFAULT 0,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_product_variants_product_id ON product_variants (product_id);

-- ---------------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------------

CREATE TABLE orders (
    id                      bigserial PRIMARY KEY,
    legacy_id               bigint UNIQUE,
    order_no                text NOT NULL UNIQUE,
    customer_id             bigint NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    sale_date               timestamptz NOT NULL DEFAULT now(),
    status                  text NOT NULL DEFAULT 'pending'
                            CHECK (status IN ('pending', 'paid', 'shipped', 'refunded', 'cancelled')),
    payment_status          text NOT NULL DEFAULT 'unpaid'
                            CHECK (payment_status IN ('unpaid', 'partial', 'paid', 'refunded')),
    delivery_method         text,
    items_subtotal_satang   bigint NOT NULL DEFAULT 0 CHECK (items_subtotal_satang >= 0),
    bargained_total_satang  bigint NOT NULL DEFAULT 0 CHECK (bargained_total_satang >= 0),
    shipping_paid_satang    bigint NOT NULL DEFAULT 0 CHECK (shipping_paid_satang >= 0),
    shipping_actual_satang  bigint NOT NULL DEFAULT 0 CHECK (shipping_actual_satang >= 0),
    cost_total_satang       bigint NOT NULL DEFAULT 0 CHECK (cost_total_satang >= 0),
    cost_source             text NOT NULL DEFAULT 'items'
                            CHECK (cost_source IN ('items', 'legacy_allocated', 'legacy_total', 'manual')),
    fees_satang             bigint NOT NULL DEFAULT 0 CHECK (fees_satang >= 0),
    paid_total_satang       bigint NOT NULL DEFAULT 0,
    due_total_satang        bigint GENERATED ALWAYS AS (
                                CASE
                                    WHEN status IN ('refunded', 'cancelled')
                                         OR payment_status = 'refunded' THEN 0
                                    ELSE GREATEST(
                                        bargained_total_satang
                                        + shipping_paid_satang
                                        - paid_total_satang,
                                        0
                                    )
                                END
                            ) STORED,
    profit_satang           bigint GENERATED ALWAYS AS (
                                bargained_total_satang
                                + shipping_paid_satang
                                - cost_total_satang
                                - shipping_actual_satang
                                - fees_satang
                            ) STORED,
    lazada_order            text,
    notes                   text,
    source                  text NOT NULL DEFAULT 'pos'
                            CHECK (source IN ('pos', 'manual', 'import')),
    legacy_meta             jsonb,
    created_by              bigint NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    idempotency_key         text UNIQUE,
    created_at              timestamptz NOT NULL DEFAULT now(),
    updated_at              timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_orders_customer_id ON orders (customer_id);
CREATE INDEX idx_orders_sale_date ON orders (sale_date DESC);
CREATE INDEX idx_orders_status ON orders (status);
CREATE INDEX idx_orders_payment_status ON orders (payment_status);
CREATE INDEX idx_orders_sale_day ON orders (((sale_date AT TIME ZONE 'Asia/Bangkok')::date));

CREATE TABLE order_items (
    id                  bigserial PRIMARY KEY,
    order_id            bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id          bigint REFERENCES products(id) ON DELETE SET NULL,
    variant_id          bigint REFERENCES product_variants(id) ON DELETE SET NULL,
    name_snapshot       text NOT NULL,
    sku_snapshot        text,
    attributes_snapshot jsonb,
    qty                 integer NOT NULL CHECK (qty > 0),
    unit_price_satang   bigint NOT NULL CHECK (unit_price_satang >= 0),
    unit_cost_satang    bigint NOT NULL DEFAULT 0 CHECK (unit_cost_satang >= 0),
    line_price_satang   bigint NOT NULL CHECK (line_price_satang >= 0),
    line_cost_satang    bigint NOT NULL DEFAULT 0 CHECK (line_cost_satang >= 0),
    cost_source         text NOT NULL DEFAULT 'snapshot'
                        CHECK (cost_source IN ('snapshot', 'legacy_allocated', 'legacy_total', 'manual')),
    notes               text,
    created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_order_items_order_id ON order_items (order_id);
CREATE INDEX idx_order_items_product_id ON order_items (product_id);

CREATE TABLE order_status_history (
    id          bigserial PRIMARY KEY,
    order_id    bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    from_status text,
    to_status   text NOT NULL,
    changed_by  bigint REFERENCES users(id) ON DELETE SET NULL,
    note        text,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_order_status_history_order_id ON order_status_history (order_id, created_at DESC);

CREATE TABLE payments (
    id              bigserial PRIMARY KEY,
    order_id        bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    direction       text NOT NULL CHECK (direction IN ('in', 'out')),
    amount_satang   bigint NOT NULL CHECK (amount_satang > 0),
    method          text NOT NULL DEFAULT 'cash'
                    CHECK (method IN ('cash', 'transfer', 'deposit', 'installment', 'legacy', 'other')),
    paid_at         timestamptz NOT NULL DEFAULT now(),
    reference       text,
    note            text,
    received_by     bigint REFERENCES users(id) ON DELETE SET NULL,
    idempotency_key text UNIQUE,
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_payments_order_id ON payments (order_id);
CREATE INDEX idx_payments_paid_at ON payments (paid_at DESC);

-- ---------------------------------------------------------------------------
-- Stock movements (append-only)
-- ---------------------------------------------------------------------------

CREATE TABLE stock_movements (
    id          bigserial PRIMARY KEY,
    product_id  bigint NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    variant_id  bigint REFERENCES product_variants(id) ON DELETE SET NULL,
    order_id    bigint REFERENCES orders(id) ON DELETE SET NULL,
    type        text NOT NULL
                CHECK (type IN ('sale', 'return', 'adjustment', 'receive', 'import')),
    qty_delta   integer NOT NULL CHECK (qty_delta <> 0),
    stock_after integer NOT NULL DEFAULT 0,
    reason      text,
    created_by  bigint REFERENCES users(id) ON DELETE SET NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_stock_movements_product ON stock_movements (product_id, created_at DESC);
CREATE INDEX idx_stock_movements_order ON stock_movements (order_id);

-- ---------------------------------------------------------------------------
-- Attachments
-- ---------------------------------------------------------------------------

CREATE TABLE attachments (
    id          bigserial PRIMARY KEY,
    path        text NOT NULL,
    mime        text NOT NULL,
    size        bigint NOT NULL CHECK (size >= 0),
    sha256      text,
    uploaded_by bigint REFERENCES users(id) ON DELETE SET NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_attachments_sha256 ON attachments (sha256);

CREATE TABLE order_attachments (
    id            bigserial PRIMARY KEY,
    order_id      bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    attachment_id bigint NOT NULL REFERENCES attachments(id) ON DELETE CASCADE,
    kind          text NOT NULL DEFAULT 'evidence'
                  CHECK (kind IN ('receipt', 'evidence', 'other')),
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_order_attachments_order_id ON order_attachments (order_id);

ALTER TABLE customers
    ADD CONSTRAINT fk_customers_avatar_attachment
    FOREIGN KEY (avatar_attachment_id) REFERENCES attachments(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------------
-- Settings / audit
-- ---------------------------------------------------------------------------

CREATE TABLE settings (
    key         text PRIMARY KEY,
    value       jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_by  bigint REFERENCES users(id) ON DELETE SET NULL,
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
    id          bigserial PRIMARY KEY,
    actor_id    bigint REFERENCES users(id) ON DELETE SET NULL,
    action      text NOT NULL,
    entity      text NOT NULL,
    entity_id   text,
    before      jsonb,
    after       jsonb,
    ip          inet,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_log_entity ON audit_log (entity, entity_id);
CREATE INDEX idx_audit_log_created_at ON audit_log (created_at DESC);

-- ---------------------------------------------------------------------------
-- Order number sequence (per Bangkok day)
-- ---------------------------------------------------------------------------

CREATE TABLE order_counters (
    day      date PRIMARY KEY,
    last_seq integer NOT NULL DEFAULT 0
);

-- ---------------------------------------------------------------------------
-- Sales daily summary (refreshed by triggers)
-- ---------------------------------------------------------------------------

CREATE TABLE sales_daily (
    day                    date PRIMARY KEY,
    orders_count           integer NOT NULL DEFAULT 0,
    pending_orders_count   integer NOT NULL DEFAULT 0,
    payments_in_satang     bigint NOT NULL DEFAULT 0,
    refunds_satang         bigint NOT NULL DEFAULT 0,
    revenue_satang         bigint NOT NULL DEFAULT 0,
    cost_satang            bigint NOT NULL DEFAULT 0,
    profit_satang          bigint NOT NULL DEFAULT 0,
    items_count            integer NOT NULL DEFAULT 0
);

-- ---------------------------------------------------------------------------
-- Functions / triggers
-- ---------------------------------------------------------------------------

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
-- +goose StatementEnd

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_customers_updated_at
    BEFORE UPDATE ON customers
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_products_updated_at
    BEFORE UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_product_variants_updated_at
    BEFORE UPDATE ON product_variants
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_orders_updated_at
    BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION next_order_no(p_day date) RETURNS text AS $$
DECLARE
    v_seq integer;
BEGIN
    INSERT INTO order_counters (day, last_seq)
    VALUES (p_day, 1)
    ON CONFLICT (day) DO UPDATE
        SET last_seq = order_counters.last_seq + 1
    RETURNING last_seq INTO v_seq;

    RETURN 'ORD-' || to_char(p_day, 'YYYYMMDD') || '-' || lpad(v_seq::text, 4, '0');
END;
$$ LANGUAGE plpgsql;
-- +goose StatementEnd

-- Apply a stock movement and update the sellable row atomically.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION apply_stock_movement() RETURNS trigger AS $$
DECLARE
    v_current integer;
    v_allow   boolean;
    v_new     integer;
BEGIN
    IF NEW.variant_id IS NOT NULL THEN
        SELECT pv.stock_qty, p.allow_oversell
          INTO v_current, v_allow
          FROM product_variants pv
          JOIN products p ON p.id = pv.product_id
         WHERE pv.id = NEW.variant_id
           FOR UPDATE OF pv;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'variant_not_found: %', NEW.variant_id;
        END IF;

        v_new := v_current + NEW.qty_delta;

        IF v_new < 0 AND NOT v_allow THEN
            RAISE EXCEPTION 'insufficient_stock: variant % has %, attempted %',
                NEW.variant_id, v_current, NEW.qty_delta;
        END IF;

        NEW.stock_after := v_new;

        UPDATE product_variants
           SET stock_qty = v_new
         WHERE id = NEW.variant_id;
    ELSE
        SELECT stock_qty, allow_oversell
          INTO v_current, v_allow
          FROM products
         WHERE id = NEW.product_id
           FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'product_not_found: %', NEW.product_id;
        END IF;

        v_new := v_current + NEW.qty_delta;

        IF v_new < 0 AND NOT v_allow THEN
            RAISE EXCEPTION 'insufficient_stock: product % has %, attempted %',
                NEW.product_id, v_current, NEW.qty_delta;
        END IF;

        NEW.stock_after := v_new;

        UPDATE products
           SET stock_qty = v_new
         WHERE id = NEW.product_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
-- +goose StatementEnd

CREATE TRIGGER trg_stock_movements_apply
    BEFORE INSERT ON stock_movements
    FOR EACH ROW EXECUTE FUNCTION apply_stock_movement();

-- Recompute payment totals and payment_status for one order.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION refresh_order_payment_totals() RETURNS trigger AS $$
DECLARE
    v_order_id     bigint;
    v_order_status text;
    v_due          bigint;
    v_paid         bigint;
    v_has_out      boolean;
    v_status       text;
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_order_id := OLD.order_id;
    ELSE
        v_order_id := NEW.order_id;
    END IF;

    SELECT o.status,
           o.bargained_total_satang + o.shipping_paid_satang,
           COALESCE(SUM(
               CASE WHEN p.direction = 'in' THEN p.amount_satang
                    ELSE -p.amount_satang END
           ), 0)::bigint,
           COALESCE(BOOL_OR(p.direction = 'out'), false)
      INTO v_order_status, v_due, v_paid, v_has_out
      FROM orders o
      LEFT JOIN payments p ON p.order_id = o.id
     WHERE o.id = v_order_id
     GROUP BY o.id, o.status, o.bargained_total_satang, o.shipping_paid_satang;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    IF v_order_status = 'refunded' OR (v_paid <= 0 AND v_has_out) THEN
        v_status := 'refunded';
    ELSIF v_due <= 0 THEN
        v_status := 'paid';
    ELSIF v_paid <= 0 THEN
        v_status := 'unpaid';
    ELSIF v_paid < v_due THEN
        v_status := 'partial';
    ELSE
        v_status := 'paid';
    END IF;

    UPDATE orders
       SET paid_total_satang = v_paid,
           payment_status    = v_status
     WHERE id = v_order_id;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;
-- +goose StatementEnd

CREATE TRIGGER trg_payments_refresh_totals
    AFTER INSERT OR UPDATE OR DELETE ON payments
    FOR EACH ROW EXECUTE FUNCTION refresh_order_payment_totals();

-- Refresh the daily summary for a Bangkok calendar day.
-- +goose StatementBegin
CREATE OR REPLACE FUNCTION refresh_sales_daily(p_day date) RETURNS void AS $$
BEGIN
    WITH o AS (
        SELECT *
          FROM orders
         WHERE (sale_date AT TIME ZONE 'Asia/Bangkok')::date = p_day
    ),
    pay AS (
        SELECT p.direction, p.amount_satang
          FROM payments p
          JOIN o ON o.id = p.order_id
    )
    INSERT INTO sales_daily (
        day, orders_count, pending_orders_count,
        payments_in_satang, refunds_satang,
        revenue_satang, cost_satang, profit_satang, items_count
    )
    SELECT
        p_day,
        (SELECT COUNT(*)::integer FROM o
          WHERE status IN ('paid', 'shipped') AND payment_status = 'paid'),
        (SELECT COUNT(*)::integer FROM o WHERE status = 'pending'),
        (SELECT COALESCE(SUM(amount_satang), 0)::bigint FROM pay WHERE direction = 'in'),
        (SELECT COALESCE(SUM(amount_satang), 0)::bigint FROM pay WHERE direction = 'out'),
        (SELECT COALESCE(SUM(bargained_total_satang + shipping_paid_satang), 0)::bigint
           FROM o WHERE status IN ('paid', 'shipped') AND payment_status = 'paid'),
        (SELECT COALESCE(SUM(cost_total_satang), 0)::bigint
           FROM o WHERE status IN ('paid', 'shipped') AND payment_status = 'paid'),
        (SELECT COALESCE(SUM(profit_satang), 0)::bigint
           FROM o WHERE status IN ('paid', 'shipped') AND payment_status = 'paid'),
        (SELECT COALESCE(SUM(oi.qty), 0)::integer
           FROM order_items oi
           JOIN o ON o.id = oi.order_id
          WHERE o.status IN ('paid', 'shipped') AND o.payment_status = 'paid')
    ON CONFLICT (day) DO UPDATE
        SET orders_count         = EXCLUDED.orders_count,
            pending_orders_count = EXCLUDED.pending_orders_count,
            payments_in_satang   = EXCLUDED.payments_in_satang,
            refunds_satang       = EXCLUDED.refunds_satang,
            revenue_satang       = EXCLUDED.revenue_satang,
            cost_satang          = EXCLUDED.cost_satang,
            profit_satang        = EXCLUDED.profit_satang,
            items_count          = EXCLUDED.items_count;
END;
$$ LANGUAGE plpgsql;
-- +goose StatementEnd

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION trg_refresh_sales_daily_order() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        PERFORM refresh_sales_daily((OLD.sale_date AT TIME ZONE 'Asia/Bangkok')::date);
        RETURN NULL;
    END IF;

    PERFORM refresh_sales_daily((NEW.sale_date AT TIME ZONE 'Asia/Bangkok')::date);

    IF TG_OP = 'UPDATE'
       AND (OLD.sale_date AT TIME ZONE 'Asia/Bangkok')::date
           <> (NEW.sale_date AT TIME ZONE 'Asia/Bangkok')::date THEN
        PERFORM refresh_sales_daily((OLD.sale_date AT TIME ZONE 'Asia/Bangkok')::date);
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;
-- +goose StatementEnd

CREATE TRIGGER trg_orders_refresh_sales_daily
    AFTER INSERT OR UPDATE OR DELETE ON orders
    FOR EACH ROW EXECUTE FUNCTION trg_refresh_sales_daily_order();

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION trg_refresh_sales_daily_item() RETURNS trigger AS $$
DECLARE
    v_order_id bigint;
    v_day      date;
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_order_id := OLD.order_id;
    ELSE
        v_order_id := NEW.order_id;
    END IF;

    SELECT (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date
      INTO v_day
      FROM orders o
     WHERE o.id = v_order_id;

    IF v_day IS NOT NULL THEN
        PERFORM refresh_sales_daily(v_day);
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;
-- +goose StatementEnd

CREATE TRIGGER trg_order_items_refresh_sales_daily
    AFTER INSERT OR UPDATE OR DELETE ON order_items
    FOR EACH ROW EXECUTE FUNCTION trg_refresh_sales_daily_item();

-- ---------------------------------------------------------------------------
-- Seed settings (safe defaults)
-- ---------------------------------------------------------------------------

INSERT INTO settings (key, value) VALUES
    ('shop.profile', '{"name":"RAKA GADGET","address":"","phone":"","email":"","tax_id":"","logo_url":""}'::jsonb),
    ('pos.defaults', '{"delivery_methods":["pickup","ems","messenger"],"statuses":["pending","paid","shipped","refunded","cancelled"],"receipt_footer":""}'::jsonb),
    ('notifications.telegram', '{"enabled":false,"bot_token":"","chat_id":"","daily_time":"23:00"}'::jsonb),
    ('reports.ranking', '{"vip":10000,"gold":5000,"silver":1000}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- +goose Down
DROP TRIGGER IF EXISTS trg_order_items_refresh_sales_daily ON order_items;
DROP FUNCTION IF EXISTS trg_refresh_sales_daily_item();

DROP TRIGGER IF EXISTS trg_orders_refresh_sales_daily ON orders;
DROP FUNCTION IF EXISTS trg_refresh_sales_daily_order();
DROP FUNCTION IF EXISTS refresh_sales_daily(date);

DROP TRIGGER IF EXISTS trg_payments_refresh_totals ON payments;
DROP FUNCTION IF EXISTS refresh_order_payment_totals();

DROP TRIGGER IF EXISTS trg_stock_movements_apply ON stock_movements;
DROP FUNCTION IF EXISTS apply_stock_movement();

DROP FUNCTION IF EXISTS next_order_no(date);

DROP TRIGGER IF EXISTS trg_orders_updated_at ON orders;
DROP TRIGGER IF EXISTS trg_product_variants_updated_at ON product_variants;
DROP TRIGGER IF EXISTS trg_products_updated_at ON products;
DROP TRIGGER IF EXISTS trg_customers_updated_at ON customers;
DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
DROP FUNCTION IF EXISTS set_updated_at();

DROP TABLE IF EXISTS sales_daily;
DROP TABLE IF EXISTS order_counters;
DROP TABLE IF EXISTS audit_log;
DROP TABLE IF EXISTS settings;
DROP TABLE IF EXISTS stock_movements;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS order_status_history;
DROP TABLE IF EXISTS order_attachments;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS product_variants;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS attachments;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS users;