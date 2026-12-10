-- RAKA historical backfill: legacy sales workbook importer.
--
-- The operator opens the transaction, creates and fills the temp tables, then
-- runs this file in the same psql session:
--
--   psql -X -v ON_ERROR_STOP=1 <<'SQL'
--   BEGIN;
--   CREATE TEMP TABLE raka_workbook_input (...) ;
--   CREATE TEMP TABLE raka_workbook_options (...) ;
--   CREATE TEMP TABLE raka_workbook_totals (...) ;
--   CREATE TEMP TABLE raka_workbook_rows (...) ;
--   CREATE TEMP TABLE raka_legacy_customers (...) ;
--   CREATE TEMP TABLE raka_legacy_threads (...) ;
--   CREATE TEMP TABLE raka_legacy_sales (...) ;
--   CREATE TEMP TABLE raka_legacy_dispositions (...) ;
--   -- fill the eight temp tables with normalized rows
--   \i backend/imports/sales_workbook.sql
--   COMMIT;   -- or ROLLBACK after reviewing the summary
--   SQL
--
-- This file never issues BEGIN, COMMIT, or ROLLBACK itself. It also uses no
-- psql variables and no string interpolation: every value arrives through the
-- temp tables above.
--
-- Required session temp tables (populated before running this file):
--
--   raka_workbook_input    (source_name text, content_sha256 text)
--                           exactly one row: file name and lowercase hex SHA-256
--                           of the original workbook bytes.
--   raka_workbook_options  (allow_drift boolean)
--                           exactly one row. False aborts on any reconciliation
--                           mismatch; true records the drift and continues.
--   raka_workbook_totals   (sheet_name text, metric text, excel_value bigint)
--                           the totals the workbook itself prints, one row per
--                           sheet metric. These are the yardstick of the run.
--   raka_workbook_rows     (sheet_name text, row_number int, payload jsonb)
--                           every normalized sheet row, verbatim, for the archive.
--   raka_legacy_customers  (source_key text, name text, phone text, notes text,
--                           gender_code, price_grade_code, urgency_grade_code,
--                           talk_grade_code, customer_type_code,
--                           preferred_channel_code, relationship_code, source_row,
--                           sheet_name)
--                           CRM rows; named rows are imported even with no sale.
--                           Codes are dimension codes, resolved to ids here from
--                           the seeded tables (007_seed_dimensions.sql).
--   raka_legacy_threads    (platform text, display_name text, customer_key text,
--                           source_code text, external_ref text,
--                           first_seen_on date, last_seen_on date)
--                           one row per Facebook chat label, raw and unrewritten.
--   raka_legacy_sales      (source_id bigint, sale_date date, customer_key text,
--                           product_name text, category text, quantity int,
--                           merchandise_satang bigint, received_satang bigint NULL,
--                           cost_satang bigint NULL, selling_status text,
--                           notes text, ship_method text, fees_satang bigint,
--                           legacy_profit_satang bigint NULL,
--                           list_price_satang bigint NULL,
--                           list_profit_satang bigint NULL, source_code text,
--                           chat_name text, gender_code text, price_grade_code text,
--                           urgency_grade_code text, talk_grade_code text,
--                           customer_type_code text, delivery_channel_code text,
--                           preferred_channel_code text, item_category text,
--                           item_brand text,
--                           payment_method_code text, tracking_no text,
--                           settlement_note text, external_ref text,
--                           source_row int, payload jsonb)
--                           historical sales rows. source_id is the stable row id
--                           used for idempotency; sale_date is a Bangkok date;
--                           source_row is the XLSX row the sale came from, so the
--                           order can be traced back to the sheet.
--   raka_legacy_dispositions (occurred_on date NULL, period_text text NULL,
--                           raw_chat_name text, customer_key text, source_code text,
--                           disposition_code text, detail text,
--                           amount_satang bigint NULL, source_row int)
--                           the "แชทที่ยกเลิกหรือสอบถาม" sheet, one row per named
--                           person so a single workbook row may yield nine.
--
-- Money semantics (all values are integer satang, never floats):
--
--   merchandise_satang  Billed product amount (column N). Stored unchanged as
--                       both orders.bargained_total_satang and
--                       orders.items_subtotal_satang, and it is exactly the sum
--                       of order_items.line_price_satang.
--   received_satang     Amount actually collected (column O), delivery included.
--                       Exactly one payments row (direction 'in', method
--                       'legacy') is written with this amount;
--                       orders.paid_total_satang and orders.payment_status are
--                       produced by the existing trg_payments_refresh_totals
--                       trigger. Nothing is inferred: NULL or 0 writes no
--                       payment and leaves the order unpaid.
--   delivery collected  GREATEST(received - merchandise, 0) when received is
--                       known, stored as orders.shipping_paid_satang so that
--                       bargained + delivery - paid equals zero for a fully
--                       collected sale. shipping_actual_satang stays 0 because
--                       the workbook never records what the courier charged.
--   cost_satang         Optional (column P). Missing cost is stored as
--                       cost_total_satang 0 with legacy_meta.cost_unknown true
--                       and an item note; an explicit 0 stays a known zero.
--   fees_satang         Column U (ค่าส่ง/ค่าแมส/ค่ากลาง). orders.fees_satang is
--                       CHECK (>= 0) and the workbook carries one -900 credit,
--                       so it is clamped to 0 and the raw value is kept in
--                       legacy_meta.legacy_row_payload plus an import flag.
--   legacy_profit_satang Column Q, exactly as written. The sheet is
--                       hand-maintained, so 15 of 217 rows disagree with any
--                       formula; this column is what reconciliation compares
--                       against, NOT orders.profit_satang.
--   list_*              Columns V/W, present on 13 rows only.
--   paid recognition    Only when a positive received amount covers merchandise
--                       plus delivery. The payment trigger decides; this script
--                       never sets paid_total_satang or payment_status directly.
--
-- Conditions (migration 006): every row keeps a snapshot of the seven workbook
-- conditions as dimension ids (gender, price grade, urgency grade, talk grade,
-- customer type, delivery channel, payment method) plus the sales source. The
-- chat label stays in orders.chat_name and the conversation itself in
-- chat_threads, so "Anuwat JL (Order 2)" is one thread of the person
-- "Anuwat JL" and never its own customer.
--
-- Customer traits: the CRM sheet is written to customers with
-- traits_source = 'workbook' BEFORE any order is inserted. The
-- trg_orders_derive_customer_traits trigger only overwrites traits when
-- traits_source IS NULL or 'derived', so the workbook values survive the
-- backfill. A customer that existed before keeps its traits unless they are
-- still unset or already came from the workbook; a manual value is never
-- overwritten.
--
-- Other rules:
--
--   * An aggregate row (quantity N, one billed amount M) becomes one order_items
--     line when M is divisible by N, otherwise two integer lines
--     (1 x remainder rate plus (N-1) x floor rate) so line sums equal M.
--   * No stock_movements and no purchase_receipts are written. The workbook
--     records sales, not purchases or inventory.
--   * Order status: a row whose payment covers the sale (nothing due, or
--     received >= merchandise) is stored as 'shipped', the completed state in
--     the enum, so closed historical sales do not sit in the dashboard's
--     pending-shipment queue (status 'paid'). Unpaid and partially paid rows
--     stay 'pending'. No fulfillment detail is invented: delivery_method only
--     carries the workbook's ship_method text, if any.
--   * Catalog matching is exact and conservative: only a single live product
--     with the same normalized name is linked. Otherwise a clearly single item
--     (payload.catalog_eligible, else no bundle separator in the name) gets one
--     archived product row with sku NULL, carrying products.category and
--     products.brand split from the category column ("เมาส์ (ATK)" -> เมาส์ /
--     ATK). Composite names stay as historical snapshots with product_id NULL.
--     No vendor SKUs are invented.
--   * Customers: exact normalized name match, with phone digits breaking a tie
--     only when exactly one candidate matches. Ambiguous names create a new
--     customer instead of merging. A disposition name that never bought is
--     still created, because the conversation is real history.
--   * Idempotency: workbook hash for the archive, workbook_customer_keys /
--     workbook_product_keys for CRM and catalog, orders.idempotency_key =
--     'workbook:sales:<source_id>', payments.idempotency_key =
--     'workbook:payment:<source_id>', chat_threads (platform, display_name),
--     and order_dispositions (import_id, source_row, raw_chat_name). An
--     existing order that already owns the legacy id or the key is skipped and
--     audited, never updated, so a re-run changes nothing that already landed
--     (including an earlier Dec 9 order).
--   * Reconciliation: every metric the workbook prints is stored in
--     workbook_reconciliations with the value the database produced, and the
--     transaction aborts when any of them differs unless the operator passed
--     --allow-drift, which records audit_log(action =
--     'workbook_reconciliation.drift') instead.

-- ---------------------------------------------------------------------------
-- 1. Defensive validation of the supplied temp data.
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    v_input_rows       integer;
    v_source_name      text;
    v_hash             text;
    v_sheet_rows       integer;
    v_bad_rows         text;
    v_bad_sales        text;
    v_bad_codes        text;
    v_bad_totals       text;
    v_missing_customer text;
    v_owner_count      integer;
