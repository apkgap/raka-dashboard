# แผนพอร์ต `sales_report_fb_chats.xlsx` ลงฐานข้อมูล RAKA (Odoo-style)

> ที่มา: `sales_report_fb_chats.xlsx` (6 ชีต) + schema ปัจจุบัน `backend/migrations/001`–`013`
> สถานะ: 006–013 ถูกเพิ่มและใช้งานแล้ว; เอกสารนี้เก็บไว้เป็นบันทึกการออกแบบ

---

## 1. สรุปสิ่งที่มีอยู่แล้ว vs สิ่งที่ต้องเพิ่ม

ตัว import เดิม (`backend/imports/prepare_sales_workbook.py` + `sales_workbook.sql`) ทำได้แล้ว:

| ทำแล้ว | รายละเอียด |
| --- | --- |
| Archive ทุกชีต | `workbook_imports` (SHA-256 ของไฟล์) + `workbook_import_rows` (payload jsonb, append-only) |
| ลูกค้า | `customers` + `workbook_customer_keys` (key = `crm:<A>` หรือ `sales:<sha>`), ตัด suffix `(Order N)` / `(EP n)` ด้วย regex `EPISODE` |
| สินค้า | `products` (status `archived`) + `workbook_product_keys` (`linked` / `created` / `snapshot`) |
| ออเดอร์ | `orders` (`idempotency_key = workbook:sales:<A>`), `order_items`, `payments`, `audit_log` |
| ยอดเงิน | satang BIGINT, `Decimal * 100` + `ROUND_HALF_UP` |

ยังขาด (คือหัวใจของงานนี้):

1. **ไม่มี lookup/condition table เลย** สีผิว เพศ เกรด ต่อรอง ความใจร้อน ความคุยง่าย ช่องทาง ความสัมพันธ์ เก็บเป็น text กระจัดกระจายหรือไม่เก็บเลย
2. **ไม่มี "ชื่อแชท"** — `customers.name` ถูก normalize จนทิ้งชื่อแชทจริงไป 63 จาก 202 ชื่อมี suffix `(Order N)` ซึ่งปัจจุบันกลายเป็นคีย์ลับ
3. **`ช่องทางชำระ / จัดส่ง` ถูกทิ้ง** (76 ค่า ไม่ถูก import) และ `ช่องทางที่ชอบ` ไม่อยู่ใน DB
4. **ชีต "แชทที่ยกเลิกหรือสอบถาม" (15 แถว) ไม่ถูก import เลย**
5. **CV/สภาพลูกค้า (4 เกรด A–F) ไม่ถูก import** ทั้งรายออเดอร์และรายลูกค้า
6. **API อ่าน/เขียนมีแค่ auth + overview + ดู workbook ดิบ** → กดไปหากันไม่ได้
7. **สรุปตามสินค้า / สรุปรายเดือน / Dashboard** ยังไม่เป็น view ใน DB (ไปอ่าน Excel)

---

## 2. ข้อเท็จจริงจากไฟล์ (ตัวเลขที่ต้องกระทบยอดให้ตรง 100%)

| ชีต | แถวข้อมูล | ปลายทางที่แนะนำ |
| --- | --- | --- |
| `Dashboard` | 35 (6 บล็อก) | **ไม่เก็บ** — คำนวณจาก view |
| `สรุปยอดปิดการขาย` | 217 ออเดอร์ / 230 ชิ้น / 352,250.99 / 358,812.99 / 274,677.38 / กำไร 76,090.62 (มีแถว `รวมทั้งหมด` ต้องข้าม) | `orders` + `order_items` + `payments` |
| `สรุปตามสินค้า` | 17 หมวด + แถวรวม | view (จาก `products.category` + `products.brand`) |
| `สรุปรายเดือน` | 12 เดือน | view (จาก `orders.sale_date`) |
| `โปรไฟล์ลูกค้า (CRM)` | 163 CRM rows → 180 customers (มีแถว `163 ราย` ต้องข้าม) | `customers` + trait FK + rollup view |
| `แชทที่ยกเลิกหรือสอบถาม` | 15 แถว | `order_dispositions` |

