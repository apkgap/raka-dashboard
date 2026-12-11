# API contract — conditions, customers, orders, dispositions, reports

Base: `/api/v1`. Every response is `{ "data": … }`; errors are
`{ "error": { "code", "message", "fields?" } }` (`internal/httpserver/response.go`).
JSON is snake_case. Money is `*_satang` (integer, 1/100 baht). Dates are
`YYYY-MM-DD`; timestamps are RFC3339 with `+07:00`.

ขอบเขตของไฟล์นี้: dimensions, customers (list/detail/create/update/delete/traits/merge),
orders (list/detail/create), dispositions, payments, products, data-quality,
`workbook/reconciliations` และ reports ชุด `summary`/`monthly`/`products`/`channels`/
`grades`/`top-customers` รวมถึง `customer-mix`/`product-mix`/`payments/series`.
ยังไม่ครอบคลุมในไฟล์นี้: auth (`/auth/*` — ไม่มีเอกสารที่อื่น), การ browse workbook
(`/workbook/sheets`, `/workbook/sheets/{id}`) และ report ที่เหลือ (`overview`, `matrix`,
`customers`, `payment-methods`, `products/scatter`, `conversion`, `histogram`,
`sales-heatmap`, `activity`) — ดูเส้นทางจริงที่ `backend/internal/httpserver/router.go`

## Dimensions

`GET /dimensions`

```json
{
  "genders": [{"id":1,"code":"M","label_th":"ชาย","sort_rank":0}],
  "price_grades": [{"id":1,"code":"A","label_th":"ไม่ต่อเลย (ราคาเต็ม)","description":"…","rounds_min":0,"rounds_max":0,"typical_discount_satang":0,"min_margin_pct":25.0,"severity":0}],
  "urgency_grades": [{"id":1,"code":"A","label_th":"ใจเย็นมาก (รอพรี/ผ่อนได้)","sla_hours":336,"severity":0}],
  "talk_grades": [{"id":1,"code":"A","label_th":"ดีมาก (โอนไว/ไม่เรื่องมาก)","risk_level":"none","requires_prepayment":false,"severity":0}],
  "customer_types": [{"id":1,"code":"casual","label_th":"ขาจร (ซื้อครั้งเดียว)","is_reseller":false,"is_repeat":false}],
  "relationship_types": [{"id":1,"code":"new","label_th":"ลูกค้าใหม่"}],
  "delivery_channels": [{"id":1,"code":"parcel","label_th":"พัสดุ (EMS/Flash/SPX)","needs_tracking":true}],
  "payment_methods": [{"id":1,"code":"scb","label_th":"SCB","kind":"bank"}],
  "sales_sources": [{"id":1,"code":"e2ee","label_th":"แชทเข้ารหัส (E2EE)"}],
  "disposition_types": [{"id":1,"code":"refund","label_th":"คืนเงิน / ยกเลิก","is_negative":true}]
}
```

## Customer list

`GET /customers?query=&price_grade=&talk_grade=&urgency_grade=&type=&channel=&sort=revenue|recent|name&page=1&limit=25`

Filters take **codes** (`price_grade=E`). `page` 1..10000, `limit` 1..100.
`sort=revenue` orders by lifetime revenue descending (default).
`recent` orders by `last_purchase_on` descending, `name` by name ascending.

```json
{
  "items": [{
    "id": 1, "name": "Peerapras Surasarang", "phone": null,
    "gender_label": "ชาย",
    "price_grade_code": "E", "price_grade_label": "ต่อหนักมาก (5+ รอบ/ขอราคาทุน)",
    "talk_grade_code": "D", "talk_grade_label": "ยาก (จุกจิก/เลื่อน/เปลี่ยนใจ)",
    "urgency_grade_code": "F", "urgency_grade_label": "รอไม่ได้เลย (เร่งสุดๆ)",
    "customer_type_label": "พ่อค้า/รีเซล", "preferred_channel_label": "แมส (Lalamove/Bolt)",
    "orders_count": 13, "revenue_satang": 1238099, "last_purchase_on": "2026-10-19",
    "flag": "", "dispositions_count": 0
  }],
  "page": 1, "limit": 25, "total": 177
}
```

## Customer detail

`GET /customers/{id}`