BEGIN
    IF to_regclass('pg_temp.raka_workbook_input') IS NULL
       OR to_regclass('pg_temp.raka_workbook_options') IS NULL
       OR to_regclass('pg_temp.raka_workbook_totals') IS NULL
       OR to_regclass('pg_temp.raka_workbook_rows') IS NULL
       OR to_regclass('pg_temp.raka_legacy_customers') IS NULL
       OR to_regclass('pg_temp.raka_legacy_threads') IS NULL
       OR to_regclass('pg_temp.raka_legacy_sales') IS NULL
       OR to_regclass('pg_temp.raka_legacy_dispositions') IS NULL THEN
        RAISE EXCEPTION 'workbook_import: required temp tables are missing'
            USING HINT = 'This script expects raka_workbook_input, raka_workbook_options, raka_workbook_totals, raka_workbook_rows, raka_legacy_customers, raka_legacy_threads, raka_legacy_sales, and raka_legacy_dispositions in the same psql session.';
    END IF;

    IF to_regclass('workbook_imports') IS NULL
       OR to_regclass('workbook_import_rows') IS NULL
       OR to_regclass('workbook_customer_keys') IS NULL
       OR to_regclass('workbook_product_keys') IS NULL
       OR to_regclass('chat_threads') IS NULL
       OR to_regclass('order_dispositions') IS NULL
       OR to_regclass('workbook_reconciliations') IS NULL THEN
        RAISE EXCEPTION 'workbook_import: migrations 005_workbook_import.sql and 006_customer_traits.sql have not been applied';
    END IF;

    IF to_regclass('genders') IS NULL
       OR to_regclass('disposition_types') IS NULL
       OR NOT EXISTS (SELECT 1 FROM sales_sources)
       OR NOT EXISTS (SELECT 1 FROM relationship_types) THEN
        RAISE EXCEPTION 'workbook_import: migration 007_seed_dimensions.sql has not been applied'
            USING HINT = 'The condition dimensions must be seeded before a workbook can be imported.';
    END IF;

    SELECT count(*) INTO v_input_rows FROM raka_workbook_input;
    IF v_input_rows <> 1 THEN
        RAISE EXCEPTION 'workbook_import: raka_workbook_input must hold exactly one row, found %', v_input_rows;
    END IF;

    IF (SELECT count(*) FROM raka_workbook_options) <> 1 THEN
        RAISE EXCEPTION 'workbook_import: raka_workbook_options must hold exactly one row';
    END IF;

    SELECT btrim(source_name), lower(btrim(content_sha256))
      INTO v_source_name, v_hash
      FROM raka_workbook_input;

    IF v_source_name IS NULL OR v_source_name = '' THEN
        RAISE EXCEPTION 'workbook_import: source_name must not be blank';
    END IF;

    IF v_hash IS NULL OR v_hash !~ '^[0-9a-f]{64}$' THEN
        RAISE EXCEPTION 'workbook_import: content_sha256 must be 64 lowercase hex characters, got %',
            coalesce(v_hash, '<null>')
            USING HINT = 'Use the SHA-256 of the original workbook file, not of the normalized rows.';
    END IF;

    SELECT count(*) INTO v_sheet_rows FROM raka_workbook_rows;
    IF v_sheet_rows = 0 THEN
        RAISE EXCEPTION 'workbook_import: raka_workbook_rows is empty; refusing to archive a workbook with no rows';
    END IF;

    SELECT string_agg(DISTINCT coalesce(sheet_name, '<null>'), ', ')
      INTO v_bad_rows
      FROM raka_workbook_rows
     WHERE sheet_name IS NULL
        OR btrim(sheet_name) = ''
        OR row_number IS NULL
        OR row_number <= 0
        OR payload IS NULL;

    IF v_bad_rows IS NOT NULL THEN
        RAISE EXCEPTION 'workbook_import: invalid archive row in sheet(s) %', v_bad_rows
            USING HINT = 'Every row needs a non-blank sheet_name, row_number > 0, and a non-null payload.';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM raka_workbook_rows
         GROUP BY sheet_name, row_number
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'workbook_import: duplicate (sheet_name, row_number) in raka_workbook_rows';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM workbook_imports wi
         WHERE wi.content_sha256 = v_hash
           AND wi.source_name <> v_source_name
    ) THEN
        RAISE EXCEPTION 'workbook_import: hash % is already archived under a different source_name', v_hash
            USING HINT = 'A content hash identifies one file. Do not reuse it for another workbook.';
    END IF;

    SELECT count(*) INTO v_owner_count
      FROM users
     WHERE role = 'owner' AND is_active;

    IF v_owner_count <> 1 THEN
        RAISE EXCEPTION 'workbook_import: expected exactly one active owner user, found %', v_owner_count
            USING HINT = 'Imported orders need a single unambiguous created_by owner.';
    END IF;

    -- The workbook's own totals are the yardstick; a metric with no value
    -- cannot be reconciled and is a hard error, never a silent pass.
    SELECT string_agg(DISTINCT tot.sheet_name || ' / ' || tot.metric, ', ')
      INTO v_bad_totals
      FROM raka_workbook_totals tot
     WHERE tot.excel_value IS NULL
        OR btrim(coalesce(tot.sheet_name, '')) = ''
        OR btrim(coalesce(tot.metric, '')) = '';

    IF v_bad_totals IS NOT NULL THEN
        RAISE EXCEPTION 'workbook_import: workbook total(s) missing for %', v_bad_totals
            USING HINT = 'Every reconciled metric needs the value the workbook prints for it.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM raka_legacy_customers
         WHERE source_key IS NULL OR btrim(source_key) = ''
    ) THEN
        RAISE EXCEPTION 'workbook_import: raka_legacy_customers.source_key must be non-blank';
    END IF;

    IF EXISTS (
        SELECT 1 FROM raka_legacy_customers
         GROUP BY source_key
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'workbook_import: duplicate source_key in raka_legacy_customers';
    END IF;

    IF EXISTS (
        SELECT 1 FROM raka_legacy_sales
         WHERE source_id IS NULL OR source_id <= 0
    ) THEN
        RAISE EXCEPTION 'workbook_import: raka_legacy_sales.source_id must be a positive row id';
    END IF;

    IF EXISTS (
        SELECT 1 FROM raka_legacy_sales
         GROUP BY source_id
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'workbook_import: duplicate source_id in raka_legacy_sales';
    END IF;

    SELECT string_agg(DISTINCT son.source_id::text, ', ' ORDER BY son.source_id::text)
      INTO v_bad_sales
      FROM raka_legacy_sales son
     WHERE son.sale_date IS NULL
        OR son.quantity IS NULL
        OR son.quantity <= 0
        OR son.merchandise_satang IS NULL
        OR son.merchandise_satang < 0
        OR son.received_satang < 0
        OR son.cost_satang < 0
        OR son.fees_satang < 0
        OR son.product_name IS NULL
        OR btrim(son.product_name) = ''
        OR son.customer_key IS NULL
        OR btrim(son.customer_key) = ''
        OR son.chat_name IS NULL
        OR btrim(son.chat_name) = ''
        OR son.source_row IS NULL
        OR son.source_row <= 0
        OR son.payload IS NULL
        OR jsonb_typeof(son.payload) <> 'object';

    IF v_bad_sales IS NOT NULL THEN
        RAISE EXCEPTION 'workbook_import: invalid legacy sale row(s) %', v_bad_sales
            USING HINT = 'Sales need a Bangkok sale_date, quantity > 0, non-negative merchandise/received/cost/fees, a product name, a chat label, a source row, a customer key, and an object payload.';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM raka_legacy_sales son
         WHERE jsonb_typeof(son.payload -> 'catalog_eligible') IS NOT NULL
           AND jsonb_typeof(son.payload -> 'catalog_eligible') <> 'boolean'
    ) THEN
        RAISE EXCEPTION 'workbook_import: payload.catalog_eligible must be a JSON boolean when present'
            USING HINT = 'Omit the key to let the importer decide from the product name.';
    END IF;

    -- Every supplied condition code must exist in the seeded dimension table.
    -- An unknown code aborts: it means the workbook grew a value the seed does
    -- not know, which needs a migration, not a guess.
    SELECT string_agg(bad, ', ' ORDER BY bad)
      INTO v_bad_codes
      FROM (
          SELECT 'gender ' || son.gender_code AS bad
            FROM raka_legacy_sales son
           WHERE son.gender_code IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM genders g WHERE g.code = son.gender_code)
          UNION
          SELECT 'price grade ' || son.price_grade_code
            FROM raka_legacy_sales son
           WHERE son.price_grade_code IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM price_grades pg WHERE pg.code = son.price_grade_code)
          UNION
          SELECT 'urgency grade ' || son.urgency_grade_code
            FROM raka_legacy_sales son
           WHERE son.urgency_grade_code IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM urgency_grades ug WHERE ug.code = son.urgency_grade_code)
          UNION
          SELECT 'talk grade ' || son.talk_grade_code
            FROM raka_legacy_sales son
           WHERE son.talk_grade_code IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM talk_grades tg WHERE tg.code = son.talk_grade_code)
          UNION
          SELECT 'customer type ' || son.customer_type_code
            FROM raka_legacy_sales son
           WHERE son.customer_type_code IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM customer_types ct WHERE ct.code = son.customer_type_code)
          UNION
          SELECT 'delivery channel ' || son.delivery_channel_code
            FROM raka_legacy_sales son
           WHERE son.delivery_channel_code IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM delivery_channels dc WHERE dc.code = son.delivery_channel_code)
          UNION
          SELECT 'payment method ' || son.payment_method_code
            FROM raka_legacy_sales son
           WHERE son.payment_method_code IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM payment_methods pm WHERE pm.code = son.payment_method_code)
          UNION
          SELECT 'sales source ' || son.source_code
            FROM raka_legacy_sales son
           WHERE son.source_code IS NULL
              OR NOT EXISTS (SELECT 1 FROM sales_sources ss WHERE ss.code = son.source_code)
          UNION
          SELECT 'crm gender ' || cus.gender_code
            FROM raka_legacy_customers cus
           WHERE cus.gender_code IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM genders g WHERE g.code = cus.gender_code)
          UNION
          SELECT 'crm price grade ' || cus.price_grade_code
            FROM raka_legacy_customers cus
           WHERE cus.price_grade_code IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM price_grades pg WHERE pg.code = cus.price_grade_code)
          UNION
          SELECT 'crm urgency grade ' || cus.urgency_grade_code
            FROM raka_legacy_customers cus
           WHERE cus.urgency_grade_code IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM urgency_grades ug WHERE ug.code = cus.urgency_grade_code)
          UNION
          SELECT 'crm talk grade ' || cus.talk_grade_code
            FROM raka_legacy_customers cus
           WHERE cus.talk_grade_code IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM talk_grades tg WHERE tg.code = cus.talk_grade_code)
          UNION
          SELECT 'crm customer type ' || cus.customer_type_code
            FROM raka_legacy_customers cus
           WHERE cus.customer_type_code IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM customer_types ct WHERE ct.code = cus.customer_type_code)
          UNION
          SELECT 'crm preferred channel ' || cus.preferred_channel_code
            FROM raka_legacy_customers cus
           WHERE cus.preferred_channel_code IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM delivery_channels dc WHERE dc.code = cus.preferred_channel_code)
          UNION
          SELECT 'crm relationship ' || cus.relationship_code
            FROM raka_legacy_customers cus
           WHERE cus.relationship_code IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM relationship_types rt WHERE rt.code = cus.relationship_code)
          UNION
          SELECT 'thread source ' || thr.source_code
            FROM raka_legacy_threads thr
           WHERE thr.source_code IS NULL
              OR NOT EXISTS (SELECT 1 FROM sales_sources ss WHERE ss.code = thr.source_code)
          UNION
          SELECT 'disposition type ' || dsp.disposition_code
            FROM raka_legacy_dispositions dsp
           WHERE dsp.disposition_code IS NULL
              OR NOT EXISTS (SELECT 1 FROM disposition_types dt WHERE dt.code = dsp.disposition_code)
      ) codes;

    IF v_bad_codes IS NOT NULL THEN
        RAISE EXCEPTION 'workbook_import: unknown dimension code(s): %', v_bad_codes
            USING HINT = 'Seed the missing value in a migration; this script never guesses a dimension.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM raka_legacy_threads
         WHERE btrim(coalesce(display_name, '')) = ''
            OR first_seen_on > last_seen_on
    ) THEN
        RAISE EXCEPTION 'workbook_import: chat thread rows need a display_name and first_seen_on <= last_seen_on';
    END IF;

    IF EXISTS (
        SELECT 1 FROM raka_legacy_threads
         GROUP BY platform, display_name
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'workbook_import: duplicate (platform, display_name) in raka_legacy_threads';
    END IF;

    IF EXISTS (
        SELECT 1 FROM raka_legacy_dispositions
         WHERE coalesce(occurred_on, null) IS NULL
           AND btrim(coalesce(period_text, '')) = ''
    ) THEN
        RAISE EXCEPTION 'workbook_import: a disposition needs either occurred_on or period_text';
    END IF;

    IF EXISTS (
        SELECT 1 FROM raka_legacy_dispositions
         WHERE btrim(coalesce(raw_chat_name, '')) = ''
            OR btrim(coalesce(detail, '')) = ''
            OR source_code IS NULL
            OR disposition_code IS NULL
            OR source_row IS NULL
            OR source_row <= 0
    ) THEN
        RAISE EXCEPTION 'workbook_import: invalid disposition row; every row needs a name, a detail, a source, a type, and a source row';
    END IF;

    SELECT string_agg(DISTINCT son.customer_key, ', ' ORDER BY son.customer_key)
      INTO v_missing_customer
      FROM raka_legacy_sales son
     WHERE NOT EXISTS (
             SELECT 1
               FROM raka_legacy_customers cus
              WHERE cus.source_key = son.customer_key
                AND btrim(coalesce(cus.name, '')) <> ''
           );

    IF v_missing_customer IS NOT NULL THEN
        RAISE EXCEPTION 'workbook_import: legacy sales reference unknown or unnamed customer key(s): %', v_missing_customer
            USING HINT = 'Add the CRM row with a name before importing; this script will not invent a customer.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM raka_legacy_threads thr
         WHERE NOT EXISTS (SELECT 1 FROM raka_legacy_customers cus WHERE cus.source_key = thr.customer_key)
    ) THEN
        RAISE EXCEPTION 'workbook_import: a chat thread references a customer key that was not supplied';
    END IF;

    IF EXISTS (
        SELECT 1 FROM raka_legacy_dispositions dsp
         WHERE NOT EXISTS (SELECT 1 FROM raka_legacy_customers cus WHERE cus.source_key = dsp.customer_key)
    ) THEN
        RAISE EXCEPTION 'workbook_import: a disposition references a customer key that was not supplied';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM raka_legacy_sales son
          JOIN orders ord ON ord.idempotency_key = 'workbook:sales:' || son.source_id::text
         WHERE ord.legacy_id IS DISTINCT FROM son.source_id
    ) THEN
        RAISE EXCEPTION 'workbook_import: an existing order owns a workbook idempotency key with a different legacy_id'
            USING HINT = 'This key may only ever describe the same workbook row.';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM raka_legacy_sales son
          JOIN orders ord ON ord.order_no = 'IMP-' || lpad(son.source_id::text, 10, '0')
         WHERE ord.legacy_id IS DISTINCT FROM son.source_id
    ) THEN
        RAISE EXCEPTION 'workbook_import: a generated order number collides with an unrelated existing order'
            USING HINT = 'Rename the unrelated order or pick another order number prefix.';
    END IF;

    RAISE NOTICE 'workbook_import: validated % archive row(s), % legacy customer(s), % chat thread(s), % legacy sale(s), % disposition(s)',
        v_sheet_rows,
        (SELECT count(*) FROM raka_legacy_customers),
        (SELECT count(*) FROM raka_legacy_threads),
        (SELECT count(*) FROM raka_legacy_sales),
        (SELECT count(*) FROM raka_legacy_dispositions);