**ปัญหา data quality ที่เจอจริง (ต้องแก้ในขั้น import, ไม่ใช่แก้มือ)**

| # | ปัญหา | จำนวน | ทางแก้ |
| --- | --- | --- | --- |
| 1 | ชื่อแชทมี suffix `(Order N)` / `(EP1)` / `(E2EE Order 1)` ไม่ตรงกับ CRM | 63/202 | `chat_threads` แยก "ชื่อแชท" ออกจาก "ชื่อลูกค้า" |
| 2 | CRM มีลูกค้าที่ไม่มีออเดอร์เลย (มาจากชีตยกเลิก) | 5 | สร้าง customer ได้โดยไม่ต้องมี order |
| 3 | CRM ชื่อ `Comp Bot` แต่ในออเดอร์คือ `Comp Bot (เกรซ)` | 1 | alias ที่ `chat_threads.customer_id` |
| 4 | rollup ใน CRM ไม่ตรงกับยอดรวมออเดอร์ (`Nattawut Siri` 5,190 vs 3,380 · `B Nut Mayaem` 2,300 vs 1,940) | 2 | ใช้ `orders` เป็น source of truth + รายงานส่วนต่าง |
| 5 | `ช่องทางชำระ / จัดส่ง` เป็น string ผสม 76 แบบ + เลขพัสดุ | 76 | แยกเป็น `payment_method_id` + `delivery_channel_id` + `tracking_no` |
| 6 | ชื่อสินค้าดิบ 155 แบบ, ตั้งราคาขายตามไฟล์มีแค่ 13 แถว | 155 | ใช้ `workbook_product_keys` เดิม (`snapshot` สำหรับชุด/combo) |
| 7 | กำไรติดลบ 4 รายการ (−35, −400, −450, −1,856) | 4 | CHECK/alert ที่ POS ไม่ให้ขายต่ำกว่าทุน |
| 7b | คอลัมน์กำไรกรอกมือ 12 แถวไม่ตรงกับ `ยอดสินค้าสุทธิ − ต้นทุน` (อีก 3 แถวไม่มีทั้งต้นทุนและกำไร) | 12 | เก็บค่าตามไฟล์ใน `orders.legacy_profit_satang` และกระทบยอดกับคอลัมน์นั้น |
| 8 | แถวเดียวในชีตยกเลิกแทน 9 คน (`Fonfon Kiki / Dump Annop / …`) | 1 | importer แตกเป็น 1 disposition ต่อคน |
| 9 | วันที่ `2026-01..12` ไม่ใช่วันที่จริง | 1 | `occurred_on` NULL + `period_text` |

---

## 3. แบบจำลองข้อมูลที่เสนอ

หลักการ 3 ข้อ:
- **Dimension แยกตาราง** ตามที่ขอ (grade/เพศ/ช่องทาง/ประเภท/ความสัมพันธ์/แหล่งที่มา/เหตุผลยกเลิก)
- **Snapshot ตามเวลาขาย**: `orders.*_id` = ค่าที่บันทึกตอนขาย, `customers.*_id` = ค่าปัจจุบัน (ทับด้วยค่าล่าสุด) — ตามหลัก snapshot-at-sale-time ของ README
- **ใส่ business rule ลงใน dimension** เพื่อให้ "condition ระหว่างการซื้อขาย" ใช้งานได้จริง ไม่ใช่แค่ label

### 3.1 ตาราง dimension 10 ตัว (`006_customer_traits.sql` — รวมตาราง support ทั้งหมด 13)

