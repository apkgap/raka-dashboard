-- +goose Up
-- Reporting views. Every summary sheet of sales_report_fb_chats.xlsx becomes a
-- view over the same orders/order_items rows, so a summary can never disagree
-- with the detail. The Dashboard sheet and the two summary sheets are not
-- tables for that reason.
--
-- Money stays in satang. Statuses cancelled/refunded are excluded from revenue
-- aggregates, matching the workbook which never counted them as closed sales.

CREATE VIEW v_order_360 AS
SELECT
    o.id,
    o.order_no,
    o.sale_date,
    (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date AS sale_day,
    o.status,
    o.payment_status,
    o.source,
    o.customer_id,
    c.name AS customer_name,
    o.chat_thread_id,
    COALESCE(o.chat_name, t.display_name) AS chat_name,
    t.external_ref,
    ss.code AS source_code,
    ss.label_th AS source_label,
    g.code AS gender_code,
    g.label_th AS gender_label,
    pg.code AS price_grade_code,
    pg.label_th AS price_grade_label,
    ug.code AS urgency_grade_code,
    ug.label_th AS urgency_grade_label,
    tg.code AS talk_grade_code,
    tg.label_th AS talk_grade_label,
    ct.code AS customer_type_code,
    ct.label_th AS customer_type_label,
    dc.code AS delivery_channel_code,
    dc.label_th AS delivery_channel_label,
    pdc.code AS preferred_channel_code,
    pdc.label_th AS preferred_channel_label,
    pm.code AS payment_method_code,
    pm.label_th AS payment_method_label,
    o.tracking_no,
    o.settlement_note,
    o.notes,
    COALESCE(it.qty_total, 0) AS qty_total,
    COALESCE(it.lines_count, 0) AS lines_count,
    o.items_subtotal_satang,
    o.bargained_total_satang,
    o.shipping_paid_satang,
    o.shipping_actual_satang,
    o.fees_satang,
    o.cost_total_satang,
    o.paid_total_satang,
    o.due_total_satang,
    o.profit_satang,
    o.legacy_profit_satang,
    o.list_price_total_satang,
    o.list_profit_satang,
    o.import_id,
    o.source_sheet,
    o.source_row
FROM orders o
JOIN customers c ON c.id = o.customer_id
LEFT JOIN chat_threads t ON t.id = o.chat_thread_id
LEFT JOIN sales_sources ss ON ss.id = o.source_id
LEFT JOIN genders g ON g.id = o.gender_id
LEFT JOIN price_grades pg ON pg.id = o.price_grade_id
LEFT JOIN urgency_grades ug ON ug.id = o.urgency_grade_id
LEFT JOIN talk_grades tg ON tg.id = o.talk_grade_id
LEFT JOIN customer_types ct ON ct.id = o.customer_type_id
LEFT JOIN delivery_channels dc ON dc.id = o.delivery_channel_id
LEFT JOIN delivery_channels pdc ON pdc.id = o.preferred_channel_id
LEFT JOIN payment_methods pm ON pm.id = o.payment_method_id
LEFT JOIN LATERAL (
    SELECT SUM(oi.qty) AS qty_total, COUNT(*) AS lines_count
    FROM order_items oi WHERE oi.order_id = o.id
) it ON true;

COMMENT ON VIEW v_order_360 IS
    'One sale with the labels behind every condition code, so a screen needs no extra joins.';

CREATE VIEW v_customer_360 AS
WITH order_stats AS (
    SELECT customer_id,
           COUNT(*) AS orders_count,
           COALESCE(SUM(bargained_total_satang), 0)::bigint AS revenue_satang,
           COALESCE(SUM(paid_total_satang), 0)::bigint AS paid_satang,
           COALESCE(SUM(cost_total_satang), 0)::bigint AS cost_satang,
           COALESCE(SUM(profit_satang), 0)::bigint AS profit_satang,
           MAX((sale_date AT TIME ZONE 'Asia/Bangkok')::date) AS last_purchase_on
    FROM orders
    WHERE status NOT IN ('cancelled', 'refunded')
    GROUP BY customer_id
), item_stats AS (
    SELECT o.customer_id, COALESCE(SUM(oi.qty), 0)::bigint AS qty_total
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.status NOT IN ('cancelled', 'refunded')
    GROUP BY o.customer_id
), disposition_stats AS (
    SELECT customer_id, COUNT(*) AS dispositions_count
    FROM (
        SELECT t.customer_id
        FROM order_dispositions d
        JOIN chat_threads t ON t.id = d.chat_thread_id
        WHERE t.customer_id IS NOT NULL
    ) x
    GROUP BY customer_id
), thread_stats AS (
    SELECT customer_id, COUNT(*) AS chat_threads_count
    FROM chat_threads WHERE customer_id IS NOT NULL GROUP BY customer_id
)
SELECT
    c.id,
    c.name,
    c.phone,
    c.email,
    c.social_name,
    c.social_url,
    c.flag,
    c.flag_note,
    c.notes,
    c.traits_source,
    c.traits_updated_at,
    g.code AS gender_code,
    g.label_th AS gender_label,
    pg.code AS price_grade_code,
    pg.label_th AS price_grade_label,
    ug.code AS urgency_grade_code,
    ug.label_th AS urgency_grade_label,
    tg.code AS talk_grade_code,
    tg.label_th AS talk_grade_label,
    ct.code AS customer_type_code,
    ct.label_th AS customer_type_label,
    ct.is_reseller,
    rt.code AS relationship_code,
    rt.label_th AS relationship_label,
    dc.code AS preferred_channel_code,
    dc.label_th AS preferred_channel_label,
    pm.code AS preferred_payment_code,
    pm.label_th AS preferred_payment_label,
    COALESCE(os.orders_count, 0) AS orders_count,
    COALESCE(its.qty_total, 0) AS qty_total,
    COALESCE(os.revenue_satang, 0) AS revenue_satang,
    COALESCE(os.paid_satang, 0) AS paid_satang,
    COALESCE(os.cost_satang, 0) AS cost_satang,
    COALESCE(os.profit_satang, 0) AS profit_satang,
    CASE WHEN COALESCE(os.orders_count, 0) = 0 THEN 0
         ELSE (COALESCE(os.revenue_satang, 0) / os.orders_count)::bigint END AS average_order_satang,
    os.last_purchase_on,
    COALESCE(ds.dispositions_count, 0) AS dispositions_count,
    COALESCE(ts.chat_threads_count, 0) AS chat_threads_count,
    c.created_at,
    c.updated_at
FROM customers c
LEFT JOIN genders g ON g.id = c.gender_id
LEFT JOIN price_grades pg ON pg.id = c.price_grade_id
LEFT JOIN urgency_grades ug ON ug.id = c.urgency_grade_id
LEFT JOIN talk_grades tg ON tg.id = c.talk_grade_id
LEFT JOIN customer_types ct ON ct.id = c.customer_type_id
LEFT JOIN relationship_types rt ON rt.id = c.relationship_id
LEFT JOIN delivery_channels dc ON dc.id = c.preferred_channel_id
LEFT JOIN payment_methods pm ON pm.id = c.preferred_payment_method_id
LEFT JOIN order_stats os ON os.customer_id = c.id
LEFT JOIN item_stats its ON its.customer_id = c.id
LEFT JOIN disposition_stats ds ON ds.customer_id = c.id
LEFT JOIN thread_stats ts ON ts.customer_id = c.id
WHERE c.deleted_at IS NULL;

COMMENT ON VIEW v_customer_360 IS
    'Customer profile sheet: identity, current conditions, and purchase rollups derived from orders.';

CREATE VIEW v_dashboard_totals AS
SELECT
    COUNT(*)::bigint AS orders_count,
    COALESCE(SUM(it.qty_total), 0)::bigint AS qty_total,
    COALESCE(SUM(o.bargained_total_satang), 0)::bigint AS revenue_satang,
    COALESCE(SUM(o.paid_total_satang), 0)::bigint AS paid_satang,
    COALESCE(SUM(o.cost_total_satang), 0)::bigint AS cost_satang,
    COALESCE(SUM(o.profit_satang), 0)::bigint AS profit_satang,
    COALESCE(SUM(o.legacy_profit_satang), 0)::bigint AS legacy_profit_satang,
    CASE WHEN COALESCE(SUM(o.bargained_total_satang), 0) = 0 THEN 0
         ELSE (SUM(o.profit_satang) * 10000 / SUM(o.bargained_total_satang)) END::int AS margin_bp,
    CASE WHEN COALESCE(SUM(o.bargained_total_satang), 0) = 0 THEN 0
         ELSE (SUM(o.legacy_profit_satang) * 10000 / SUM(o.bargained_total_satang)) END::int AS legacy_margin_bp
FROM orders o
LEFT JOIN LATERAL (
    SELECT SUM(oi.qty) AS qty_total FROM order_items oi WHERE oi.order_id = o.id
) it ON true
WHERE o.status NOT IN ('cancelled', 'refunded');

COMMENT ON VIEW v_dashboard_totals IS
    'Dashboard headline row. margin_bp is the real margin after shipping and fees, in basis points; legacy_margin_bp is the figure the workbook prints (2160 = 21.60%), which ignores fees.';

CREATE VIEW v_monthly_summary AS
WITH per_order AS (
    SELECT o.id,
           to_char(o.sale_date AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM') AS month,
           o.bargained_total_satang,
           o.paid_total_satang,
           o.cost_total_satang,
           o.profit_satang,
           o.legacy_profit_satang,
           COALESCE(it.qty_total, 0) AS qty_total
    FROM orders o
    LEFT JOIN LATERAL (
        SELECT SUM(oi.qty) AS qty_total FROM order_items oi WHERE oi.order_id = o.id
    ) it ON true
    WHERE o.status NOT IN ('cancelled', 'refunded')
)
SELECT
    month,
    COUNT(*)::bigint AS orders_count,
    COALESCE(SUM(qty_total), 0)::bigint AS qty_total,
    COALESCE(SUM(bargained_total_satang), 0)::bigint AS revenue_satang,
    COALESCE(SUM(paid_total_satang), 0)::bigint AS paid_satang,
    COALESCE(SUM(cost_total_satang), 0)::bigint AS cost_satang,
    COALESCE(SUM(profit_satang), 0)::bigint AS profit_satang,
    CASE WHEN COALESCE(SUM(bargained_total_satang), 0) = 0 THEN 0
         ELSE (SUM(profit_satang) * 10000 / SUM(bargained_total_satang)) END::int AS margin_bp,
    CASE WHEN COALESCE(SUM(bargained_total_satang), 0) = 0 THEN 0
         ELSE (SUM(legacy_profit_satang) * 10000 / SUM(bargained_total_satang)) END::int AS legacy_margin_bp
FROM per_order
GROUP BY month
ORDER BY month;

COMMENT ON VIEW v_monthly_summary IS
    'Monthly sheet. Month buckets use Asia/Bangkok.';

CREATE VIEW v_product_summary AS
WITH per_item AS (
    SELECT o.id AS order_id,
           COALESCE(pr.category, NULLIF(btrim(oi.category_snapshot), ''), 'ไม่ระบุ') AS category,
           COALESCE(pr.brand, NULLIF(btrim(oi.brand_snapshot), ''), 'ไม่ระบุ') AS brand,
           oi.qty,
           oi.line_price_satang,
           oi.line_cost_satang,
           oi.line_price_satang - oi.line_cost_satang AS line_profit_satang,
           -- The workbook profit column is hand-maintained, so the sheet's
           -- per-category profit is the order's stored profit spread over its
           -- lines by value. One line per order makes this exact.
           ROUND(oi.line_price_satang::numeric
                 * COALESCE(o.legacy_profit_satang, 0)
                 / NULLIF(o.bargained_total_satang, 0)) AS line_legacy_profit_satang
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    LEFT JOIN products pr ON pr.id = oi.product_id
    WHERE o.status NOT IN ('cancelled', 'refunded')
)
SELECT
    category,
    brand,
    COUNT(DISTINCT order_id)::bigint AS orders_count,
    COALESCE(SUM(qty), 0)::bigint AS qty_total,
    COALESCE(SUM(line_price_satang), 0)::bigint AS revenue_satang,
    COALESCE(SUM(line_cost_satang), 0)::bigint AS cost_satang,
    COALESCE(SUM(line_profit_satang), 0)::bigint AS profit_satang,
    COALESCE(SUM(line_legacy_profit_satang), 0)::bigint AS legacy_profit_satang
FROM per_item
GROUP BY category, brand
ORDER BY revenue_satang DESC;

COMMENT ON VIEW v_product_summary IS
    'Product sheet. The workbook groups by category with the brand in parentheses; a line without a catalog product falls back to its own category snapshot, so a bundle never disappears into an unknown bucket.';

CREATE VIEW v_channel_summary AS
SELECT
    COALESCE(dc.code, 'unknown') AS channel_code,
    COALESCE(dc.label_th, 'ไม่ระบุ') AS channel_label,
    COUNT(*)::bigint AS orders_count,
    COALESCE(SUM(o.bargained_total_satang), 0)::bigint AS revenue_satang
FROM orders o
LEFT JOIN delivery_channels dc ON dc.id = o.preferred_channel_id
WHERE o.status NOT IN ('cancelled', 'refunded')
GROUP BY dc.code, dc.label_th
ORDER BY orders_count DESC;

COMMENT ON VIEW v_channel_summary IS
    'Dashboard block 1: orders and revenue by the channel the customer asked for (workbook column I), which is what the sheet counts. How an order actually shipped is orders.delivery_channel_id.';

CREATE VIEW v_grade_summary AS
SELECT 'price'::text AS dimension,
       pg.code AS grade_code,
       pg.label_th AS grade_label,
       COUNT(c.id)::bigint AS customers_count,
       COALESCE(SUM(cs.revenue_satang), 0)::bigint AS revenue_satang
FROM price_grades pg
LEFT JOIN customers c ON c.price_grade_id = pg.id AND c.deleted_at IS NULL
LEFT JOIN v_customer_360 cs ON cs.id = c.id
GROUP BY pg.code, pg.label_th, pg.severity
UNION ALL
SELECT 'urgency',
       ug.code,
       ug.label_th,
       COUNT(c.id)::bigint,
       COALESCE(SUM(cs.revenue_satang), 0)::bigint
FROM urgency_grades ug
LEFT JOIN customers c ON c.urgency_grade_id = ug.id AND c.deleted_at IS NULL
LEFT JOIN v_customer_360 cs ON cs.id = c.id
GROUP BY ug.code, ug.label_th, ug.severity
UNION ALL
SELECT 'talk',
       tg.code,
       tg.label_th,
       COUNT(c.id)::bigint,
       COALESCE(SUM(cs.revenue_satang), 0)::bigint
FROM talk_grades tg
LEFT JOIN customers c ON c.talk_grade_id = tg.id AND c.deleted_at IS NULL
LEFT JOIN v_customer_360 cs ON cs.id = c.id
GROUP BY tg.code, tg.label_th, tg.severity;

COMMENT ON VIEW v_grade_summary IS
    'Dashboard blocks 2-4: customers and lifetime revenue per grade, one row per grade per dimension.';

CREATE VIEW v_top_customers AS
SELECT id, name, orders_count, revenue_satang, price_grade_code, talk_grade_code, last_purchase_on
FROM v_customer_360
ORDER BY revenue_satang DESC
LIMIT 10;

COMMENT ON VIEW v_top_customers IS
    'Dashboard block 5: ten highest-spending customers.';

CREATE VIEW v_data_quality AS
SELECT 'order_without_chat_thread'::text AS issue,
       o.id::text AS entity_id,
       o.order_no AS reference,
       'order has no linked chat thread'::text AS detail
FROM orders o WHERE o.chat_thread_id IS NULL
UNION ALL
SELECT 'chat_thread_without_customer', t.id::text, t.display_name,
       'chat thread is not linked to a customer'
FROM chat_threads t WHERE t.customer_id IS NULL
UNION ALL
SELECT 'product_unlinked', oi.id::text, oi.name_snapshot,
       'order line has no catalog product'
FROM order_items oi WHERE oi.product_id IS NULL
UNION ALL
SELECT 'order_profit_negative', o.id::text, o.order_no,
       'order lost money after cost and fees'
FROM orders o
WHERE o.status NOT IN ('cancelled', 'refunded') AND o.profit_satang < 0
UNION ALL
SELECT 'legacy_profit_mismatch', o.id::text, o.order_no,
       'source profit column differs from net minus cost'
FROM orders o
WHERE o.legacy_profit_satang IS NOT NULL
  AND o.legacy_profit_satang <> (o.bargained_total_satang - o.cost_total_satang)
UNION ALL
SELECT 'customer_without_traits', c.id::text, c.name,
       'customer has no grade recorded'
FROM customers c
WHERE c.deleted_at IS NULL AND c.price_grade_id IS NULL AND c.talk_grade_id IS NULL
  AND c.urgency_grade_id IS NULL;

COMMENT ON VIEW v_data_quality IS
    'Every known inconsistency, one row each, so the console needs no bespoke query per check.';

-- +goose Down
DROP VIEW IF EXISTS v_data_quality;
DROP VIEW IF EXISTS v_top_customers;
DROP VIEW IF EXISTS v_grade_summary;
DROP VIEW IF EXISTS v_channel_summary;
DROP VIEW IF EXISTS v_product_summary;
DROP VIEW IF EXISTS v_monthly_summary;
DROP VIEW IF EXISTS v_dashboard_totals;
DROP VIEW IF EXISTS v_customer_360;
DROP VIEW IF EXISTS v_order_360;