```json
{
  "customer": {
    "id": 1, "name": "…", "phone": null, "email": null,
    "social_name": null, "social_url": null, "flag": "", "flag_note": null, "notes": null,
    "traits_source": "workbook", "traits_updated_at": "2026-10-20T10:00:00+07:00",
    "gender_code": "M", "gender_label": "ชาย",
    "price_grade_code": "E", "price_grade_label": "…",
    "urgency_grade_code": "F", "urgency_grade_label": "…",
    "talk_grade_code": "D", "talk_grade_label": "…",
    "customer_type_code": "reseller", "customer_type_label": "พ่อค้า/รีเซล",
    "relationship_code": "new", "relationship_label": "ลูกค้าใหม่",
    "preferred_channel_code": "mess", "preferred_channel_label": "แมส (Lalamove/Bolt)",
    "preferred_payment_code": null, "preferred_payment_label": null,
    "orders_count": 13, "qty_total": 13,
    "revenue_satang": 1238099, "paid_satang": 1246399, "cost_satang": 1142851,
    "profit_satang": 95338, "average_order_satang": 95238,
    "last_purchase_on": "2026-10-19", "dispositions_count": 0, "chat_threads_count": 3,
    "created_at": "…", "updated_at": "…"
  },
  "orders": [OrderSummary],
  "chat_threads": [{"id":7,"platform":"facebook","display_name":"Anuwat JL (Order 2)","external_ref":"Raka SR#1878","first_seen_on":"2026-02-10","last_seen_on":"2026-02-25","is_primary":false}],
  "dispositions": [Disposition]
}
```

`orders` here is capped at 100, newest first.

`PATCH /customers/{id}/traits`

Any subset of: `gender_code`, `price_grade_code`, `urgency_grade_code`,
`talk_grade_code`, `customer_type_code`, `relationship_code`,
`preferred_channel_code`, `preferred_payment_code`. Sends codes, not ids.
A `null` value clears the condition. Sets `traits_source = 'manual'`,
`traits_updated_at = now()` and writes an `audit_log` row
(`action='customer.traits'`, `entity='customer'`, before/after JSON).
Returns the same `customer` object as the detail endpoint.

Unknown code → `400 invalid_code`. Customer not found → `404 customer_not_found`.

`POST /customers/merge`

Body `{"from_id": 12, "to_id": 5}`. Moves `chat_threads` and
`order_dispositions` to `to_id`, then soft-deletes `from_id`
(`deleted_at = now()`). Refuses with `409 merge_has_orders` when `from_id` owns
orders. Refuses with `400 merge_same_customer` when ids are equal.
Writes `audit_log(action='customer.merge')`. Returns `{"moved_threads":2,"moved_dispositions":0}`.

## Orders

`GET /orders?query=&from=&to=&price_grade=&talk_grade=&urgency_grade=&channel=&source=&status=&page=&limit=`

`query` matches `order_no`, `chat_name`, or customer name (case-insensitive, `pg_trgm`).
`from`/`to` are `YYYY-MM-DD` on `sale_day`. Newest first.

```json
{"items": [{
  "id": 42, "order_no": "IMP-0000000187", "sale_day": "2026-03-01",
  "customer_id": 9, "customer_name": "Anuwat JL",
  "chat_name": "Anuwat JL (Order 1)",
  "price_grade_code": "E", "talk_grade_code": "F", "urgency_grade_code": "F",
  "delivery_channel_label": "แมส (Lalamove/Bolt)",
  "preferred_channel_code": "mess", "preferred_channel_label": "แมส (Lalamove/Bolt)",
  "payment_method_label": "KBank", "source_label": "แชทเข้ารหัส (E2EE)",
  "qty_total": 1, "revenue_satang": 90000, "paid_satang": 90000,
  "cost_satang": 70000, "profit_satang": 20000,
  "status": "shipped", "payment_status": "paid"
}], "page": 1, "limit": 25, "total": 217}
```

`GET /orders/{id}` returns `{ "order": Order360, "items": [...], "payments": [...] }`
where `Order360` is the list fields plus `tracking_no`, `settlement_note`,
`notes`, `external_ref`, `items_subtotal_satang`, `shipping_paid_satang`,
`shipping_actual_satang`, `fees_satang`, `due_total_satang`,
`legacy_profit_satang`, `list_price_total_satang`, `list_profit_satang`,
`source_sheet`, `source_row`.

`items[]`: `{id, product_id, name, sku, qty, unit_price_satang, unit_cost_satang, line_price_satang, line_cost_satang, cost_source, notes}`