```sql
CREATE TABLE genders (
    id smallserial PRIMARY KEY,
    code text NOT NULL UNIQUE CHECK (code IN ('M','F','U')),
    label_th text NOT NULL,
    sort_rank smallint NOT NULL DEFAULT 0
);

CREATE TABLE price_grades (          -- เกรดต่อราคา A-F
    id smallserial PRIMARY KEY,
    code char(1) NOT NULL UNIQUE CHECK (code IN ('A','B','C','D','E','F')),
    label_th text NOT NULL,          -- 'ต่อนิดเดียว (ขอถ้วน/20-50)'
    rounds_min smallint, rounds_max smallint,
    typical_discount_satang bigint CHECK (typical_discount_satang >= 0),
    severity smallint NOT NULL,      -- 0 = ไม่ต่อ, 5 = ต่อหนักสุด  (ใช้เรียง/ให้ส่วนลดอัตโนมัติ)
    min_margin_pct numeric(5,2)      -- เพดานส่วนลดที่ยอมให้: ห้ามขายต่ำกว่าเพดานนี้
);

CREATE TABLE urgency_grades (        -- เกรดความใจร้อน A-F
    id smallserial PRIMARY KEY,
    code char(1) NOT NULL UNIQUE CHECK (code IN ('A','B','C','D','E','F')),
    label_th text NOT NULL,
    sla_hours smallint,              -- A=168, B=72, C=48, D=24, E=12, F=4
    severity smallint NOT NULL
);

CREATE TABLE talk_grades (           -- เกรดคุยง่าย A-F
    id smallserial PRIMARY KEY,
    code char(1) NOT NULL UNIQUE CHECK (code IN ('A','B','C','D','E','F')),
    label_th text NOT NULL,
    risk_level text NOT NULL DEFAULT 'none'
        CHECK (risk_level IN ('none','watch','block')),
    requires_prepayment boolean NOT NULL DEFAULT false   -- E/F = ต้องมัดจำก่อนสั่ง
);

CREATE TABLE customer_types (        -- ขาจร / ขาประจำ / พ่อค้ารีเซล / สอบถามยังไม่ปิด
    id smallserial PRIMARY KEY,
    code text NOT NULL UNIQUE,
    label_th text NOT NULL,
    is_reseller boolean NOT NULL DEFAULT false,
    is_repeat boolean NOT NULL DEFAULT false
);

CREATE TABLE relationship_types (    -- ความสัมพันธ์ (ไม่มีใน Excel: seed จากประเภทลูกค้า + เหตุการณ์)
    id smallserial PRIMARY KEY,
    code text NOT NULL UNIQUE,       -- new, repeat, friend, acquaintance, reseller, middle-admin, family
    label_th text NOT NULL,
    sort_rank smallint NOT NULL DEFAULT 0
);

CREATE TABLE delivery_channels (     -- ช่องทางที่ชอบ / วิธีส่ง
    id smallserial PRIMARY KEY,
    code text NOT NULL UNIQUE,       -- parcel, mess, pickup, admin_group, own_delivery, raka
    label_th text NOT NULL,          -- 'พัสดุ (EMS/Flash/SPX)'
    needs_tracking boolean NOT NULL DEFAULT false
);

CREATE TABLE payment_methods (       -- ช่องทางที่ชอบใช้จ่าย / วิธีจ่าย
    id smallserial PRIMARY KEY,
    code text NOT NULL UNIQUE,       -- scb, kbank, krungsri, transfer, cash, deposit, admin_group
    label_th text NOT NULL,
    kind text NOT NULL DEFAULT 'bank'
        CHECK (kind IN ('bank','cash','wallet','deposit','admin'))
);

CREATE TABLE sales_sources (         -- แหล่งข้อมูล
    id smallserial PRIMARY KEY,
    code text NOT NULL UNIQUE,       -- e2ee, raka_sales_record, raka_preorder, fb_chat, fb_group, user_reported
    label_th text NOT NULL
);

CREATE TABLE disposition_types (     -- ประเภทในชีต "แชทที่ยกเลิกหรือสอบถาม"
    id smallserial PRIMARY KEY,
    code text NOT NULL UNIQUE,       -- refund, partial_cancel, deposit_unclear, forward, seller_bought,
    label_th text NOT NULL,          -- sold_used, out_of_stock, unpaid, bargain_failed, admin_chat, blocked, personal_chat
    is_negative boolean NOT NULL DEFAULT true
);
```