END $$;

-- ---------------------------------------------------------------------------
-- 2. Working tables and a snapshot of the orders this run must not change.
-- ---------------------------------------------------------------------------

DROP TABLE IF EXISTS pg_temp.raka_workbook_run;
DROP TABLE IF EXISTS pg_temp.raka_workbook_new_orders;
DROP TABLE IF EXISTS pg_temp.raka_workbook_preexisting_children;
DROP TABLE IF EXISTS pg_temp.raka_workbook_preexisting_orders;
DROP TABLE IF EXISTS pg_temp.raka_workbook_observed;

CREATE TEMP TABLE raka_workbook_run (
    source_name           text NOT NULL,
    content_sha256        text NOT NULL,
    import_id             bigint NOT NULL,
    owner_id              bigint NOT NULL,
    customers_created     integer NOT NULL DEFAULT 0,
    threads_created       integer NOT NULL DEFAULT 0,
    products_created      integer NOT NULL DEFAULT 0,
    orders_created        integer NOT NULL DEFAULT 0,
    payments_created      integer NOT NULL DEFAULT 0,
    dispositions_created  integer NOT NULL DEFAULT 0
);

CREATE TEMP TABLE raka_workbook_new_orders (
    order_id   bigint PRIMARY KEY,
    source_id  bigint NOT NULL UNIQUE
);

-- Anything that already belongs to this importer, or already uses an incoming
-- legacy sale id, is snapshotted here before any write. The final check proves
-- it is byte-for-byte unchanged, which is what protects a previously imported
-- order such as the Dec 9 backfill.
CREATE TEMP TABLE raka_workbook_preexisting_orders AS
SELECT ord.id,
       ord.order_no,
       ord.updated_at,
       ord.paid_total_satang,
       ord.payment_status,
       ord.items_subtotal_satang,
       ord.bargained_total_satang,
       ord.shipping_paid_satang,
       ord.cost_total_satang,
       ord.fees_satang,
       ord.legacy_profit_satang,
       ord.chat_thread_id,
       ord.notes
  FROM orders ord
 WHERE ord.idempotency_key LIKE 'workbook:%'
    OR ord.legacy_id IN (SELECT son.source_id FROM raka_legacy_sales son);

CREATE TEMP TABLE raka_workbook_preexisting_children AS
SELECT pre.id AS order_id,
       (SELECT count(*) FROM order_items oit WHERE oit.order_id = pre.id)::integer AS item_count,
       (SELECT coalesce(sum(oit.line_price_satang), 0) FROM order_items oit WHERE oit.order_id = pre.id) AS item_price_sum,
       (SELECT count(*) FROM payments pay WHERE pay.order_id = pre.id)::integer AS payment_count,
       (SELECT coalesce(sum(pay.amount_satang), 0) FROM payments pay WHERE pay.order_id = pre.id) AS payment_sum
  FROM raka_workbook_preexisting_orders pre;

-- ---------------------------------------------------------------------------
-- 3. Archive every sheet row, idempotently. Existing archive rows are never
--    modified; a re-run of the same hash archives nothing new.
-- ---------------------------------------------------------------------------

INSERT INTO workbook_imports (source_name, content_sha256)
SELECT btrim(inp.source_name), lower(btrim(inp.content_sha256))
  FROM raka_workbook_input inp
ON CONFLICT (content_sha256) DO NOTHING;

INSERT INTO workbook_import_rows (import_id, sheet_name, row_number, payload)
SELECT wim.id, btrim(sht.sheet_name), sht.row_number, sht.payload
  FROM raka_workbook_rows sht
  JOIN workbook_imports wim
    ON wim.content_sha256 = (SELECT lower(btrim(inp.content_sha256)) FROM raka_workbook_input inp)
ON CONFLICT (import_id, sheet_name, row_number) DO NOTHING;

INSERT INTO raka_workbook_run (source_name, content_sha256, import_id, owner_id)
SELECT btrim(inp.source_name),
       lower(btrim(inp.content_sha256)),
       wim.id,
       (SELECT usr.id FROM users usr WHERE usr.role = 'owner' AND usr.is_active)
  FROM raka_workbook_input inp
  JOIN workbook_imports wim
    ON wim.content_sha256 = lower(btrim(inp.content_sha256));

DO $$
DECLARE
    v_expected bigint;
    v_archived bigint;
BEGIN
    SELECT count(*) INTO v_expected FROM raka_workbook_rows;

    SELECT count(*) INTO v_archived
      FROM workbook_import_rows wro
      JOIN raka_workbook_run run ON run.import_id = wro.import_id;

    IF v_expected <> v_archived THEN
        RAISE EXCEPTION 'workbook_import: archive holds % row(s) for this hash but % row(s) were supplied', v_archived, v_expected
            USING HINT = 'One content hash must always describe the same row set. Re-export the workbook or use a new file.';
    END IF;

    IF (SELECT count(*) FROM raka_workbook_run) <> 1 THEN
        RAISE EXCEPTION 'workbook_import: expected exactly one resolved import run row';
    END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 4. Dimension lookup. Codes arrive as text; ids are resolved once here against
--    the seeded tables so no later statement has to guess a dimension.
-- ---------------------------------------------------------------------------

DROP TABLE IF EXISTS pg_temp.raka_dimensions;
CREATE TEMP TABLE raka_dimensions (
    kind text NOT NULL,
    code text NOT NULL,
    id   smallint NOT NULL,
    PRIMARY KEY (kind, code)
);

INSERT INTO raka_dimensions (kind, code, id)
SELECT 'gender', g.code, g.id FROM genders g
UNION ALL SELECT 'price', pg.code::text, pg.id FROM price_grades pg
UNION ALL SELECT 'urgency', ug.code::text, ug.id FROM urgency_grades ug
UNION ALL SELECT 'talk', tg.code::text, tg.id FROM talk_grades tg
UNION ALL SELECT 'customer_type', ct.code, ct.id FROM customer_types ct
UNION ALL SELECT 'relationship', rt.code, rt.id FROM relationship_types rt
UNION ALL SELECT 'delivery', dc.code, dc.id FROM delivery_channels dc
UNION ALL SELECT 'payment', pm.code, pm.id FROM payment_methods pm
UNION ALL SELECT 'source', ss.code, ss.id FROM sales_sources ss
UNION ALL SELECT 'disposition', dt.code, dt.id FROM disposition_types dt;

-- ---------------------------------------------------------------------------
-- 5. Customers. Every named CRM row is imported, even without a sale. The CRM
--    conditions are written with traits_source = 'workbook' before any order
--    exists, so the derive trigger cannot overwrite them.
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    cur               record;
    v_clean_name      text;
    v_phone_digits    text;
    v_candidate_count integer;
    v_phone_match_id  bigint;
    v_only_id         bigint;
    v_customer_id     bigint;
    v_gender          smallint;
    v_price           smallint;
    v_urgency         smallint;
    v_talk            smallint;
    v_type            smallint;
    v_relationship    smallint;
    v_channel         smallint;
    v_from_workbook   boolean;
    v_created_ids     bigint[] := '{}';
    v_created         integer := 0;
    v_traits_written  integer := 0;