`payments[]`: `{id, direction, amount_satang, method, payment_method_code, payment_method_label, paid_at, reference, note}`

## Dispositions

`GET /dispositions?type=&from=&to=&page=&limit=` → `{items, page, limit, total}`

```json
{"id": 3, "occurred_on": "2026-11-04", "period_text": null,
 "raw_chat_name": "Suwicha Sangdee (EP1)", "customer_id": 51,
 "customer_name": "Suwicha Sangdee", "chat_thread_id": 88,
 "type_code": "refund", "type_label": "คืนเงิน / ยกเลิก",
 "detail": "หูฟัง 1,400 — มัดจำแล้วขอยกเลิก โอนมัดจำคืน 11 พ.ย.",
 "amount_satang": 140000, "source_label": "แชทเข้ารหัส (E2EE)", "linked_order_id": null}
```

## Reports

All report endpoints take optional `from`/`to` (`YYYY-MM-DD`, inclusive,
Asia/Bangkok). No range means all time. Money in satang; rates in basis points.

| Endpoint | Payload |
| --- | --- |
| `GET /reports/summary` | `{orders_count, qty_total, revenue_satang, paid_satang, cost_satang, shipping_paid_satang, shipping_actual_satang, fees_satang, profit_satang, legacy_profit_satang, margin_bp, legacy_margin_bp, customers_count}` |
| `GET /reports/monthly` | `{items:[{month:"2026-02", orders_count, qty_total, revenue_satang, paid_satang, cost_satang, profit_satang, margin_bp, legacy_margin_bp}]}` |
| `GET /reports/products` | `{items:[{category, brand, orders_count, qty_total, revenue_satang, cost_satang, profit_satang, legacy_profit_satang}]}` |
| `GET /reports/channels` | `{items:[{channel_code, channel_label, orders_count, revenue_satang}]}` |
| `GET /reports/grades` | `{items:[{dimension:"price"|"urgency"|"talk", grade_code, grade_label, customers_count, revenue_satang}]}` |
| `GET /reports/top-customers` | `{items:[{id, name, orders_count, revenue_satang, price_grade_code, talk_grade_code, last_purchase_on}]}` |

## Operations

`GET /workbook/reconciliations` → latest import plus its checks

```json
{"import_id": 1, "source_name": "sales_report_fb_chats.xlsx",
 "created_at": "2026-12-10T12:00:00+07:00", "all_match": true,
 "items": [{"sheet_name":"สรุปยอดปิดการขาย","metric":"orders_count","excel_value":217,"db_value":217,"matches":true}]}
```

`GET /data-quality` → `{items:[{issue, entity_id, reference, detail}], counts:{issue: n}}`
from `v_data_quality`.

## Access

All new routes sit behind `requireAuth`. Read routes use the existing role group
`owner, admin, manager, viewer` — this includes products, payments, workbook,
data-quality และ stats สามตัวท้ายไฟล์ (`customer-mix`, `product-mix`, `payments/series`).
`PATCH /customers/{id}/traits` and `POST /customers/merge` require `owner, admin, manager`.
`staff` is intentionally outside both groups: cost and profit are visible in
these payloads.

## Products

Read routes: `owner, admin, manager, viewer`. Write routes (`POST`/`PATCH`/stock):
`owner, admin, manager`. Money in satang; `margin_bp` is integer basis points
(`CASE WHEN price_satang = 0 THEN 0 ELSE (price-cost)*10000/price END`).

`GET /products?query=&status=&category=&brand=&stock=low|out&sort=name|revenue|stock&page=1&limit=25`

`query` matches `name`, `sku`, `model` (ILIKE). `stock=low` means
`stock_qty <= low_stock_threshold`, `stock=out` means `stock_qty <= 0`.
`sort=revenue` is lifetime revenue of that product descending (default `name`).

```json
{"items":[{
  "id": 12, "slug": "atk-a9-air", "name": "ATK A9 Air", "sku": null, "brand": "ATK", "model": null,
  "category": "เมาส์", "type": "simple", "status": "archived",
  "price_satang": 229000, "cost_satang": 0, "cost_source": "unknown",
  "image_path": null, "stock_qty": 0, "stock_tracked": false,
  "low_stock_threshold": 0, "allow_oversell": false,
  "margin_bp": 10000, "units_sold": 12, "revenue_satang": 2548000,
  "last_sold_on": "2026-10-19"
}], "page":1, "limit":25, "total":187}
```