> เลือก "ตารางต่อมิติ" (ไม่ใช่ attribute/value ยืดหยุ่น) เพราะ 7 มิติถูกกำหนดตายตัวจาก Excel, query ตรงไปตรงมา, FK บังคับความถูกต้องได้ และหน้าจออ่านง่าย ถ้าวันหลังมีมิติใหม่ (เช่น ระดับรายได้) ค่อยเพิ่มตาราง + FK เพิ่ม

### 3.2 `chat_threads` — ตัวเชื่อม "ชื่อแชท ↔ ลูกค้า" (หัวใจของการกดไปหากัน)

```sql
CREATE TABLE chat_threads (
    id bigserial PRIMARY KEY,
    platform text NOT NULL DEFAULT 'facebook',
    display_name text NOT NULL,                 -- ชื่อแชทดิบ: 'Anuwat JL (Order 2)'
    customer_id bigint REFERENCES customers(id) ON DELETE RESTRICT,
    source_id smallint NOT NULL REFERENCES sales_sources(id),
    external_ref text,                          -- 'Raka SR#1878' ที่อยู่ในหมายเหตุ
    first_seen_on date,
    last_seen_on date,
    is_primary boolean NOT NULL DEFAULT false,
    notes text,
    import_id bigint REFERENCES workbook_imports(id) ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chat_threads_unique UNIQUE (platform, display_name)
);
CREATE INDEX idx_chat_threads_customer ON chat_threads (customer_id);
```

- ลูกค้า 1 คนมีได้หลาย thread (`Anuwat JL`, `Anuwat JL (Order 1)` …) — ไม่ต้องแก้ชื่อให้เสียของ
- `customers.name` = ชื่อบุคคลจริง (จาก CRM), `chat_threads.display_name` = ชื่อแชท (จากออเดอร์/ชีตยกเลิก)

### 3.3 เติมคอลัมน์ให้ของเดิม (`006` ต่อ)

```sql
-- customers: trait ปัจจุบัน (nullable; ไม่บังคับเพื่อไม่พังข้อมูลเดิม)
ALTER TABLE customers
    ADD COLUMN gender_id smallint REFERENCES genders(id),
    ADD COLUMN price_grade_id smallint REFERENCES price_grades(id),
    ADD COLUMN urgency_grade_id smallint REFERENCES urgency_grades(id),
    ADD COLUMN talk_grade_id smallint REFERENCES talk_grades(id),
    ADD COLUMN customer_type_id smallint REFERENCES customer_types(id),
    ADD COLUMN relationship_id smallint REFERENCES relationship_types(id),
    ADD COLUMN preferred_channel_id smallint REFERENCES delivery_channels(id),
    ADD COLUMN preferred_payment_method_id smallint REFERENCES payment_methods(id),
    ADD COLUMN traits_source text CHECK (traits_source IN ('workbook','manual','derived')),
    ADD COLUMN traits_updated_at timestamptz;

-- orders: snapshot ณ วันขาย + ชื่อแชท + แหล่งที่มา + ของส่ง
ALTER TABLE orders
    ADD COLUMN chat_thread_id bigint REFERENCES chat_threads(id) ON DELETE RESTRICT,
    ADD COLUMN chat_name text,                  -- snapshot ชื่อแชท ณ วันขาย
    ADD COLUMN source_id smallint REFERENCES sales_sources(id),
    ADD COLUMN gender_id smallint REFERENCES genders(id),
    ADD COLUMN price_grade_id smallint REFERENCES price_grades(id),
    ADD COLUMN urgency_grade_id smallint REFERENCES urgency_grades(id),
    ADD COLUMN talk_grade_id smallint REFERENCES talk_grades(id),
    ADD COLUMN customer_type_id smallint REFERENCES customer_types(id),
    ADD COLUMN delivery_channel_id smallint REFERENCES delivery_channels(id),
    ADD COLUMN payment_method_id smallint REFERENCES payment_methods(id),
    ADD COLUMN tracking_no text,
    ADD COLUMN settlement_note text,             -- 'รับครบแล้ว' / 'รับรวม / รอแยกยอด' / 'มีสลิปโอน'
    ADD COLUMN list_price_total_satang bigint,   -- 'ราคาตั้งขายตามไฟล์' (มีแค่ 13 แถว)
    ADD COLUMN source_sheet text,
    ADD COLUMN source_row integer;

-- payments: เก็บธนาคาร/วอลเล็ตจริง โดยไม่แตะ CHECK ของ method
ALTER TABLE payments ADD COLUMN payment_method_id smallint REFERENCES payment_methods(id);
```

