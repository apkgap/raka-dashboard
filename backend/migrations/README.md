# Database Migrations

ใช้ `goose` สำหรับ migration และ PostgreSQL 16+

## ไฟล์

- `001_init.sql` — Phase 0-1 schema (users, sessions, customers, products, orders, payments, stock, reports, audit)
- `002_purchase_receipts.sql` — ใบรับซื้อจากผู้ขาย (header + lines), จำนวน/ต้นทุนเป็น satang, FK และ idempotency
- `003_product_provenance.sql` — URL แหล่งข้อมูลสินค้า/รูปอ้างอิง และวันที่ตรวจสอบ สำหรับ manifest สินค้า
- `004_catalog_colors.sql` — สีที่ผู้ผลิตประกาศสำหรับรุ่น (`products.catalog_colors`) ไม่ผูกกับสีของชิ้นที่ขาย
- `005_workbook_import.sql` — archive ของ workbook (append-only) + ตาราง mapping คีย์ลูกค้า/สินค้าของ importer
- `006_customer_traits.sql` — ตารางเงื่อนไขลูกค้า 10 ตาราง (เพศ, เกรดต่อราคา, เกรดใจร้อน, เกรดคุยง่าย, ประเภทลูกค้า, ความสัมพันธ์, ช่องทางส่ง, วิธีจ่าย, แหล่งที่มา, เหตุผลที่ไม่ปิดการขาย), `chat_threads` (ชื่อแชท ↔ ลูกค้า), `order_dispositions`, `workbook_reconciliations`, และคอลัมน์ snapshot เงื่อนไขบน `orders`
- `007_seed_dimensions.sql` — seed ค่าจริงจากไฟล์ Excel (label ตรงกับข้อความในชีต)
- `008_report_views.sql` — view แทนชีตสรุปทุกชีต (`v_customer_360`, `v_order_360`, `v_monthly_summary`, `v_product_summary`, `v_channel_summary`, `v_grade_summary`, `v_top_customers`, `v_dashboard_totals`, `v_data_quality`)

> `002`, `003` และ `004` ถูกเตรียมไว้แต่ยังไม่ถูก apply ในงานนี้

## คำสั่ง

```bash
go install github.com/pressly/goose/v3/cmd/goose@latest

export DATABASE_URL="postgres://postgres:test@localhost:5432/raka?sslmode=disable"

cd backend
goose -dir migrations postgres "$DATABASE_URL" up
goose -dir migrations postgres "$DATABASE_URL" down
goose -dir migrations postgres "$DATABASE_URL" status
```

## ทดสอบ schema ด้วย Docker

```bash
docker run --rm -d --name raka-pg \
  -e POSTGRES_PASSWORD=test \
  -e POSTGRES_DB=raka \
  -p 5432:5432 \
  postgres:16-alpine

cd backend
goose -dir migrations postgres "$DATABASE_URL" up
```

## Invariants ที่ schema บังคับ

- **Stock**: insert `stock_movements` แล้ว trigger จะอัปเดต `products.stock_qty` หรือ `product_variants.stock_qty`
  - สต็อกติดลบจะ raise `insufficient_stock` เว้นแต่สินค้านั้นตั้ง `allow_oversell = true`
  - `stock_after` ถูกคำนวณโดย trigger
- **Payments**: insert/update/delete `payments` แล้ว trigger จะคำนวณ `orders.paid_total_satang` และ `payment_status`
- **Profit**: `orders.profit_satang` เป็น generated column จากสูตร canonical
- **Due**: `orders.due_total_satang` เป็น generated column; เป็น 0 เมื่อ refunded/cancelled หรือ payment_status=refunded
- **Sales daily**: `sales_daily` ถูก refresh จาก trigger เมื่อ orders/order_items เปลี่ยน
- **Order number**: `SELECT next_order_no('2026-10-12');` → `ORD-20261012-0001`
- **Audit**: ตาราง `audit_log` เป็น append-only โดยโครงสร้าง (ไม่มี trigger ลบ)
- **Purchase receipts**: `002` ไม่แตะสต็อกเลย; `purchase_receipt_lines.stock_movement_id`
  เก็บไว้ให้ขั้นรับเข้าจริงเชื่อม `stock_movements` ภายหลัง
  - `subtotal_satang` ต้องเท่ากับผลรวม `line_cost_satang` เมื่อ commit (deferred constraint trigger)
  - `total_satang = subtotal_satang - discount_satang + shipping_satang`
  - `(vendor_name, vendor_document_no)` และ `(source, source_ref)` เป็น unique แบบ partial
  - `(variant_id, product_id)` ต้องอ้าง variant ของ product เดียวกัน
- **Customer conditions**: `orders.*_id` คือค่าที่บันทึก ณ วันขาย (snapshot), `customers.*_id` คือค่าปัจจุบัน
  - trigger `derive_customer_traits()` คัดลอกเงื่อนไขจากออเดอร์ไปที่ลูกค้า **เฉพาะ**เมื่อ `customers.traits_source` เป็น `NULL` หรือ `derived`
  - ค่าที่มาจากชีต CRM (`workbook`) หรือแก้ด้วยมือ (`manual`) จะไม่ถูก trigger ทับ
  - `traits_sale_date` กันไม่ให้ import ย้อนหลังไปลดค่าเงื่อนไขที่ใหม่กว่า
- **Chat threads**: `(platform, display_name)` เป็น unique; `display_name` เก็บชื่อแชทดิบพร้อม suffix ห้ามเขียนทับ
- **Dispositions**: ต้องมี `occurred_on` หรือ `period_text` อย่างใดอย่างหนึ่ง (แถวอย่าง `2026-01..12`)
- **Reconciliation**: `workbook_reconciliations.matches` เป็น generated column; importer ต้อง abort ถ้ามีแถวที่ยอดไม่ตรง เว้นแต่สั่ง `--allow-drift`
- **Summaries**: ชีต `Dashboard`, `สรุปตามสินค้า`, `สรุปรายเดือน` **ไม่ใช่ตาราง** แต่เป็น view ใน `008` เพื่อไม่ให้ยอดสรุปขัดกับออเดอร์

## หมายเหตุ

- Schema นี้ไม่มีการอ้างอิง WooCommerce หรือ WordPress
- `legacy_id` และ `legacy_meta` ใช้สำหรับ one-shot migration เท่านั้น
- เงินทุกคอลัมน์เป็น `BIGINT` หน่วยสตางค์
- เวลาทั้งหมดเป็น `TIMESTAMPTZ`; report ใช้ `Asia/Bangkok`