BEGIN
    FOR cur IN
        SELECT cus.source_key, cus.name, cus.phone, cus.notes,
               cus.gender_code, cus.price_grade_code, cus.urgency_grade_code,
               cus.talk_grade_code, cus.customer_type_code,
               cus.preferred_channel_code, cus.relationship_code
          FROM raka_legacy_customers cus
         WHERE btrim(coalesce(cus.name, '')) <> ''
           AND NOT EXISTS (
                   SELECT 1
                     FROM workbook_customer_keys wck
                    WHERE wck.customer_key = cus.source_key
               )
         ORDER BY cus.source_key
    LOOP
        v_clean_name := btrim(regexp_replace(cur.name, '\s+', ' ', 'g'));
        v_phone_digits := regexp_replace(coalesce(cur.phone, ''), '\D', '', 'g');

        v_gender := (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'gender' AND d.code = cur.gender_code);
        v_price := (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'price' AND d.code = cur.price_grade_code);
        v_urgency := (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'urgency' AND d.code = cur.urgency_grade_code);
        v_talk := (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'talk' AND d.code = cur.talk_grade_code);
        v_type := (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'customer_type' AND d.code = cur.customer_type_code);
        v_relationship := (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'relationship' AND d.code = cur.relationship_code);
        v_channel := (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'delivery' AND d.code = cur.preferred_channel_code);

        v_from_workbook := (v_gender IS NOT NULL OR v_price IS NOT NULL OR v_urgency IS NOT NULL
                            OR v_talk IS NOT NULL OR v_type IS NOT NULL OR v_channel IS NOT NULL);

        SELECT count(*),
               (array_agg(cus.id) FILTER (
                   WHERE v_phone_digits <> ''
                     AND regexp_replace(coalesce(cus.phone, ''), '\D', '', 'g') = v_phone_digits
               ))[1],
               (array_agg(cus.id))[1]
          INTO v_candidate_count, v_phone_match_id, v_only_id
          FROM customers cus
         WHERE cus.deleted_at IS NULL
           AND lower(btrim(regexp_replace(cus.name, '\s+', ' ', 'g'))) = lower(v_clean_name)
           AND NOT (cus.id = ANY (v_created_ids))
           AND NOT EXISTS (
                   SELECT 1
                     FROM workbook_customer_keys wck
                    WHERE wck.customer_id = cus.id
               );

        IF v_phone_match_id IS NOT NULL THEN
            v_customer_id := v_phone_match_id;
        ELSIF v_candidate_count = 1 THEN
            v_customer_id := v_only_id;
        ELSE
            v_customer_id := NULL;
        END IF;

        IF v_customer_id IS NULL THEN
            INSERT INTO customers (name, phone, notes,
                                   gender_id, price_grade_id, urgency_grade_id, talk_grade_id,
                                   customer_type_id, relationship_id, preferred_channel_id,
                                   traits_source, traits_updated_at)
            VALUES (v_clean_name,
                    nullif(btrim(cur.phone), ''),
                    nullif(btrim(cur.notes), ''),
                    v_gender, v_price, v_urgency, v_talk,
                    v_type, v_relationship, v_channel,
                    CASE WHEN v_from_workbook THEN 'workbook' END,
                    CASE WHEN v_from_workbook THEN now() END)
            RETURNING id INTO v_customer_id;

            v_created_ids := array_append(v_created_ids, v_customer_id);
            v_created := v_created + 1;
        ELSIF v_from_workbook THEN
            -- A matched customer keeps a hand-set condition; anything unset or
            -- previously derived is refreshed from the CRM sheet.
            UPDATE customers c SET
                gender_id            = coalesce(v_gender, c.gender_id),
                price_grade_id       = coalesce(v_price, c.price_grade_id),
                urgency_grade_id     = coalesce(v_urgency, c.urgency_grade_id),
                talk_grade_id        = coalesce(v_talk, c.talk_grade_id),
                customer_type_id     = coalesce(v_type, c.customer_type_id),
                relationship_id      = coalesce(v_relationship, c.relationship_id),
                preferred_channel_id = coalesce(v_channel, c.preferred_channel_id),
                traits_source        = 'workbook',
                traits_updated_at    = now()
             WHERE c.id = v_customer_id
               AND (c.traits_source IS NULL OR c.traits_source = 'workbook');

            v_traits_written := v_traits_written + 1;
        END IF;

        INSERT INTO workbook_customer_keys (customer_key, customer_id)
        VALUES (cur.source_key, v_customer_id)
        ON CONFLICT (customer_key) DO NOTHING;
    END LOOP;

    UPDATE raka_workbook_run SET customers_created = v_created;

    RAISE NOTICE 'workbook_import: created % customer(s) from legacy CRM and chat rows, refreshed traits on % existing customer(s)',
        v_created, v_traits_written;

    IF EXISTS (
        SELECT 1 FROM raka_legacy_customers
         WHERE btrim(coalesce(name, '')) = ''
    ) THEN
        RAISE NOTICE 'workbook_import: skipped % legacy CRM row(s) without a name',
            (SELECT count(*) FROM raka_legacy_customers WHERE btrim(coalesce(name, '')) = '');
    END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 6. Catalog resolution. Exact name match with a single live candidate only;
--    otherwise one archived product for clearly single items, or a snapshot
--    with no catalog link for ambiguous and composite names. A created product
--    carries the category and brand split out of the workbook category column.
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    cur           record;
    v_match_count integer;
    v_product_id  bigint;
    v_created     integer := 0;
BEGIN
    FOR cur IN
        SELECT DISTINCT ON (cand.product_key)
               cand.product_key,
               cand.product_name,
               cand.category,
               cand.brand,
               cand.unit_price,
               cand.catalog_eligible
          FROM (
              SELECT lower(btrim(regexp_replace(son.product_name, '\s+', ' ', 'g'))) AS product_key,
                     btrim(regexp_replace(son.product_name, '\s+', ' ', 'g')) AS product_name,
                     nullif(coalesce(nullif(btrim(split.parts[1]), ''), btrim(coalesce(son.category, ''))), '') AS category,
                     nullif(btrim(split.parts[2]), '') AS brand,
                     son.merchandise_satang / son.quantity AS unit_price,
                     coalesce(
                         CASE
                             WHEN jsonb_typeof(son.payload -> 'catalog_eligible') = 'boolean'
                                 THEN (son.payload ->> 'catalog_eligible')::boolean
                         END,
                         btrim(regexp_replace(son.product_name, '\s+', ' ', 'g'))
                             !~* '[+,/&;]|(^|[[:space:]])(and|with|combo|bundle|set|free)([[:space:]]|$)|และ|พร้อม|แถม|ชุด|ฟรี'
                     ) AS catalog_eligible,
                     son.sale_date,
                     son.source_id
                FROM raka_legacy_sales son
                CROSS JOIN LATERAL (
                    SELECT regexp_match(btrim(coalesce(son.category, '')), '^(.*?)\s*\(([^()]*)\)\s*$') AS parts
                ) split
          ) cand
         ORDER BY cand.product_key, cand.sale_date DESC, cand.source_id DESC
    LOOP
        CONTINUE WHEN EXISTS (
            SELECT 1 FROM workbook_product_keys wpk WHERE wpk.product_key = cur.product_key
        );

        SELECT count(*), min(prd.id)
          INTO v_match_count, v_product_id
          FROM products prd
         WHERE prd.deleted_at IS NULL
           AND lower(btrim(regexp_replace(prd.name, '\s+', ' ', 'g'))) = cur.product_key;

        IF v_match_count = 1 THEN
            INSERT INTO workbook_product_keys
                (product_key, product_name, product_id, resolution, catalog_eligible)
            VALUES
                (cur.product_key, cur.product_name, v_product_id, 'linked', cur.catalog_eligible)
            ON CONFLICT (product_key) DO NOTHING;
        ELSIF v_match_count = 0 AND cur.catalog_eligible THEN
            INSERT INTO products
                (name, type, sku, price_satang, regular_price_satang,
                 cost_satang, stock_qty, status, category, brand)
            VALUES
                (cur.product_name, 'simple', NULL, greatest(cur.unit_price, 0),
                 greatest(cur.unit_price, 0), 0, 0, 'archived', cur.category, cur.brand)
            RETURNING id INTO v_product_id;

            v_created := v_created + 1;

            INSERT INTO workbook_product_keys
                (product_key, product_name, product_id, resolution, catalog_eligible)
            VALUES
                (cur.product_key, cur.product_name, v_product_id, 'created', true);
        ELSE
            INSERT INTO workbook_product_keys
                (product_key, product_name, product_id, resolution, catalog_eligible)
            VALUES
                (cur.product_key, cur.product_name, NULL, 'snapshot', cur.catalog_eligible)
            ON CONFLICT (product_key) DO NOTHING;
        END IF;
    END LOOP;

    UPDATE raka_workbook_run SET products_created = v_created;

    RAISE NOTICE 'workbook_import: created % archived catalog product(s)', v_created;
END $$;

-- ---------------------------------------------------------------------------
-- 7. Chat threads. One row per workbook chat label, linked to the person behind
--    it. The label is stored verbatim: "Anuwat JL (Order 2)" keeps its suffix.
-- ---------------------------------------------------------------------------

INSERT INTO chat_threads (platform, display_name, customer_id, source_id,
                          external_ref, first_seen_on, last_seen_on, import_id)
SELECT coalesce(nullif(btrim(thr.platform), ''), 'facebook'),
       btrim(thr.display_name),
       wck.customer_id,
       (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'source' AND d.code = thr.source_code),
       nullif(btrim(thr.external_ref), ''),
       thr.first_seen_on,
       thr.last_seen_on,
       run.import_id
  FROM raka_legacy_threads thr
  JOIN workbook_customer_keys wck ON wck.customer_key = thr.customer_key
 CROSS JOIN raka_workbook_run run
ON CONFLICT (platform, display_name) DO NOTHING;

UPDATE raka_workbook_run
   SET threads_created = (
           SELECT count(*)
             FROM chat_threads cht
            WHERE cht.display_name IN (SELECT btrim(thr.display_name) FROM raka_legacy_threads thr)
       );

-- ---------------------------------------------------------------------------
-- 8. Orders. One order per legacy sale, keyed by source_id. Existing orders are
--    skipped, never updated; the idempotency key plus legacy_id makes a second
--    run a no-op.
-- ---------------------------------------------------------------------------