> `payments.method` คงค่าเดิม (`cash/transfer/deposit/...` = กลไกการจ่าย) ส่วน `payment_method_id` = ช่องทาง (SCB/KBank/Krungsri/…) — ไม่ต้องแก้ CHECK เดิม ไม่กระทบโค้ดที่ query อยู่

### 3.4 `order_dispositions` — ชีต "แชทที่ยกเลิกหรือสอบถาม"

```sql
CREATE TABLE order_dispositions (
    id bigserial PRIMARY KEY,
    occurred_on date,
    period_text text,                                  -- '2026-01..12' สำหรับแถวที่ไม่ใช่วันจริง
    chat_thread_id bigint REFERENCES chat_threads(id),
    raw_chat_name text NOT NULL,
    source_id smallint NOT NULL REFERENCES sales_sources(id),
    disposition_type_id smallint NOT NULL REFERENCES disposition_types(id),
    detail text NOT NULL,
    amount_satang bigint CHECK (amount_satang >= 0),
    linked_order_id bigint REFERENCES orders(id) ON DELETE SET NULL,  -- ถ้าภายหลังปิดการขายได้
    import_id bigint REFERENCES workbook_imports(id) ON DELETE RESTRICT,
    source_row integer,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT order_dispositions_when CHECK (occurred_on IS NOT NULL OR period_text IS NOT NULL)
);
```

### 3.5 `workbook_reconciliations` — ประตูกันข้อมูลเพี้ยน

```sql
CREATE TABLE workbook_reconciliations (
    id bigserial PRIMARY KEY,
    import_id bigint NOT NULL REFERENCES workbook_imports(id) ON DELETE RESTRICT,
    sheet_name text NOT NULL,
    metric text NOT NULL,             -- orders_count, qty, net_satang, paid_satang, cost_satang, profit_satang, customers
    excel_value bigint NOT NULL,
    db_value bigint NOT NULL,
    matches boolean NOT NULL GENERATED ALWAYS AS (excel_value = db_value) STORED,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (import_id, sheet_name, metric)
);
```

Import ต้อง **abort** ถ้ามีแถว `matches = false` (ยกเว้นสั่ง `--allow-drift` แล้วเขียน `audit_log`)

### 3.6 View ที่ทำให้ Excel ทุกชีต "เกิดขึ้นใหม่ได้จาก DB"

| View | แทนชีต |
| --- | --- |
| `v_customer_360` | CRM: trait + จำนวนครั้ง/ชิ้น/ยอดสะสม/ยอดเฉลี่ย/ซื้อล่าสุด/รายการซื้อทุกครั้ง (แทน text blob `รายละเอียดการซื้อแต่ละครั้ง` ซึ่งเป็นข้อมูลซ้ำ) |
| `v_order_360` | ออเดอร์ + ชื่อแชท + ชื่อลูกค้า + trait snapshot + ป้ายชื่อช่องทาง + หมวด/แบรนด์ |
| `v_monthly_summary` | สรุปรายเดือน (+ `%Margin`) |
| `v_product_summary` | สรุปตามสินค้า (category/brand) |
| `v_channel_summary` | Dashboard บล็อก 1 |
| `v_grade_summary` | Dashboard บล็อก 2–4 (ต่อราคา/คุยง่าย/ใจร้อน) |
| `v_top_customers` | Dashboard บล็อก 5 |
| `v_dashboard_totals` | Dashboard แถวสรุป |