`GET /products/facets` → `{"categories":[{"value":"keyboard","count":76}],"brands":[{"value":"ATK","count":82}],"statuses":[{"value":"archived","count":136},{"value":"active","count":51}]}`
(built from the products table, not from a hardcoded list).

`GET /products/{id}`

```json
{
  "product": { ...same fields as the list item, plus "regular_price_satang", "sale_price_satang", "image_url", "source_url", "catalog_colors", "created_at", "updated_at" },
  "variants": [{"id":1,"sku":null,"attributes":{"color":"ดำ"},"price_satang":0,"cost_satang":0,"stock_qty":0}],
  "movements": [{"id":9,"type":"sale","qty_delta":-1,"stock_after":3,"reason":null,"created_at":"...","order_id":42}],
  "orders": [{"order_id":42,"order_no":"IMP-0000000187","sale_day":"2026-03-01","qty":1,"line_price_satang":90000,"line_cost_satang":70000}]
}
```
`movements` newest first, max 50. `orders` newest first, max 20.

`POST /products`

Body: `name` (required), `sku`, `brand`, `model`, `category`, `price_satang`,
`cost_satang`, `regular_price_satang`, `low_stock_threshold`, `allow_oversell`,
`status` (`active`|`archived`, default `active`). Money defaults 0. `sku` is
optional; when present it must be non-blank and unique (case-insensitive).
Returns `201 { "product": ... }`.

`PATCH /products/{id}`

Same field set, all optional. Only the keys present in the body are written.
`sku` may be set to `null` to clear it. Writes `audit_log`
(`action='product.update'`, `entity='product'`, before/after).
Returns `200 { "product": ... }`.

`POST /products/{id}/stock`

Body: `{ "qty_delta": -2, "reason": "ตัดจำหน่ายของเสีย" }`. `qty_delta` must be a
non-zero integer. Inserts `stock_movements` with `type='adjustment'` and
`created_by` = the caller, so the existing trigger updates `stock_qty` and
`stock_after`. Refuses with `409 insufficient_stock` when the adjustment would
go below zero and `products.allow_oversell` is false.
Returns `201 { "product": ..., "movement": {...} }`.

Errors: `product_not_found` 404 · `sku_taken` 409 `{fields:{"sku":"..."}}` ·
`invalid_field` 400 with `fields` map · `insufficient_stock` 409.

## Customer records and meta fields

Read routes: `owner, admin, manager, viewer`. Write routes: `owner, admin, manager`.

`customers` already stores name, phone, email, social profile, notes and flag.
Anything else the shop records per customer lives in meta fields, defined by
`customer_meta_fields` (registry) and answered in `customer_meta_values`.

`GET /customers/meta-fields`

```json
{"items":[{
  "key":"line_id","label_th":"LINE ID","data_type":"text","options":[],
  "is_required":false,"sort_rank":0,"description":"…"
}]}
```
Only active fields, ordered by `sort_rank`.

`GET /customers/{id}` gains a `meta` array, one entry per **answered** field:

```json
"meta": [{"key":"line_id","label_th":"LINE ID","data_type":"text","value":"raka.shop"}]
```
`value` is the JSON scalar (`string`, `number`, or `boolean`). Date fields carry an
ISO date string.

`POST /customers`

```json
{
  "name": "Somchai Jaidee", "phone": "0812345678", "email": "somchai@example.com",
  "social_name": "Somchai J", "social_url": "https://facebook.com/somchai",
  "sales_channel": "facebook", "notes": "คุยผ่านกลุ่มเมาส์", "flag": "",
  "meta": {"line_id": "somchai.j", "province": "นนทบุรี", "birthday": "1995-04-02"}
}
```
`name` is required (non-blank, max 200). `flag` must be one of
`''|suspicious|scammer|verified`. `email`, when present, must parse as an email
and is stored lowercase. `phone` keeps only digits, `+`, `-` and spaces.
Unknown meta key → `400 invalid_field` with `fields:{"meta.<key>":"ไม่รู้จักฟิลด์นี้"}`.
Value that does not match the field's `data_type` (or is not one of the select
options) → `400 invalid_field` with the same shape. Returns `201 {"customer": …}`
with the same payload as `GET /customers/{id}`.

`PATCH /customers/{id}`

Accepts any subset of `name`, `phone`, `email`, `social_name`, `social_url`,
`sales_channel`, `notes`, `flag`, and `meta`. `null` clears a nullable column and
clears that meta value. A `meta` key that is absent is left untouched.
Writes `audit_log` (`action='customer.update'`, `entity='customer'`, before/after).
Returns `200 {"customer": …}`.