WITH inserted AS (
    INSERT INTO orders (
        legacy_id, order_no, customer_id, sale_date, status, payment_status,
        delivery_method, items_subtotal_satang, bargained_total_satang,
        shipping_paid_satang, shipping_actual_satang, cost_total_satang,
        cost_source, fees_satang, notes, source, legacy_meta, created_by,
        idempotency_key,
        chat_thread_id, chat_name, source_id, gender_id, price_grade_id,
        urgency_grade_id, talk_grade_id, customer_type_id, delivery_channel_id,
        preferred_channel_id, payment_method_id, tracking_no, settlement_note,
        list_price_total_satang, list_profit_satang, legacy_profit_satang,
        source_sheet, source_row, import_id
    )
    SELECT
        son.source_id,
        'IMP-' || lpad(son.source_id::text, 10, '0'),
        wck.customer_id,
        (son.sale_date::timestamp AT TIME ZONE 'Asia/Bangkok'),
        CASE
            WHEN son.merchandise_satang = 0 THEN 'shipped'
            WHEN son.received_satang IS NOT NULL
                 AND son.received_satang >= son.merchandise_satang THEN 'shipped'
            ELSE 'pending'
        END,
        CASE WHEN son.merchandise_satang = 0 THEN 'paid' ELSE 'unpaid' END,
        nullif(btrim(son.ship_method), ''),
        son.merchandise_satang,
        son.merchandise_satang,
        CASE
            WHEN son.received_satang IS NULL THEN 0
            ELSE greatest(son.received_satang - son.merchandise_satang, 0)
        END,
        0,
        coalesce(son.cost_satang, 0),
        'legacy_total',
        coalesce(son.fees_satang, 0),
        nullif(btrim(son.notes), ''),
        'import',
        jsonb_build_object(
            'import_channel', 'workbook_legacy_sales',
            'workbook_import_id', run.import_id,
            'source_name', run.source_name,
            'content_sha256', run.content_sha256,
            'legacy_source_id', son.source_id,
            'legacy_row_payload', son.payload,
            'product_name', nullif(btrim(son.product_name), ''),
            'category', nullif(btrim(son.category), ''),
            'quantity', son.quantity,
            'merchandise_satang', son.merchandise_satang,
            'received_satang_input', son.received_satang,
            'delivery_collected_satang', CASE
                WHEN son.received_satang IS NULL THEN 0
                ELSE greatest(son.received_satang - son.merchandise_satang, 0)
            END,
            'cost_satang', son.cost_satang,
            'cost_unknown', son.cost_satang IS NULL,
            'selling_status', nullif(btrim(son.selling_status), ''),
            'ship_method', nullif(btrim(son.ship_method), ''),
            'channel_text', son.payload -> 'channel_text',
            'channel_flags', son.payload -> 'flags',
            'source_label', son.payload -> 'source_label',
            'external_ref', nullif(btrim(son.external_ref), ''),
            'catalog_eligible', prd.catalog_eligible,
            'stock_movements', 'none'
        ),
        run.owner_id,
        'workbook:sales:' || son.source_id::text,
        cht.id,
        btrim(son.chat_name),
        (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'source' AND d.code = son.source_code),
        (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'gender' AND d.code = son.gender_code),
        (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'price' AND d.code = son.price_grade_code),
        (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'urgency' AND d.code = son.urgency_grade_code),
        (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'talk' AND d.code = son.talk_grade_code),
        (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'customer_type' AND d.code = son.customer_type_code),
        (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'delivery' AND d.code = son.delivery_channel_code),
        (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'delivery' AND d.code = son.preferred_channel_code),
        (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'payment' AND d.code = son.payment_method_code),
        nullif(btrim(son.tracking_no), ''),
        nullif(btrim(son.settlement_note), ''),
        son.list_price_satang,
        son.list_profit_satang,
        son.legacy_profit_satang,
        'สรุปยอดปิดการขาย',
        son.source_row,
        run.import_id
      FROM raka_legacy_sales son
      JOIN workbook_customer_keys wck ON wck.customer_key = son.customer_key
      JOIN workbook_product_keys prd
        ON prd.product_key = lower(btrim(regexp_replace(son.product_name, '\s+', ' ', 'g')))
      LEFT JOIN chat_threads cht
        ON cht.platform = 'facebook' AND cht.display_name = btrim(son.chat_name)
     CROSS JOIN raka_workbook_run run
     WHERE NOT EXISTS (
             SELECT 1
               FROM orders ord
              WHERE ord.idempotency_key = 'workbook:sales:' || son.source_id::text
                 OR ord.legacy_id = son.source_id
           )
    ON CONFLICT DO NOTHING
    RETURNING id, legacy_id
)
INSERT INTO raka_workbook_new_orders (order_id, source_id)
SELECT id, legacy_id FROM inserted;

UPDATE raka_workbook_run
   SET orders_created = (SELECT count(*) FROM raka_workbook_new_orders);

-- A sale whose order already exists is skipped, never rewritten. Record why so
-- the operator can tell an idempotent re-run from a legacy id collision.
INSERT INTO audit_log (actor_id, action, entity, entity_id, before, after)
SELECT run.owner_id,
       'workbook_import.order_skipped',
       'orders',
       ord.id::text,
       NULL,
       jsonb_build_object(
           'workbook_import_id', run.import_id,
           'legacy_source_id', skipped.source_id,
           'order_no', ord.order_no,
           'reason', CASE
               WHEN ord.legacy_id = skipped.source_id THEN 'legacy_id_present'
               ELSE 'idempotency_key_present'
           END
       )
  FROM raka_workbook_run run
 CROSS JOIN (
     SELECT son.source_id, min(ord.id) AS order_id
       FROM raka_legacy_sales son
       JOIN orders ord
         ON (ord.idempotency_key = 'workbook:sales:' || son.source_id::text
             OR ord.legacy_id = son.source_id)
      GROUP BY son.source_id
 ) skipped
  JOIN orders ord ON ord.id = skipped.order_id
 WHERE NOT EXISTS (
         SELECT 1
           FROM raka_workbook_new_orders nwo
          WHERE nwo.order_id = ord.id
       );

-- ---------------------------------------------------------------------------
-- 9. Order items. One line for an evenly divisible aggregate row, two integer
--    lines otherwise, so the line sum always equals the billed amount.
-- ---------------------------------------------------------------------------

INSERT INTO order_items (
    order_id, product_id, name_snapshot, sku_snapshot, qty,
    unit_price_satang, unit_cost_satang, line_price_satang, line_cost_satang,
    cost_source, notes, category_snapshot, brand_snapshot
)
SELECT
    nwo.order_id,
    prd.product_id,
    btrim(regexp_replace(son.product_name, '\s+', ' ', 'g')),
    NULL,
    son.quantity,
    son.merchandise_satang / son.quantity,
    coalesce(son.cost_satang, 0) / son.quantity,
    son.merchandise_satang,
    coalesce(son.cost_satang, 0),
    CASE WHEN son.cost_satang IS NULL THEN 'legacy_total' ELSE 'legacy_allocated' END,
    CASE WHEN son.cost_satang IS NULL THEN 'legacy cost unknown' END,
    nullif(btrim(son.item_category), ''),
    nullif(btrim(son.item_brand), '')
  FROM raka_workbook_new_orders nwo
  JOIN raka_legacy_sales son ON son.source_id = nwo.source_id
  JOIN workbook_product_keys prd
    ON prd.product_key = lower(btrim(regexp_replace(son.product_name, '\s+', ' ', 'g')))
 WHERE son.merchandise_satang % son.quantity = 0
   AND NOT EXISTS (
           SELECT 1 FROM order_items oit WHERE oit.order_id = nwo.order_id
       );

INSERT INTO order_items (
    order_id, product_id, name_snapshot, sku_snapshot, qty,
    unit_price_satang, unit_cost_satang, line_price_satang, line_cost_satang,
    cost_source, notes, category_snapshot, brand_snapshot
)
SELECT
    split.order_id,
    split.product_id,
    split.name_snapshot,
    NULL,
    line.qty,
    line.unit_price,
    line.line_cost / line.qty,
    line.line_price,
    line.line_cost,
    split.cost_source,
    split.note,
    split.category_snapshot,
    split.brand_snapshot
  FROM (
      SELECT
          nwo.order_id,
          prd.product_id,
          btrim(regexp_replace(son.product_name, '\s+', ' ', 'g')) AS name_snapshot,
          son.quantity AS qty_total,
          son.merchandise_satang / son.quantity AS base_price,
          son.merchandise_satang
              - (son.quantity - 1) * (son.merchandise_satang / son.quantity) AS remainder_price,
          coalesce(son.cost_satang, 0) AS cost_total,
          CASE
              WHEN son.merchandise_satang > 0 THEN
                  coalesce(son.cost_satang, 0)
                  * ((son.quantity - 1) * (son.merchandise_satang / son.quantity))
                  / son.merchandise_satang
              ELSE 0
          END AS tail_cost,
          CASE WHEN son.cost_satang IS NULL THEN 'legacy_total' ELSE 'legacy_allocated' END AS cost_source,
          CASE
              WHEN son.cost_satang IS NULL THEN 'legacy aggregate split; legacy cost unknown'
              ELSE 'legacy aggregate split'
          END AS note,
          nullif(btrim(son.item_category), '') AS category_snapshot,
          nullif(btrim(son.item_brand), '') AS brand_snapshot
        FROM raka_workbook_new_orders nwo
        JOIN raka_legacy_sales son ON son.source_id = nwo.source_id
        JOIN workbook_product_keys prd
          ON prd.product_key = lower(btrim(regexp_replace(son.product_name, '\s+', ' ', 'g')))
       WHERE son.quantity > 1
         AND son.merchandise_satang % son.quantity <> 0
         AND NOT EXISTS (
                 SELECT 1 FROM order_items oit WHERE oit.order_id = nwo.order_id
             )
  ) split
 CROSS JOIN LATERAL (
     VALUES
         (1,
          split.remainder_price,
          split.remainder_price,
          split.cost_total - split.tail_cost),
         (split.qty_total - 1,
          split.base_price,
          (split.qty_total - 1) * split.base_price,
          split.tail_cost)
 ) AS line(qty, unit_price, line_price, line_cost);

-- ---------------------------------------------------------------------------
-- 10. Received payments. Exactly one legacy payment per positive received
--     amount, on the rail the workbook names; the trigger recomputes
--     paid_total_satang and payment_status.
-- ---------------------------------------------------------------------------

INSERT INTO payments (
    order_id, direction, amount_satang, method, paid_at, reference, note,
    idempotency_key, payment_method_id
)
SELECT
    nwo.order_id,
    'in',
    son.received_satang,
    'legacy',
    ord.sale_date,
    'workbook:' || son.source_id::text,
    'Legacy workbook received amount (delivery included when it exceeds merchandise)',
    'workbook:payment:' || son.source_id::text,
    (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'payment' AND d.code = son.payment_method_code)
  FROM raka_workbook_new_orders nwo
  JOIN raka_legacy_sales son ON son.source_id = nwo.source_id
  JOIN orders ord ON ord.id = nwo.order_id
 WHERE son.received_satang IS NOT NULL
   AND son.received_satang > 0
   AND NOT EXISTS (
           SELECT 1
             FROM payments pay
            WHERE pay.idempotency_key = 'workbook:payment:' || son.source_id::text
       )
ON CONFLICT DO NOTHING;

UPDATE raka_workbook_run
   SET payments_created = (
           SELECT count(*)
             FROM payments pay
             JOIN raka_workbook_new_orders nwo ON nwo.order_id = pay.order_id
       );

-- ---------------------------------------------------------------------------
-- 11. Dispositions. Conversations that never became a counted sale. A row that
--     names several people becomes one row per person with the same source_row
--     and the same detail text.
-- ---------------------------------------------------------------------------

