-- +goose Up
-- An order keeps the grades it was sold under. Two kinds of row have none of
-- their own: orders imported before the customer was graded, and orders the POS
-- created before it copied the customer's grades. Both showed a blank cell in
-- the order list even though the shop already knows the answer, so the view
-- falls back to the customer's current grades when the order's snapshot is
-- empty.
--
-- The orders table is not touched: the sale still remembers what was true on the
-- day, and editing a customer tomorrow does not rewrite captured history.

CREATE OR REPLACE VIEW v_order_360 AS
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
LEFT JOIN price_grades pg ON pg.id = COALESCE(o.price_grade_id, c.price_grade_id)
LEFT JOIN urgency_grades ug ON ug.id = COALESCE(o.urgency_grade_id, c.urgency_grade_id)
LEFT JOIN talk_grades tg ON tg.id = COALESCE(o.talk_grade_id, c.talk_grade_id)
LEFT JOIN customer_types ct ON ct.id = o.customer_type_id
LEFT JOIN delivery_channels dc ON dc.id = o.delivery_channel_id
LEFT JOIN delivery_channels pdc ON pdc.id = o.preferred_channel_id
LEFT JOIN payment_methods pm ON pm.id = o.payment_method_id
LEFT JOIN LATERAL (
    SELECT SUM(oi.qty) AS qty_total, COUNT(*) AS lines_count
    FROM order_items oi WHERE oi.order_id = o.id
) it ON true;

-- +goose Down
CREATE OR REPLACE VIEW v_order_360 AS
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
