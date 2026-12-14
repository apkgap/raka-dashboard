-- +goose Up
-- The quality screen listed the rows but could not open them: an unlinked order
-- line pointed at its own id, which no page understands, and a chat thread has
-- no order at all. The view now carries the order behind each row, so the table
-- can link straight to the order that needs fixing.

CREATE OR REPLACE VIEW v_data_quality AS
SELECT 'order_without_chat_thread'::text AS issue,
       o.id::text AS entity_id,
       o.order_no AS reference,
       'order has no linked chat thread'::text AS detail,
       o.id::text AS order_id
FROM orders o WHERE o.chat_thread_id IS NULL
UNION ALL
SELECT 'chat_thread_without_customer', t.id::text, t.display_name,
       'chat thread is not linked to a customer', NULL::text
FROM chat_threads t WHERE t.customer_id IS NULL
UNION ALL
SELECT 'product_unlinked', oi.id::text, oi.name_snapshot,
       'order line has no catalog product', oi.order_id::text
FROM order_items oi WHERE oi.product_id IS NULL
UNION ALL
SELECT 'order_profit_negative', o.id::text, o.order_no,
       'order lost money after cost and fees', o.id::text
FROM orders o
WHERE o.status NOT IN ('cancelled', 'refunded') AND o.profit_satang < 0
UNION ALL
SELECT 'legacy_profit_mismatch', o.id::text, o.order_no,
       'source profit column differs from net minus cost', o.id::text
FROM orders o
WHERE o.legacy_profit_satang IS NOT NULL
  AND o.legacy_profit_satang <> (o.bargained_total_satang - o.cost_total_satang)
UNION ALL
SELECT 'customer_without_traits', c.id::text, c.name,
       'customer has no grade recorded', NULL::text
FROM customers c
WHERE c.deleted_at IS NULL AND c.price_grade_id IS NULL AND c.talk_grade_id IS NULL
  AND c.urgency_grade_id IS NULL;;

-- +goose Down
DROP VIEW v_data_quality;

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
  AND c.urgency_grade_id IS NULL;;