INSERT INTO order_dispositions (
    occurred_on, period_text, chat_thread_id, raw_chat_name, source_id,
    disposition_type_id, detail, amount_satang, import_id, source_row
)
SELECT
    dsp.occurred_on,
    nullif(btrim(dsp.period_text), ''),
    cht.id,
    btrim(dsp.raw_chat_name),
    (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'source' AND d.code = dsp.source_code),
    (SELECT d.id FROM raka_dimensions d WHERE d.kind = 'disposition' AND d.code = dsp.disposition_code),
    dsp.detail,
    dsp.amount_satang,
    run.import_id,
    dsp.source_row
  FROM raka_legacy_dispositions dsp
  LEFT JOIN chat_threads cht
    ON cht.platform = 'facebook' AND cht.display_name = btrim(dsp.raw_chat_name)
 CROSS JOIN raka_workbook_run run
 WHERE NOT EXISTS (
         SELECT 1
           FROM order_dispositions od
          WHERE od.import_id = run.import_id
            AND od.source_row = dsp.source_row
            AND od.raw_chat_name = btrim(dsp.raw_chat_name)
       );

UPDATE raka_workbook_run run
   SET dispositions_created = (
           SELECT count(*)
             FROM order_dispositions od
            WHERE od.import_id = run.import_id
       );

-- ---------------------------------------------------------------------------
-- 12. Reconciliation. Every metric the workbook prints is recomputed from the
--     rows this import owns and stored in workbook_reconciliations. A single
--     mismatch aborts the transaction unless the operator allowed drift.
-- ---------------------------------------------------------------------------

CREATE TEMP TABLE raka_workbook_observed (
    sheet_name text NOT NULL,
    metric     text NOT NULL,
    db_value   bigint NOT NULL,
    PRIMARY KEY (sheet_name, metric)
);

INSERT INTO raka_workbook_observed (sheet_name, metric, db_value)
SELECT 'สรุปยอดปิดการขาย', 'orders_count', count(*)
  FROM orders ord JOIN raka_workbook_run run ON ord.import_id = run.import_id;

INSERT INTO raka_workbook_observed (sheet_name, metric, db_value)
SELECT 'สรุปยอดปิดการขาย', 'qty', coalesce(sum(oit.qty), 0)
  FROM order_items oit
  JOIN orders ord ON ord.id = oit.order_id
  JOIN raka_workbook_run run ON ord.import_id = run.import_id;

INSERT INTO raka_workbook_observed (sheet_name, metric, db_value)
SELECT 'สรุปยอดปิดการขาย', 'revenue_satang', coalesce(sum(ord.items_subtotal_satang), 0)
  FROM orders ord JOIN raka_workbook_run run ON ord.import_id = run.import_id;

INSERT INTO raka_workbook_observed (sheet_name, metric, db_value)
SELECT 'สรุปยอดปิดการขาย', 'paid_satang', coalesce(sum(ord.paid_total_satang), 0)
  FROM orders ord JOIN raka_workbook_run run ON ord.import_id = run.import_id;

INSERT INTO raka_workbook_observed (sheet_name, metric, db_value)
SELECT 'สรุปยอดปิดการขาย', 'cost_satang', coalesce(sum(ord.cost_total_satang), 0)
  FROM orders ord JOIN raka_workbook_run run ON ord.import_id = run.import_id;

INSERT INTO raka_workbook_observed (sheet_name, metric, db_value)
SELECT 'สรุปยอดปิดการขาย', 'legacy_profit_satang', coalesce(sum(ord.legacy_profit_satang), 0)
  FROM orders ord JOIN raka_workbook_run run ON ord.import_id = run.import_id;

INSERT INTO raka_workbook_observed (sheet_name, metric, db_value)
SELECT 'สรุปยอดปิดการขาย', 'list_price_satang', coalesce(sum(ord.list_price_total_satang), 0)
  FROM orders ord JOIN raka_workbook_run run ON ord.import_id = run.import_id;

INSERT INTO raka_workbook_observed (sheet_name, metric, db_value)
SELECT 'สรุปยอดปิดการขาย', 'list_profit_satang', coalesce(sum(ord.list_profit_satang), 0)
  FROM orders ord JOIN raka_workbook_run run ON ord.import_id = run.import_id;

INSERT INTO raka_workbook_observed (sheet_name, metric, db_value)
SELECT 'สรุปยอดปิดการขาย', 'payments', count(*)
  FROM payments pay
  JOIN orders ord ON ord.id = pay.order_id
  JOIN raka_workbook_run run ON ord.import_id = run.import_id
 WHERE pay.direction = 'in';

INSERT INTO raka_workbook_observed (sheet_name, metric, db_value)
SELECT 'สรุปยอดปิดการขาย', 'chat_threads', count(*)
  FROM chat_threads cht
 WHERE cht.display_name IN (SELECT btrim(son.chat_name) FROM raka_legacy_sales son);

INSERT INTO raka_workbook_observed (sheet_name, metric, db_value)
SELECT 'โปรไฟล์ลูกค้า (CRM)', 'customers', count(*)
  FROM workbook_customer_keys wck
  JOIN raka_legacy_customers cus ON cus.source_key = wck.customer_key
 WHERE cus.sheet_name = 'โปรไฟล์ลูกค้า (CRM)';

INSERT INTO raka_workbook_observed (sheet_name, metric, db_value)
SELECT 'แชทที่ยกเลิกหรือสอบถาม', 'rows_ingested', count(DISTINCT od.source_row)
  FROM order_dispositions od
  JOIN raka_workbook_run run ON od.import_id = run.import_id;

INSERT INTO raka_workbook_observed (sheet_name, metric, db_value)
SELECT 'แชทที่ยกเลิกหรือสอบถาม', 'rows_written', count(*)
  FROM order_dispositions od
  JOIN raka_workbook_run run ON od.import_id = run.import_id;

-- The product sheet is a pivot of the category column: the database must see
-- exactly the same number of categories on the orders it just wrote.
INSERT INTO raka_workbook_observed (sheet_name, metric, db_value)
SELECT 'สรุปตามสินค้า', 'categories', count(DISTINCT nullif(btrim(ord.legacy_meta ->> 'category'), ''))
  FROM orders ord JOIN raka_workbook_run run ON ord.import_id = run.import_id;

-- The monthly sheet is derived, so its count is the number of sheet rows that
-- reached the archive (11 months plus the total line).
INSERT INTO raka_workbook_observed (sheet_name, metric, db_value)
SELECT 'สรุปรายเดือน', 'summary_rows', count(*)
  FROM workbook_import_rows wro
  JOIN raka_workbook_run run ON run.import_id = wro.import_id
 WHERE wro.sheet_name = 'สรุปรายเดือน'
   AND wro.row_number > 1;

INSERT INTO workbook_reconciliations (import_id, sheet_name, metric, excel_value, db_value)
SELECT run.import_id,
       tot.sheet_name,
       tot.metric,
       tot.excel_value,
       coalesce(obs.db_value, 0)
  FROM raka_workbook_totals tot
 CROSS JOIN raka_workbook_run run
  LEFT JOIN raka_workbook_observed obs
    ON obs.sheet_name = tot.sheet_name AND obs.metric = tot.metric
ON CONFLICT (import_id, sheet_name, metric) DO NOTHING;

DO $$
DECLARE
    v_drift text;
    v_allow boolean;
    v_metrics integer;
BEGIN
    SELECT coalesce(bool_or(allow_drift), false) INTO v_allow FROM raka_workbook_options;

    SELECT count(*) INTO v_metrics
      FROM workbook_reconciliations wrc
      JOIN raka_workbook_run run ON run.import_id = wrc.import_id;

    IF v_metrics <> (SELECT count(*) FROM raka_workbook_totals) THEN
        RAISE EXCEPTION 'workbook_import: reconciliation stored % metric(s) but % were supplied',
            v_metrics, (SELECT count(*) FROM raka_workbook_totals);
    END IF;

    SELECT string_agg(format('%s / %s: excel=%s db=%s', wrc.sheet_name, wrc.metric, wrc.excel_value, wrc.db_value),
                      '; ' ORDER BY wrc.sheet_name, wrc.metric)
      INTO v_drift
      FROM workbook_reconciliations wrc
      JOIN raka_workbook_run run ON run.import_id = wrc.import_id
     WHERE NOT wrc.matches;

    IF v_drift IS NULL THEN
        RAISE NOTICE 'workbook_import: reconciliation matched on % metric(s)', v_metrics;
        RETURN;
    END IF;

    IF NOT v_allow THEN
        RAISE EXCEPTION 'workbook_import: reconciliation failed: %', v_drift
            USING HINT = 'Fix the parse or rerun with --allow-drift to import anyway; the drift is then audited.';
    END IF;

    INSERT INTO audit_log (actor_id, action, entity, entity_id, before, after)
    SELECT run.owner_id,
           'workbook_reconciliation.drift',
           'workbook_imports',
           run.import_id::text,
           NULL,
           jsonb_build_object('drift', v_drift, 'metrics', v_metrics)
      FROM raka_workbook_run run;

    RAISE WARNING 'workbook_import: reconciliation drift allowed by operator: %', v_drift;
END $$;

-- ---------------------------------------------------------------------------
-- 13. Audit trail.
-- ---------------------------------------------------------------------------

INSERT INTO audit_log (actor_id, action, entity, entity_id, before, after)
SELECT run.owner_id,
       'workbook_import.order',
       'orders',
       ord.id::text,
       NULL,
       jsonb_build_object(
           'workbook_import_id', run.import_id,
           'order_no', ord.order_no,
           'legacy_id', ord.legacy_id,
           'customer_id', ord.customer_id,
           'chat_thread_id', ord.chat_thread_id,
           'chat_name', ord.chat_name,
           'sale_date', ord.sale_date,
           'source_row', ord.source_row,
           'items_subtotal_satang', ord.items_subtotal_satang,
           'bargained_total_satang', ord.bargained_total_satang,
           'shipping_paid_satang', ord.shipping_paid_satang,
           'cost_total_satang', ord.cost_total_satang,
           'fees_satang', ord.fees_satang,
           'legacy_profit_satang', ord.legacy_profit_satang,
           'paid_total_satang', ord.paid_total_satang,
           'payment_status', ord.payment_status,
           'status', ord.status
       )
  FROM raka_workbook_new_orders nwo
  JOIN orders ord ON ord.id = nwo.order_id
 CROSS JOIN raka_workbook_run run;

INSERT INTO audit_log (actor_id, action, entity, entity_id, before, after)
SELECT run.owner_id,
       'workbook_import.archive',
       'workbook_imports',
       run.import_id::text,
       NULL,
       jsonb_build_object(
           'source_name', run.source_name,
           'content_sha256', run.content_sha256,
           'archived_rows', (
               SELECT count(*) FROM workbook_import_rows wro WHERE wro.import_id = run.import_id
           ),
           'legacy_customers_input', (SELECT count(*) FROM raka_legacy_customers),
           'legacy_threads_input', (SELECT count(*) FROM raka_legacy_threads),
           'legacy_sales_input', (SELECT count(*) FROM raka_legacy_sales),
           'legacy_dispositions_input', (SELECT count(*) FROM raka_legacy_dispositions),
           'customers_created', run.customers_created,
           'threads_created', run.threads_created,
           'products_created', run.products_created,
           'orders_created', run.orders_created,
           'payments_created', run.payments_created,
           'dispositions_created', run.dispositions_created
       )
  FROM raka_workbook_run run;