`DELETE /customers/{id}`

Soft delete: sets `deleted_at = now()` and writes `audit_log`
(`action='customer.delete'`). Refuses with `409 customer_has_orders` when the
customer owns orders, because order history must keep its owner. Returns `204`.

Errors: `customer_not_found` 404 · `invalid_field` 400 with `fields` ·
`customer_has_orders` 409 · `meta_field_required` 400 when a required field is
missing on create.

## Payments

Read routes: `owner, admin, manager, viewer`.

`GET /payments?from=&to=&method=&direction=&page=1&limit=25`

`from`/`to` filter on `paid_at` (Bangkok day, inclusive). `method` and
`direction` (`in`|`out`) are optional codes. Newest first.

```json
{"items":[{
  "id": 41, "order_id": 18, "order_no": "IMP-0000000187",
  "customer_id": 9, "customer_name": "Anuwat JL",
  "direction": "in", "amount_satang": 90000,
  "method": "transfer", "payment_method_code": "kbank", "payment_method_label": "KBank",
  "paid_at": "2026-02-10T00:00:00+07:00",
  "reference": "workbook:18", "note": null
}], "page":1, "limit":25, "total":217}
```

`GET /payments/summary?from=&to=` →

```json
{"in_satang":35881299,"out_satang":0,"net_satang":35881299,
 "by_method":[{"code":"scb","label":"SCB","count":57,"amount_satang":9831900}]}
```

## Create an order (POS)

`POST /orders` — write group (`owner, admin, manager`).

The server owns every number: it reads product price and cost from the catalog,
computes line totals, subtotal, bargained total, cost total and the order number.
A client may only supply quantities, an optional price override, shipping, fees
and one payment.

```json
{
  "customer_id": 18,
  "sale_date": "2026-12-10",
  "items": [{"product_id": 52, "qty": 1, "unit_price_satang": 190000, "notes": null}],
  "discount_satang": 0,
  "shipping_paid_satang": 0,
  "shipping_actual_satang": 0,
  "fees_satang": 0,
  "notes": null,
  "chat_thread_id": null,
  "delivery_channel_code": "parcel",
  "payment_method_code": "kbank",
  "payment": {"amount_satang": 190000, "reference": null}
}
```

Rules:
- `items` must have at least one line; `qty >= 1`; `unit_price_satang` is optional
  and defaults to `products.price_satang`. A price below `products.cost_satang`
  is accepted but flagged in the response summary as `below_cost: true`.
- `bargained_total_satang = items_subtotal_satang - discount_satang`.
- Cost per line comes from `products.cost_satang` at that moment and is frozen
  into `order_items.unit_cost_satang`.
- `order_no` comes from `next_order_no(bangkok_day)`.
- `status` is `paid` when a payment covers the total, otherwise `pending`.
- **Stock is not deducted in this round.** The order is written with
  `stock_movements` untouched; the response carries
  `"stock_deducted": false` so the screen can say so plainly.
- Returns `201 {"order": {...same shape as GET /orders/{id}...}, "summary": {"below_cost": false}, "stock_deducted": false}`.

Errors: `customer_not_found` 404 · `product_not_found` 404 (message names the
offending id) · `invalid_field` 400 with `fields` (`items.0.qty`, ...).

## Customer sales channel

`GET /customers/{id}`, `POST /customers` and `PATCH /customers/{id}` must return
`sales_channel` in the `customer` object. It is already a column and already
accepted on write; it was simply missing from the read payload.

## Stats for each system

Three read-only aggregates that let every screen show its own statistics from
one call instead of stitching several list filters together. All take the same
`from`/`to` window and the same closed-order rule as the other reports.

`GET /reports/customer-mix?from=&to=`

```json
{
  "total_customers": 177,
  "with_orders": 156,
  "by_gender": [{"code":"M","label":"ชาย","customers":118,"revenue_satang":0}],
  "by_type": [{"code":"casual","label":"ขาจร (ซื้อครั้งเดียว)","customers":126,"revenue_satang":0}],
  "by_relationship": [{"code":"new","label":"ลูกค้าใหม่","customers":130,"revenue_satang":0}],
  "by_channel": [{"code":"parcel","label":"พัสดุ (EMS/Flash/SPX)","customers":91,"revenue_satang":0}],
  "by_price_grade": [{"code":"E","label":"ต่อหนักมาก (5+ รอบ/ขอราคาทุน)","customers":21,"revenue_satang":0}]
}
```
Counts are customers, `revenue_satang` is that group's lifetime revenue inside
the window. A customer with no grade lands in `code: "unknown"`.