> Dashboard และ 2 ชีตสรุป **ไม่ควรเป็นตาราง** (จะ drift จากออเดอร์ทันทีที่มีการแก้) — เก็บเป็น view, ถ้าโตค่อยเปลี่ยนเป็น materialized view + refresh รายคืน

---

## 4. Mapping ทีละคอลัมน์ (ชีตออเดอร์ → DB)

| คอลัมน์ Excel | ปลายทาง |
| --- | --- |
| A ลำดับ | `orders.legacy_id`, `orders.source_row` |
| B วันที่ | `orders.sale_date` (Asia/Bangkok) |
| C แหล่งข้อมูล | `orders.source_id` → `sales_sources` |
| D ชื่อแชท / ลูกค้า | `orders.chat_name` + `chat_threads.display_name` → `chat_threads.customer_id` → `orders.customer_id` |
| E เพศ | `orders.gender_id` / `customers.gender_id` |
| F เกรดต่อราคา | `orders.price_grade_id` (parse `code` จาก `B:` / `C:`) |
| G เกรดความใจร้อน | `orders.urgency_grade_id` |
| H เกรดคุยง่าย | `orders.talk_grade_id` |
| I ช่องทางที่ชอบ | `orders.delivery_channel_id` / `customers.preferred_channel_id` |
| J ประเภทลูกค้า | `orders.customer_type_id` / `customers.customer_type_id` |
| K หมวดหมู่สินค้า | `products.category` + `products.brand` (แยก `เมาส์ (ATK)` → `เมาส์` / `ATK`) |
| L สินค้า / รุ่น | `order_items.name_snapshot` + `workbook_product_keys` |
| M จำนวน | `order_items.qty` |
| N ยอดสินค้าสุทธิ | `orders.bargained_total_satang` + `orders.items_subtotal_satang` |
| O ยอดโอนรวม | `payments.amount_satang` (1 แถว) → trigger สรุปเป็น `paid_total_satang` |
| P ต้นทุนจริง | `orders.cost_total_satang` (`cost_source='legacy_total'`) |
| Q กำไร | generated column `orders.profit_satang` (ตรวจว่าตรงกับ Excel) |
| R ช่องทางชำระ / จัดส่ง | แยกเป็น `payment_method_id` + `delivery_channel_id` + `tracking_no` (จับ `TH…`, `JM…`, `SR#…`) |
| S สถานะรับเงิน | `payment_status` + `settlement_note` |
| T หมายเหตุ | `orders.notes` (+ ดึง `[Raka SR#nnnn]` → `chat_threads.external_ref`) |
| U ค่าส่ง/แมส/กลาง | `orders.fees_satang` |
| V–W ราคาตั้ง/กำไรตามตั้ง | `orders.list_price_total_satang` (13 แถว) |

**กติกาสำคัญ**: `bargained_total_satang` (ราคาที่ตกลง) ต้องเป็น `items_subtotal_satang − ส่วนลด` ไม่ใช่ `= items_subtotal` เหมือนเดิม — ตอนนี้ importer ตั้งสองคอลัมน์เท่ากัน ทำให้ "ส่วนลดจากการต่อรอง" หายไปทั้งหมด

---

## 5. ระบบรองรับที่แนะนำเพิ่ม (เรียงตามความคุ้ม)