-- ---------------------------------------------------------------------------
-- 14. Verification. Any violation raises and the caller rolls the whole
--     transaction back.
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    v_count bigint;
BEGIN
    -- Newly tracked orders must still exist with the expected identity.
    SELECT count(*) INTO v_count
      FROM raka_workbook_new_orders nwo
      LEFT JOIN orders ord ON ord.id = nwo.order_id
     WHERE ord.id IS NULL;

    IF v_count > 0 THEN
        RAISE EXCEPTION 'workbook_import: % tracked order(s) disappeared', v_count;
    END IF;

    SELECT count(*) INTO v_count
      FROM raka_workbook_new_orders nwo
      JOIN orders ord ON ord.id = nwo.order_id
     WHERE ord.legacy_id IS DISTINCT FROM nwo.source_id
        OR ord.idempotency_key IS DISTINCT FROM 'workbook:sales:' || nwo.source_id::text
        OR ord.source <> 'import'
        OR ord.created_by <> (SELECT owner_id FROM raka_workbook_run);

    IF v_count > 0 THEN
        RAISE EXCEPTION 'workbook_import: % imported order(s) have unexpected identity fields', v_count;
    END IF;

    -- Every supplied sale must resolve to exactly one order, and every order
    -- must keep a pointer back to the sheet row it came from.
    SELECT count(*) INTO v_count
      FROM (
          SELECT son.source_id
            FROM raka_legacy_sales son
            LEFT JOIN orders ord
              ON (ord.idempotency_key = 'workbook:sales:' || son.source_id::text
                  OR ord.legacy_id = son.source_id)
           GROUP BY son.source_id
          HAVING count(DISTINCT ord.id) <> 1
      ) bad;

    IF v_count > 0 THEN
        RAISE EXCEPTION 'workbook_import: % legacy sale(s) do not resolve to exactly one order', v_count;
    END IF;

    SELECT count(*) INTO v_count
      FROM raka_workbook_new_orders nwo
      JOIN raka_legacy_sales son ON son.source_id = nwo.source_id
      JOIN orders ord ON ord.id = nwo.order_id
      LEFT JOIN chat_threads cht ON cht.id = ord.chat_thread_id
     WHERE ord.source_sheet IS DISTINCT FROM 'สรุปยอดปิดการขาย'
        OR ord.source_row IS DISTINCT FROM son.source_row
        OR ord.import_id IS DISTINCT FROM (SELECT import_id FROM raka_workbook_run)
        OR ord.chat_name IS DISTINCT FROM btrim(son.chat_name)
        OR ord.source_id IS NULL
        OR cht.id IS NULL
        OR cht.customer_id IS DISTINCT FROM ord.customer_id;

    IF v_count > 0 THEN
        RAISE EXCEPTION 'workbook_import: % imported order(s) lost their sheet row, chat thread, or source', v_count;
    END IF;

    -- Every condition code supplied must have become the matching dimension id.
    SELECT count(*) INTO v_count
      FROM raka_workbook_new_orders nwo
      JOIN raka_legacy_sales son ON son.source_id = nwo.source_id
      JOIN orders ord ON ord.id = nwo.order_id
      LEFT JOIN raka_dimensions gen ON gen.kind = 'gender' AND gen.code = son.gender_code
      LEFT JOIN raka_dimensions prc ON prc.kind = 'price' AND prc.code = son.price_grade_code
      LEFT JOIN raka_dimensions urg ON urg.kind = 'urgency' AND urg.code = son.urgency_grade_code
      LEFT JOIN raka_dimensions tlk ON tlk.kind = 'talk' AND tlk.code = son.talk_grade_code
      LEFT JOIN raka_dimensions typ ON typ.kind = 'customer_type' AND typ.code = son.customer_type_code
      LEFT JOIN raka_dimensions dlv ON dlv.kind = 'delivery' AND dlv.code = son.delivery_channel_code
      LEFT JOIN raka_dimensions pdl ON pdl.kind = 'delivery' AND pdl.code = son.preferred_channel_code
      LEFT JOIN raka_dimensions pay ON pay.kind = 'payment' AND pay.code = son.payment_method_code
      LEFT JOIN raka_dimensions src ON src.kind = 'source' AND src.code = son.source_code
     WHERE ord.gender_id IS DISTINCT FROM gen.id
        OR ord.price_grade_id IS DISTINCT FROM prc.id
        OR ord.urgency_grade_id IS DISTINCT FROM urg.id
        OR ord.talk_grade_id IS DISTINCT FROM tlk.id
        OR ord.customer_type_id IS DISTINCT FROM typ.id
        OR ord.delivery_channel_id IS DISTINCT FROM dlv.id
        OR ord.preferred_channel_id IS DISTINCT FROM pdl.id
        OR ord.payment_method_id IS DISTINCT FROM pay.id
        OR ord.source_id IS DISTINCT FROM src.id;

    IF v_count > 0 THEN
        RAISE EXCEPTION 'workbook_import: % imported order(s) have a condition id that does not match its code', v_count;
    END IF;

    IF EXISTS (
        SELECT 1
          FROM raka_workbook_new_orders nwo
          JOIN raka_legacy_sales son ON son.source_id = nwo.source_id
          JOIN orders ord ON ord.id = nwo.order_id
         WHERE ord.items_subtotal_satang <> son.merchandise_satang
            OR ord.bargained_total_satang <> son.merchandise_satang
            OR ord.shipping_paid_satang <> CASE
                   WHEN son.received_satang IS NULL THEN 0
                   ELSE greatest(son.received_satang - son.merchandise_satang, 0)
               END
            OR ord.shipping_actual_satang <> 0
            OR ord.cost_total_satang <> coalesce(son.cost_satang, 0)
            OR ord.fees_satang <> coalesce(son.fees_satang, 0)
            OR ord.legacy_profit_satang IS DISTINCT FROM son.legacy_profit_satang
            OR ord.list_price_total_satang IS DISTINCT FROM son.list_price_satang
            OR ord.list_profit_satang IS DISTINCT FROM son.list_profit_satang
            OR ord.tracking_no IS DISTINCT FROM nullif(btrim(son.tracking_no), '')
            OR ord.settlement_note IS DISTINCT FROM nullif(btrim(son.settlement_note), '')
    ) THEN
        RAISE EXCEPTION 'workbook_import: imported order totals or condition snapshots do not match the legacy sale';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM raka_workbook_new_orders nwo
          JOIN raka_legacy_sales son ON son.source_id = nwo.source_id
          JOIN orders ord ON ord.id = nwo.order_id
         WHERE ord.status <> CASE
                   WHEN son.merchandise_satang = 0 THEN 'shipped'
                   WHEN son.received_satang IS NOT NULL
                        AND son.received_satang >= son.merchandise_satang THEN 'shipped'
                   ELSE 'pending'
               END
    ) THEN
        RAISE EXCEPTION 'workbook_import: imported order status does not match the paid-in-full rule';
    END IF;

    -- Item lines must add up to the order, with at most two lines per row.
    SELECT count(*) INTO v_count
      FROM raka_workbook_new_orders nwo
      JOIN raka_legacy_sales son ON son.source_id = nwo.source_id
      LEFT JOIN (
          SELECT oit.order_id,
                 sum(oit.line_price_satang) AS price_sum,
                 sum(oit.line_cost_satang)  AS cost_sum,
                 sum(oit.qty)               AS qty_sum,
                 count(*)                   AS line_count
            FROM order_items oit
           WHERE oit.order_id IN (SELECT order_id FROM raka_workbook_new_orders)
           GROUP BY oit.order_id
      ) agg ON agg.order_id = nwo.order_id
     WHERE agg.order_id IS NULL
        OR agg.price_sum <> son.merchandise_satang
        OR agg.cost_sum <> coalesce(son.cost_satang, 0)
        OR agg.qty_sum <> son.quantity
        OR agg.line_count > 2;

    IF v_count > 0 THEN
        RAISE EXCEPTION 'workbook_import: % imported order(s) have item lines that do not reconcile to the legacy row', v_count;
    END IF;

    -- The summary views are what the app reads, so they must reconcile to the
    -- orders themselves: every line carries a category and every order a
    -- preferred channel, and nothing is counted twice.
    SELECT count(*) INTO v_count
      FROM (
          SELECT coalesce(sum(bargained_total_satang), 0) AS order_revenue
            FROM orders
           WHERE status NOT IN ('cancelled', 'refunded')
      ) ord
     CROSS JOIN (SELECT coalesce(sum(revenue_satang), 0) AS line_revenue,
                        coalesce(sum(legacy_profit_satang), 0) AS line_profit
                   FROM v_product_summary) prd
     CROSS JOIN (SELECT coalesce(sum(revenue_satang), 0) AS channel_revenue FROM v_channel_summary) chn
     CROSS JOIN (SELECT coalesce(sum(legacy_profit_satang), 0) AS order_profit
                   FROM orders WHERE status NOT IN ('cancelled', 'refunded')) lp
     WHERE ord.order_revenue <> prd.line_revenue
        OR ord.order_revenue <> chn.channel_revenue
        OR lp.order_profit <> prd.line_profit;

    IF v_count > 0 THEN
        RAISE EXCEPTION 'workbook_import: the product or channel summary view does not add up to the orders it summarises';
    END IF;

    -- Payments must be exactly the received amount, written by the trigger.
    SELECT count(*) INTO v_count
      FROM raka_workbook_new_orders nwo
      JOIN raka_legacy_sales son ON son.source_id = nwo.source_id
      JOIN orders ord ON ord.id = nwo.order_id
      LEFT JOIN (
          SELECT pay.order_id,
                 count(*) AS payment_count,
                 sum(pay.amount_satang) AS amount_sum,
                 bool_and(pay.direction = 'in') AS all_in
            FROM payments pay
           WHERE pay.order_id IN (SELECT order_id FROM raka_workbook_new_orders)
           GROUP BY pay.order_id
      ) agg ON agg.order_id = nwo.order_id
     WHERE (CASE
                WHEN son.received_satang IS NOT NULL AND son.received_satang > 0 THEN
                    coalesce(agg.payment_count, 0) <> 1
                    OR agg.amount_sum IS DISTINCT FROM son.received_satang
                    OR agg.all_in IS DISTINCT FROM true
                ELSE coalesce(agg.payment_count, 0) <> 0
            END)
        OR ord.paid_total_satang <> CASE WHEN son.received_satang > 0 THEN son.received_satang ELSE 0 END
        OR ord.payment_status <> CASE
               WHEN ord.bargained_total_satang + ord.shipping_paid_satang <= 0 THEN 'paid'
               WHEN ord.paid_total_satang <= 0 THEN 'unpaid'
               WHEN ord.paid_total_satang < ord.bargained_total_satang + ord.shipping_paid_satang THEN 'partial'
               ELSE 'paid'
           END;

    IF v_count > 0 THEN
        RAISE EXCEPTION 'workbook_import: % imported order(s) have payment rows or payment totals that do not reconcile', v_count;
    END IF;

    -- Every supplied disposition must have been written exactly once, with the
    -- workbook date or its period text, and with a thread.
    SELECT count(*) INTO v_count
      FROM (
          SELECT dsp.source_row,
                 btrim(dsp.raw_chat_name) AS name,
                 count(od.id) AS written
            FROM raka_legacy_dispositions dsp
            LEFT JOIN order_dispositions od
              ON od.import_id = (SELECT import_id FROM raka_workbook_run)
             AND od.source_row = dsp.source_row
             AND od.raw_chat_name = btrim(dsp.raw_chat_name)
           GROUP BY dsp.source_row, btrim(dsp.raw_chat_name)
          HAVING count(od.id) <> 1
      ) bad;

    IF v_count > 0 THEN
        RAISE EXCEPTION 'workbook_import: % disposition row(s) were not written exactly once', v_count;
    END IF;

    IF EXISTS (
        SELECT 1
          FROM order_dispositions od
          JOIN raka_workbook_run run ON run.import_id = od.import_id
         WHERE od.chat_thread_id IS NULL
            OR (od.occurred_on IS NULL AND btrim(coalesce(od.period_text, '')) = '')
    ) THEN
        RAISE EXCEPTION 'workbook_import: a disposition is missing its chat thread or its date';
    END IF;

    -- The workbook records sales only.
    SELECT count(*) INTO v_count
      FROM stock_movements stk
     WHERE stk.order_id IN (SELECT order_id FROM raka_workbook_new_orders);

    IF v_count > 0 THEN
        RAISE EXCEPTION 'workbook_import: imported sales must not create stock movements, found %', v_count;
    END IF;

    -- Orders that existed before this run, including an earlier Dec 9 backfill,
    -- must be bit-for-bit unchanged.
    SELECT count(*) INTO v_count
      FROM raka_workbook_preexisting_orders pre
      LEFT JOIN orders ord ON ord.id = pre.id
     WHERE ord.id IS NULL
        OR ord.updated_at IS DISTINCT FROM pre.updated_at
        OR ord.paid_total_satang IS DISTINCT FROM pre.paid_total_satang
        OR ord.payment_status IS DISTINCT FROM pre.payment_status
        OR ord.items_subtotal_satang IS DISTINCT FROM pre.items_subtotal_satang
        OR ord.bargained_total_satang IS DISTINCT FROM pre.bargained_total_satang
        OR ord.shipping_paid_satang IS DISTINCT FROM pre.shipping_paid_satang
        OR ord.cost_total_satang IS DISTINCT FROM pre.cost_total_satang
        OR ord.fees_satang IS DISTINCT FROM pre.fees_satang
        OR ord.legacy_profit_satang IS DISTINCT FROM pre.legacy_profit_satang
        OR ord.chat_thread_id IS DISTINCT FROM pre.chat_thread_id
        OR ord.notes IS DISTINCT FROM pre.notes;

    IF v_count > 0 THEN
        RAISE EXCEPTION 'workbook_import: % pre-existing order(s) were modified; refusing to continue', v_count
            USING HINT = 'This import must only insert new orders. Inspect the diff and roll back.';
    END IF;

    SELECT count(*) INTO v_count
      FROM raka_workbook_preexisting_children pre
      LEFT JOIN (
          SELECT oit.order_id,
                 count(*) AS item_count,
                 coalesce(sum(oit.line_price_satang), 0) AS item_price_sum
            FROM order_items oit
           GROUP BY oit.order_id
      ) itm ON itm.order_id = pre.order_id
      LEFT JOIN (
          SELECT pay.order_id,
                 count(*) AS payment_count,
                 coalesce(sum(pay.amount_satang), 0) AS payment_sum
            FROM payments pay
           GROUP BY pay.order_id
      ) pay ON pay.order_id = pre.order_id
     WHERE coalesce(itm.item_count, 0) <> pre.item_count
        OR coalesce(itm.item_price_sum, 0) <> pre.item_price_sum
        OR coalesce(pay.payment_count, 0) <> pre.payment_count
        OR coalesce(pay.payment_sum, 0) <> pre.payment_sum;

    IF v_count > 0 THEN
        RAISE EXCEPTION 'workbook_import: % pre-existing order(s) gained or lost items or payments', v_count;
    END IF;

    -- The archive must still hold exactly the supplied row set.
    SELECT count(*) INTO v_count
      FROM workbook_import_rows wro
      JOIN raka_workbook_run run ON run.import_id = wro.import_id;

    IF v_count <> (SELECT count(*) FROM raka_workbook_rows) THEN
        RAISE EXCEPTION 'workbook_import: archive row count changed during the run';
    END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 15. Operator summary. Safe to read: no customer names or phone numbers.
