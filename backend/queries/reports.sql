-- name: OverviewTotals :one
SELECT
  COALESCE(SUM(bargained_total_satang), 0)::bigint AS revenue_satang,
  COUNT(*)::bigint AS orders_count,
  COALESCE(AVG(bargained_total_satang), 0)::bigint AS average_order_satang,
  COUNT(*) FILTER (WHERE status = 'paid')::bigint AS pending_shipments
FROM orders
WHERE (sale_date AT TIME ZONE 'Asia/Bangkok')::date BETWEEN $1::date AND $2::date
  AND status IN ('paid', 'shipped')
  AND payment_status = 'paid';

-- name: SalesSeries :many
SELECT
  d.day::date AS day,
  COALESCE(SUM(o.bargained_total_satang), 0)::bigint AS revenue_satang,
  COUNT(o.id)::bigint AS orders_count,
  COALESCE(SUM(
    (SELECT COALESCE(SUM(oi.qty), 0) FROM order_items oi WHERE oi.order_id = o.id)
  ), 0)::bigint AS units_sold
FROM generate_series($1::date, $2::date, interval '1 day') AS d(day)
LEFT JOIN orders o
  ON (o.sale_date AT TIME ZONE 'Asia/Bangkok')::date = d.day
 AND o.status IN ('paid', 'shipped')
 AND o.payment_status = 'paid'
GROUP BY d.day
ORDER BY d.day;

-- name: RecentOrders :many
SELECT
  o.id,
  o.order_no,
  c.name AS customer_name,
  o.sale_date,
  (o.bargained_total_satang + o.shipping_paid_satang)::bigint AS total_satang,
  o.status,
  o.payment_status
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.status NOT IN ('cancelled', 'refunded')
ORDER BY o.sale_date DESC
LIMIT $1::int;