| # | ระบบ | ทำไม |
| --- | --- | --- |
| 1 | **Identity & merge console** — ถือ suffix regex, แนะนำจุดเชื่อมด้วย `pg_trgm` (เปิดอยู่แล้ว), ตาราง `customer_merge_log` (append-only) | 63 ชื่อแชท + `Comp Bot (เกรซ)` พิสูจน์แล้วว่าชื่อซ้ำ/ชื่อแฝงคือปัญหาอันดับ 1 และจะโตขึ้นเรื่อย ๆ |
| 2 | **Data-quality console** — รายการ: ชื่อแชทไม่ผูก, สินค้า snapshot, trait ว่าง, กำไรติดลบ, CRM ≠ orders | ทำให้พอร์ตจบได้จริง และเห็นปัญหาก่อนลูกค้าเห็น |
| 3 | **Grade-driven pricing / guardrail** — `price_grades.min_margin_pct` + `talk_grades.requires_prepayment` บังคับที่ POS | ตอบโจทย์ "condition ระหว่างการซื้อขาย" และกันขาดทุน 4 รายการที่เจอ |
| 4 | **SLA / ETA ตาม `urgency_grades.sla_hours`** | เปลี่ยนเกรดใจร้อนจาก label เป็นสัญญาเวลาส่ง + ค่าเสื่อม reputational |
| 5 | **Customer 360 + facet search** (`/customers/{id}`, กรองตามเกรด × ช่องทาง × ประเภท) | คือ "กดไปหากันได้หมด" ในระดับ UI |
| 6 | **Reports จาก DB แทน Excel** (ตัด workbook เหลือ archive/audit) | ตอนนี้ `/reports/overview` อ่านตารางจริง แต่ 3 ชีตสรุปยังไม่ผูกกับ DB → ตัวเลข 2 ชุด |
| 7 | **Chat ingest pipeline** (export E2EE → staging table → ผูก thread) | ชีตนี้เป็น snapshot มือ; ทำ pipeline แล้ว Excel กลายเป็น fallback |
| 8 | **RBAC on cost/profit** — `staff` เห็นยอดขายแต่ไม่เห็นทุน/กำไร (`viewer` ปัจจุบันเห็นได้) | ต้นทุนคือข้อมูลอ่อนไหวที่สุดในระบบนี้ |
| 9 | **Audit + append-only traits** — แก้เกรดต้องมี `audit_log` (ตารางมีแล้ว) | เกรดส่งผลต่อส่วนลด/มัดจำ ต้องรู้ใครแก้ |
| 10 | **สรุปยอด/backup** — `pg_dump` รายวัน + ทดสอบ restore, idempotency ของ import (มีแล้ว) | ข้อมูล 217 ออเดอร์/352k บาท หายไม่ได้ |

---

## 6. แผนดำเนินงาน

### P0 — เคาะแบบจำลอง (0.5 วัน)
- [ ] อนุมัติหัวข้อ 3 (ชื่อตาราง/คอลัมน์)
- [ ] เคาะว่า CRM หรือ orders เป็น truth เมื่อขัดกัน (แนะนำ: orders + รายงานส่วนต่าง)
- [ ] เคาะความหมาย "ชื่อลูกค้า = ชื่อ user": บุคคลจริง (CRM) vs บัญชี staff (`orders.created_by`) — แผนนี้รองรับทั้งคู่

### P1 — Migration (`006`, `007`) 1 วัน
- [ ] `006_customer_traits.sql`: 9 dimension + `chat_threads` + `order_dispositions` + `workbook_reconciliations` + คอลัมน์ใหม่ (`-- +goose Up/Down` ครบ, COMMENT ทุกตาราง)
- [ ] `007_seed_dimensions.sql`: seed จากค่าจริงในไฟล์
      `genders` 3 · `price_grades` 6 · `urgency_grades` 6 · `talk_grades` 6 · `customer_types` 4 · `delivery_channels` 6 · `payment_methods` 6 · `sales_sources` 6 · `relationship_types` 6 · `disposition_types` 12
- [ ] trigger: `orders` insert/update → อัปเดต `customers.*_id` เป็นค่าล่าสุด (`traits_source='derived'`)
- [ ] ทดสอบ: `goose up` / `down` บน Postgres 16 ผ่าน Docker ตาม `migrations/README.md`