-- ---------------------------------------------------------------------------

SELECT v.metric, v.value
  FROM (VALUES
      (1,  'source_name',
           (SELECT run.source_name FROM raka_workbook_run run)),
      (2,  'content_sha256',
           (SELECT run.content_sha256 FROM raka_workbook_run run)),
      (3,  'archive_import_id',
           (SELECT run.import_id::text FROM raka_workbook_run run)),
      (4,  'archived_sheet_rows',
           (SELECT count(*)::text
              FROM workbook_import_rows wro
              JOIN raka_workbook_run run ON run.import_id = wro.import_id)),
      (5,  'normalized_sheet_rows',
           (SELECT count(*)::text FROM raka_workbook_rows)),
      (6,  'legacy_customers_input',
           (SELECT count(*)::text FROM raka_legacy_customers)),
      (7,  'customers_created',
           (SELECT run.customers_created::text FROM raka_workbook_run run)),
      (8,  'customers_with_workbook_traits',
           (SELECT count(*)::text
              FROM workbook_customer_keys wck
              JOIN customers cus ON cus.id = wck.customer_id
             WHERE cus.traits_source = 'workbook')),
      (9,  'chat_threads_input',
           (SELECT count(*)::text FROM raka_legacy_threads)),
      (10, 'chat_threads_total',
           (SELECT count(*)::text
              FROM chat_threads cht
             WHERE cht.display_name IN (SELECT btrim(thr.display_name) FROM raka_legacy_threads thr))),
      (11, 'chat_threads_with_external_ref',
           (SELECT count(*)::text
              FROM chat_threads cht
             WHERE cht.external_ref IS NOT NULL
               AND cht.display_name IN (SELECT btrim(thr.display_name) FROM raka_legacy_threads thr))),
      (12, 'legacy_sales_input',
           (SELECT count(*)::text FROM raka_legacy_sales)),
      (13, 'orders_created',
           (SELECT count(*)::text FROM raka_workbook_new_orders)),
      (14, 'orders_already_present',
           ((SELECT count(*) FROM raka_legacy_sales)
            - (SELECT count(*) FROM raka_workbook_new_orders))::text),
      (15, 'order_items_created',
           (SELECT count(*)::text
              FROM order_items oit
             WHERE oit.order_id IN (SELECT order_id FROM raka_workbook_new_orders))),
      (16, 'payments_created',
           (SELECT count(*)::text
              FROM payments pay
             WHERE pay.order_id IN (SELECT order_id FROM raka_workbook_new_orders))),
      (17, 'dispositions_input',
           (SELECT count(*)::text FROM raka_legacy_dispositions)),
      (18, 'dispositions_written',
           (SELECT count(*)::text
              FROM order_dispositions od
             WHERE od.import_id = (SELECT import_id FROM raka_workbook_run))),
      (19, 'products_linked',
           (SELECT count(*)::text
              FROM workbook_product_keys wpk
             WHERE wpk.resolution = 'linked'
               AND wpk.product_key IN (
                       SELECT lower(btrim(regexp_replace(son.product_name, '\s+', ' ', 'g')))
                         FROM raka_legacy_sales son
                   ))),
      (20, 'products_created',
           (SELECT count(*)::text
              FROM workbook_product_keys wpk
             WHERE wpk.resolution = 'created'
               AND wpk.product_key IN (
                       SELECT lower(btrim(regexp_replace(son.product_name, '\s+', ' ', 'g')))
                         FROM raka_legacy_sales son
                   ))),
      (21, 'products_snapshot',
           (SELECT count(*)::text
              FROM workbook_product_keys wpk
             WHERE wpk.resolution = 'snapshot'
               AND wpk.product_key IN (
                       SELECT lower(btrim(regexp_replace(son.product_name, '\s+', ' ', 'g')))
                         FROM raka_legacy_sales son
                   ))),
      (22, 'order_categories',
           (SELECT count(DISTINCT nullif(btrim(ord.legacy_meta ->> 'category'), ''))::text
              FROM orders ord
              JOIN raka_workbook_run run ON run.import_id = ord.import_id)),
      (23, 'total_merchandise_satang',
           (SELECT coalesce(sum(son.merchandise_satang), 0)::text FROM raka_legacy_sales son)),
      (24, 'total_received_satang',
           (SELECT coalesce(sum(son.received_satang), 0)::text FROM raka_legacy_sales son)),
      (25, 'total_delivery_collected_satang',
           (SELECT coalesce(sum(CASE
                       WHEN son.received_satang IS NULL THEN 0
                       ELSE greatest(son.received_satang - son.merchandise_satang, 0)
                   END), 0)::text
              FROM raka_legacy_sales son)),
      (26, 'total_fees_satang',
           (SELECT coalesce(sum(son.fees_satang), 0)::text FROM raka_legacy_sales son)),
      (27, 'total_legacy_profit_satang',
           (SELECT coalesce(sum(son.legacy_profit_satang), 0)::text FROM raka_legacy_sales son)),
      (28, 'orders_with_tracking_no',
           (SELECT count(*)::text
              FROM orders ord
              JOIN raka_workbook_run run ON run.import_id = ord.import_id
             WHERE ord.tracking_no IS NOT NULL)),
      (29, 'orders_with_other_channel',
           (SELECT count(*)::text
              FROM orders ord
              JOIN raka_dimensions dlv ON dlv.kind = 'delivery' AND dlv.id = ord.delivery_channel_id
              JOIN raka_workbook_run run ON run.import_id = ord.import_id
             WHERE dlv.code = 'other')),
      (30, 'reconciliation_metrics',
           (SELECT count(*)::text
              FROM workbook_reconciliations wrc
              JOIN raka_workbook_run run ON run.import_id = wrc.import_id)),
      (31, 'reconciliation_mismatches',
           (SELECT count(*)::text
              FROM workbook_reconciliations wrc
              JOIN raka_workbook_run run ON run.import_id = wrc.import_id
             WHERE NOT wrc.matches)),
      (32, 'preexisting_orders_checked',
           (SELECT count(*)::text FROM raka_workbook_preexisting_orders))
  ) AS v(ord, metric, value)
 ORDER BY v.ord;