`GET /reports/product-mix`

```json
{
  "total_products": 187,
  "active": 51,
  "archived": 136,
  "with_image": 53,
  "with_spec": 53,
  "cost_unknown": 65,
  "stock_untracked": 134,
  "by_category": [{"value":"keyboard","count":76}],
  "price_buckets": [{"label":"0–500","count":14}]
}
```
`price_buckets` uses fixed 500 บาท steps up to 5,000 then `5,000+`, so the
buckets are comparable between runs.

`GET /payments/series?from=&to=`

```json
{"items":[{"month":"2026-02","in_satang":572800,"out_satang":0,"count":5}]}
```
One row per month that has a payment, ascending.

## Taking payment at the POS

`GET /settings/payment` (read group) — shop payment details, from the `settings`
row `payment.promptpay`, falling back to `PROMPTPAY_ID`, `PROMPTPAY_NAME`,
`BANK_NAME`, `BANK_ACCOUNT`, `BANK_OWNER` when the row is absent. An unset field
is `""`, and the client hides that block rather than showing a blank label.

```json
{"promptpay_id":"0812345678","promptpay_name":"RAKA GADGET",
 "bank_name":"KBank","bank_account":"xxx-x-x1234-5","bank_owner":"RAKA GADGET",
 "note":"โอนแล้วส่งสลิปในแชท"}
```

`GET /payments/promptpay?amount_satang=120000` (read group) — an EMVCo
PromptPay payload for that amount:

```json
{"payload":"00020101021229370016A00000067701011101130066812345678530376454071200.005802TH6304XXXX","amount_satang":120000}
```

Tags are emitted in spec order `00, 01, 29, 53, 54, 58, 63`; the amount is
`amount_satang / 100` with two decimals; `63` carries CRC-16/CCITT-FALSE over
everything before it. `amount_satang` 1..100000000, else `400 invalid_field`;
no configured PromptPay id → `400 invalid_code`.

`POST /orders` gains an optional per-line `unit_cost_satang` (>= 0). When it is
present the line is written with that cost and `cost_source = 'manual'`; when it
is absent the catalog cost is frozen as before (`cost_source = 'snapshot'`).
A negative value, a non-integer, or an explicit `null` is `400 invalid_field`
with `items.<n>.unit_cost_satang`. The order's `cost_total_satang` and
`profit_satang` follow from the lines; the client never sends a total.

## Telegram bot for orders

The bot is optional and configured by environment only, so a token never lives in
the database or the repo: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`. Both must be
set for anything to happen; when they are missing every route below answers
`configured: false` and nothing is sent.

`GET /notifications/telegram` (read group) — status only, never the token:

```json
{"configured":true,"chat_id_set":true,"commands":["/today","/order <order_no>","/help"]}
```

`POST /notifications/telegram/test` (owner, admin) — sends `ทดสอบการเชื่อมต่อ RAKA`
to the configured chat. Returns `{"sent":true}` or `502 telegram_error` with the
Bot API reason.

**Outbound.** A new order sends one message after the transaction commits:

```
🛒 ออเดอร์ใหม่ ORD-20261210-0001
ลูกค้า: Anuwat JL · 0812345678
ยอด: ฿1,900 · ชำระ: KBank ฿1,900
ส่ง: พัสดุ (EMS/Flash/SPX) · 1 ชิ้น
เปิด: /orders/221
```
Failure to send never fails the order; it is logged as `audit_log`
`notification.telegram_failed` and the response still returns 201.

**Inbound.** `POST /telegram/webhook` (no session; authenticated by the
`X-Telegram-Bot-Api-Secret-Token` header matching `TELEGRAM_WEBHOOK_SECRET`, and
by the message's chat id matching `TELEGRAM_CHAT_ID`). Handles:
- `/today` → orders and revenue for today (Bangkok)
- `/order <order_no>` → status, customer, total, paid, tracking
- `/help` → the command list
Anything else is ignored with `200 {"ok":true}` so Telegram does not retry.

`POST /telegram/webhook` returns `401 telegram_unauthorized` on a bad secret or a
foreign chat id.