### P2 — Importer v2 (2–3 วัน)
- [ ] `prepare_sales_workbook.py`: เพิ่ม parse trait (E–J), แยก R เป็น `payment_method_id`/`delivery_channel_id`/`tracking_no`, U → `fees_satang`, V/W → `list_price_total_satang`, ข้ามแถว `รวมทั้งหมด` / `163 ราย`
- [ ] สร้าง `chat_threads` จากชื่อแชท (dedupe ตาม `(platform, display_name)`) + ผูก `customer_id` ด้วย suffix regex เดิม
- [ ] import ชีต `แชทที่ยกเลิกหรือสอบถาม` → `order_dispositions` (แตกแถว 9 คนออกเป็น 9)
- [ ] คำนวณ `bargained_total_satang` = subtotal − ส่วนลดจริง
- [ ] เขียน `workbook_reconciliations` ต่อชีต + abort เมื่อ `matches=false`
- [ ] โหมด `--dry-run`: พิมพ์ diff ก่อนเขียนจริง, `--allow-drift` สำหรับกรณีตั้งใจ

### P3 — API + sqlc (2 วัน)
- [ ] `queries/customers.sql`: list (facet filter), get 360, patch traits, merge
- [ ] `queries/orders.sql`: list (กรองเกรด/ช่องทาง/แหล่ง), get 360, create/update
- [ ] `queries/dispositions.sql`, `queries/reports.sql` (monthly/product/channel/grade/top-customers)
- [ ] handlers: `/api/v1/customers*`, `/api/v1/orders*`, `/api/v1/dispositions*`, `/api/v1/reports/{monthly,products,channels,grades,top-customers}`, `/api/v1/workbook/reconciliations`
- [ ] ใส่ role guard: `staff` อ่านได้แต่ไม่เห็น field ทุน/กำไร

### P4 — Frontend (3–5 วัน)
- [ ] หน้าลูกค้า: การ์ด 360 + trait chip (เพศ/เกรด 3 ตัว/ช่องทาง/ประเภท/ความสัมพันธ์) + ไทม์ไลน์ออเดอร์ + disposition
- [ ] หน้าออเดอร์: แสดง `chat_name` คู่กับชื่อลูกค้า, ป้ายช่องทางชำระ/จัดส่ง, tracking
- [ ] หน้า Dashboard/report: เปลี่ยนจากอ่าน Excel → API ใหม่ (ให้ตัวเลขตรงกับ view)
- [ ] หน้า Data-quality: unmatched chat/product, negative margin, drift
- [ ] หน้า `/workbook`: เพิ่มแท็บ reconcile result

### P5 — กระทบยอดและ cut-over (1 วัน)
- [ ] กระทบยอด 6 ชีตให้ตรงเป็น satang:

      orders 217 / qty 230 / net 352,250.99 / paid 358,812.99 / cost 274,677.38 / profit 76,090.62
      customers 163 / dispositions 15 / products 17 หมวด / monthly 12 เดือน

- [ ] ตรวจ 2 เคสที่ขัดกัน (`Nattawut Siri`, `B Nut Mayaem`) แล้วบันทึกผลตัดสิน
- [ ] ปิด Excel เป็น source of truth (เก็บเป็น archive ใน `workbook_import_rows`)

---

## 7. สิ่งที่ต้องตัดสินใจก่อนเริ่ม P1

| เรื่อง | ตัวเลือก | ที่แนะนำ |
| --- | --- | --- |
| Truth เมื่อ CRM ≠ orders | CRM / orders | **orders** (ตรงกับเงินจริง) + รายงานส่วนต่าง |
| ชื่อลูกค้า | ชื่อแชท / ชื่อบุคคล / ทั้งคู่ | **ทั้งคู่**: `chat_threads.display_name` + `customers.name` |
| ความสัมพันธ์ (ไม่มีในไฟล์) | เดาจากประเภทลูกค้า / ปล่อยว่าง / ทำหน้าจอกรอก | **เดาจากประเภทลูกค้าเป็นค่าเริ่มต้น** (`traits_source='derived'`) แล้วให้กรอกทับ |
| เกรดที่ขัดกันระหว่างออเดอร์กับ CRM | ใช้ CRM / ใช้ล่าสุด / เก็บทั้งคู่ | **เก็บทั้งคู่** (snapshot ที่ order, ค่าปัจจุบันที่ customer) |
| สรุป 3 ชีต | ตาราง / view | **view** (แล้วค่อย materialize ถ้าช้า) |