# RAKA Dashboard (Go API + Next.js) - Draft Plan v0.2

แผนสำหรับระบบหลังบ้าน RAKA GADGET แบบ **Standalone** ใช้คีย์ขายแมนนวลผ่านกลุ่ม Facebook
ไม่เชื่อมต่อ WooCommerce ใน Phase 1 โดยแยกเป็น Backend API (Go) และ Frontend SPA (Next.js)

> สถานะ: พร้อมเริ่ม Phase 0
> งานที่เตรียมไว้แล้ว
> - `backend/migrations/001_init.sql` (schema Phase 0-1, ทดสอบกับ PostgreSQL 16 แล้ว)
> - `backend/sqlc.yaml` (sqlc v2, pgx/v5, generate ผ่านแล้ว)
> - `backend/internal/db/` (โค้ดที่ generate จาก `queries/system.sql`)
>
> เป้าหมายเอกสาร: ตกลงขอบเขต API, ข้อมูล, หน้าจอ และลำดับงานก่อนลงมือเขียนโค้ดจริง

---

## 1. เป้าหมาย / ขอบเขต

### 1.1 เป้าหมาย

- สร้าง Web App หลังบ้านสำหรับสร้างและจัดการออเดอร์ด้วยตัวเอง (Mini POS + Sales Record)
- จัดการลูกค้า สินค้า ต้นทุน กำไร สต็อก การชำระเงิน และรายงานครบเหมือนระบบเดิม
- Go + PostgreSQL เป็นเจ้าของข้อมูลสินค้า สต็อก และออเดอร์ทั้งหมด
- คำนวณราคา/ต้นทุน/กำไรฝั่ง Go Server เท่านั้น ไม่เชื่อค่าจาก client
- เก็บ snapshot ราคาและต้นทุน ณ วันขายลง `order_items`
- ใช้ Next.js เป็น SPA สำหรับทุกหน้าจอ และเรียก JSON API

### 1.2 สิ่งที่ "ครบตามเดิม" หมายถึง

พาริตี้กับ 2 ระบบนี้:

1. `wp-sales-record` - POS, Sales Record, Customer, Product Cost, Graph Analysis, Tools, Telegram
2. admin ของ `preorder-raka` - สร้าง/แก้ preorder, steps, tracking, import/export (Phase 3, ถ้ายืนยัน)

> ยกมาทั้งฟีเจอร์และข้อมูล แต่ไม่ยก dependency ต่อ WooCommerce

### 1.3 ไม่อยู่ในขอบเขต Phase 1

- WooCommerce Sync, Order Write-back, Webhook, MySQL read-only
- Storefront / theme / หน้าเว็บลูกค้า
- Passkeys / Social login / Magic link ของลูกค้า
- Loyalty/Loyalty Admin (อยู่ใน theme เดิม)
- Payment gateway / ระบบชำระเงินออนไลน์
- ระบบสมาชิกหน้าร้าน
- Prometheus / metrics stack

### 1.4 หลักการที่ยึด

- **Server-authoritative pricing**: ราคา ส่วนลด ต้นทุน ยอดรวม คำนวณที่ Go เท่านั้น
- **Snapshot at sale time**: ชื่อสินค้า SKU ราคา ต้นทุน ถูก freeze ลง `order_items`
- **Money as BIGINT satang**: ไม่ใช้ float
- **Immediate stock deduction**: ตัดสต็อกใน PostgreSQL ทันทีที่บันทึกออเดอร์
- **Pending is not revenue**: ออเดอร์ `pending` ไม่นับเป็นยอดขาย แต่เงินมัดจำนับเป็นเงินรับจริง
- **Separate payments**: ตาราง `payments` แยกจาก `orders` รองรับมัดจำและแบ่งจ่าย
- **Audit everything financial**: ใครแก้ราคา/ต้นทุน/สถานะ/การชำระ ต้องมี log
- **One-shot migration**: ย้ายข้อมูลเก่าครั้งเดียว ไม่มี dual-run
- **No WooCommerce dependency**: ไม่มี sync/write-back/webhook/read-only DB

---

## 2. สถาปัตยกรรม

```mermaid
flowchart LR
    subgraph Browser
        UI["Next.js App Router\nTypeScript + Zustand\nshadcn/ui + ECharts 5"]
    end

    subgraph Backend["backend (Go API)"]
        HTTP["chi v5\n/api/v1 JSON + CORS"]
        AUTH["Auth + RBAC + CSRF"]
        ORDER["Order + Pricing"]
        INV["Inventory"]
        PAY["Payment"]
        CUST["Customer"]
        CAT["Catalog"]
        REP["Report"]
        NOTI["Telegram Outbox"]
        AUDIT["Audit Log"]
    end

    DB[("PostgreSQL 16")]
    TG["Telegram Bot API"]

    UI -->|fetch JSON + cookie| HTTP
    HTTP --> AUTH
    HTTP --> ORDER
    HTTP --> CUST
    HTTP --> CAT
    HTTP --> REP
    ORDER --> INV
    ORDER --> PAY
    ORDER --> DB
    INV --> DB
    PAY --> DB
    CUST --> DB
    CAT --> DB
    REP --> DB
    AUTH --> DB
    AUDIT --> DB
    NOTI -->|send| TG
```

### 2.1 แนวคิดหลัก

- **Go API เป็น JSON-only**: ไม่มี HTML template, ไม่มี templ/HTMX/Alpine
- **Next.js เป็นคนจัดการหน้าเว็บทั้งหมด**: routing, layout, form, table, chart
- **Go + PostgreSQL เป็นเจ้าของข้อมูลทั้งหมด**: สินค้า สต็อก ออเดอร์ ลูกค้า ต้นทุน รายงาน audit
- **การสร้างออเดอร์เป็น transaction เดียว**: lock สินค้า -> ตรวจสต็อก -> insert order/items/payment -> ตัดสต็อก -> commit
- **Reports query จาก DB ตัวเอง**: ใช้ `sales_daily` summary + index
- **ไม่มี integration ภายนอกใน Phase 1**: WordPress/WooCommerce ใช้เฉพาะตอน one-shot migration

### 2.2 Request flow

1. Next.js เรียก `POST /api/v1/orders` พร้อม cookie และ `X-CSRF-Token`
2. Go ตรวจ session, role, CSRF
3. Go คำนวณราคา/ต้นทุนจาก DB และตรวจสต็อก
4. Go เขียน `orders`, `order_items`, `payments`, `stock_movements` ใน transaction
5. Trigger ใน PostgreSQL อัปเดต `stock_qty`, `payment_status`, `sales_daily`
6. Go ตอบ JSON กลับให้ Next.js

---

## 3. Tech Stack

### 3.1 Backend

| ชั้น | เลือก | เหตุผล |
|---|---|---|
| Language | Go 1.24+ | single binary, performance |
| Router | `chi` v5 | เบา, middleware ครบ |
| API | REST JSON `/api/v1` | ง่ายต่อ Next.js, debug ง่าย |
| CORS | `chi/cors` หรือ middleware เอง | จำกัด origin สำหรับ SPA |
| DB | PostgreSQL 16+ | JSONB, generated column, trigram, window function |
| Driver | `pgx` v5 | performance, COPY |
| Query | `sqlc` | type-safe SQL, ไม่ต้อง ORM |
| Migration | `goose` | versioned SQL |
| Auth | Argon2id + DB session + TOTP | ไม่พึ่ง WordPress |
| Logging | `log/slog` (JSON) | stdlib |

**ตัดออกจากแผนเดิม**: `html/template`, `templ`, `HTMX`, `Alpine.js`, `Prometheus`

### 3.2 Frontend

| ชั้น | เลือก | เหตุผล |
|---|---|---|
| Framework | Next.js (App Router) | routing/layout ที่ดี, TypeScript |
| Language | TypeScript strict | type safety ฝั่ง UI |
| State | Zustand | เบา, เหมาะกับ POS state |
| UI | shadcn/ui (https://www.shadcn.io/ui) | component ที่ปรับแต่งได้ |
| Styling | Tailwind CSS | dependency ของ shadcn |
| Forms | react-hook-form + zod | มาตรฐานของ shadcn forms |
| Charts | Apache ECharts 5 | ครอบคลุมกราฟเดิมทุกแบบ |
| Data fetching | fetch wrapper + Zustand | ไม่เพิ่ม library ที่ไม่จำเป็น |
| Icons | @remixicon/react | ชุดเดียวทั้งแอป (line icons) |

**หมายเหตุ**: `NEXT_PUBLIC_*` ใช้ได้เฉพาะค่าที่เปิดเผยได้ ห้ามใส่ secret

### 3.3 Infra

| ชั้น | เลือก |
|---|---|
| Reverse proxy | Caddy หรือ Nginx (TLS) |
| Container | Docker Compose |
| DB backup | `pg_dump` daily + retention |
| Logs | JSON logs + request id |

---

## 4. โครงสร้างโปรเจกต์

```text
raka-dashboard/
├── backend/
│   ├── cmd/
│   │   ├── api/               # HTTP server
│   │   ├── createuser/        # CLI สร้างผู้ใช้
│   │   ├── import-products/   # CLI import สินค้า
│   │   └── migrate/           # goose migrate
│   ├── internal/
│   │   ├── auth/              # password, session helpers
│   │   ├── config/            # env config
│   │   ├── database/          # pgx pool
│   │   ├── db/                # sqlc generated (DO NOT EDIT)
│   │   ├── httpserver/        # router, middleware, handlers, services
│   │   ├── importexport/      # catalog manifest + normalize
│   │   └── report/            # overview aggregate
│   ├── imports/               # prepare_sales_workbook.py + sales_workbook.sql
│   ├── migrations/            # 001–013 + README.md
│   ├── queries/               # sqlc SQL (system, users, sessions, reports)
│   ├── assets/product-images/
│   ├── data/products/
│   ├── sqlc.yaml
│   ├── go.mod
│   ├── go.sum
│   └── .env.example
├── frontend/
│   ├── app/
│   │   ├── (auth)/login/page.tsx
│   │   ├── (dashboard)/layout.tsx
│   │   ├── (dashboard)/page.tsx
│   │   ├── (dashboard)/orders/{page.tsx,new,[id]}
│   │   ├── (dashboard)/customers/{page.tsx,[id]}
│   │   ├── (dashboard)/products/{page.tsx,[id]}
│   │   ├── (dashboard)/payments/page.tsx
│   │   ├── (dashboard)/dispositions/page.tsx
│   │   ├── (dashboard)/reports/{page.tsx,[section]}
│   │   ├── (dashboard)/workbook/page.tsx
│   │   ├── (dashboard)/quality/page.tsx
│   │   ├── (dashboard)/settings/page.tsx
│   │   └── (dashboard)/tools/page.tsx
│   ├── components/
│   │   ├── ui/                # shadcn components
│   │   ├── charts/            # chart kit (ECharts wrappers)
│   │   ├── layout/            # sidebar, header
│   │   └── customers/ dashboard/ payments/ pos/ products/
│   │       reports/ settings/ stats/ tools/ workbook/
│   ├── lib/
│   │   ├── api/               # client + endpoints
│   │   ├── format.ts          # money/date
│   │   └── utils.ts
│   ├── hooks/
│   ├── stores/
│   │   └── auth.ts
│   ├── types/
│   ├── .env.example
│   ├── package.json
│   ├── next.config.ts
│   ├── tailwind.config.ts
│   └── tsconfig.json
├── docs/
│   ├── analytics-plan.md
│   ├── api-contract.md
│   ├── chart-kit.md
│   ├── duplication-audit.md
│   └── excel-to-db-port-plan.md
├── scripts/check_no_secrets.py
├── data/                      # ข้อมูล local (บางส่วนถูก gitignore)
└── README.md
```

> repo นี้ไม่มี `docker-compose.yml` — ใช้ PostgreSQL container ที่มีอยู่ (`raka-pg`) ตามหัวข้อ 14.2

---

## 5. ฟีเจอร์ครบตามเดิม (Feature Parity)

### 5.1 Auth / Users / RBAC

| ฟีเจอร์เดิม | ระบบเดิม | Go module | Priority | หมายเหตุ |
|---|---|---|---|---|
| เข้าสู่ระบบหลังบ้าน | WP login | `internal/auth` | P0 | email + password + session |
| Role แยกสิทธิ์ | `manage_options` / `edit_posts` | `internal/auth/rbac` | P0 | owner, admin, manager, staff, viewer |
| 2FA | ไม่มี | `internal/auth/totp` | P1 | บังคับ owner/admin |
| Audit log | ไม่มี | `internal/audit` | P0 | การเงินทุกจุด |
| จัดการผู้ใช้ | WP users | `/api/v1/users` (plan) | P1 | invite/reset/disable |

**Roles**

| Role | เห็นรายงาน/ต้นทุน | สร้างออเดอร์ | แก้ราคา/ต้นทุน | ตั้งค่า/ผู้ใช้ | Export |
|---|---|---|---|---|---|
| owner | ใช่ | ใช่ | ใช่ | ใช่ | ใช่ |
| admin | ใช่ | ใช่ | ใช่ | ใช่ | ใช่ |
| manager | ใช่ | ใช่ | ใช่ (ต้องใส่เหตุผล) | ไม่ | ใช่ |
| staff | ไม่ | ใช่ | ไม่ | ไม่ | ไม่ |
| viewer | ใช่ (อ่านอย่างเดียว) | ไม่ | ไม่ | ไม่ | ใช่ |

### 5.2 Dashboard / Reports

| ฟีเจอร์เดิม | ระบบเดิม | API | Priority |
|---|---|---|---|
| KPI ยอดขาย/จำนวนออเดอร์/AOV | `OverviewTab` | `/api/v1/reports/overview` | P0 |
| ส่งแล้ว vs ค้างส่ง | `OverviewTab` | `/api/v1/reports/overview` | P0 |
| จำนวนลูกค้า/สินค้า | `OverviewTab` | `/api/v1/reports/overview` | P1 |
| ออเดอร์ล่าสุด 7 วัน | `OverviewTab` | `/api/v1/reports/overview` | P0 |
| Pie สถานะจัดส่ง | `OverviewTab` | `/api/v1/reports/delivery` (plan) | P1 |
| ยอดขายตามวัน/สัปดาห์/เดือน | `MonthlySalesTab` | `/api/v1/reports/sales` (plan) | P0 |
| Heatmap + drill-down | `HeatmapTab` | `/api/v1/reports/heatmap` (plan) | P1 |
| กำไร/ต้นทุน/ Margin | `ProfitTab` | `/api/v1/reports/profit` (plan) | P0 |
| สัดส่วนสถานะ | `OrderStatusTab` | `/api/v1/reports/status` (plan) | P1 |
| Top products | `TopProductsTab` | `/api/v1/reports/products` | P0 |
| Top customers + ranking | `CustomersTab` | `/api/v1/reports/customers` | P1 |
| เงินรับจริง/ยอดคงค้าง | ไม่มี | `/api/v1/reports/cashflow` (plan) | P1 |
| CSV export | `graph/export-csv` | `/api/v1/exports/reports.csv` (plan) | P1 |

### 5.3 POS / Orders

| ฟีเจอร์เดิม | ระบบเดิม | Go module | Priority | หมายเหตุ |
|---|---|---|---|---|
| ค้นลูกค้า + สร้างใหม่ทันที | `pos-system.js` | `internal/customer` | P0 | dedupe ด้วยเบอร์/อีเมล |
| ค้นสินค้า + variant | `search-products` | `internal/catalog` | P0 | query จาก PostgreSQL |
| แก้ราคาขายต่อบรรทัด | `pos-system.js` | `internal/order` | P0 | ต้องมีสิทธิ์ + reason |
| แก้ต้นทุนต่อบรรทัด | `pos-system.js` | `internal/order` | P0 | ต้องมีสิทธิ์ + reason |
| จำนวน + ตรวจสต็อก | `clampQty` | `internal/inventory` | P0 | ตรวจและตัดฝั่ง server |
| ราคาต่อรอง | `wsr_bargained_price` | `internal/order` | P0 | เก็บทั้งราคาตั้ง/ราคาปิด |
| ค่าส่งเก็บ vs จ่ายจริง | `wsr_shipping_paid/actual` | `internal/order` | P0 | ใช้คำนวณกำไร |
| วิธีจัดส่ง | pickup/ems/messenger | `internal/order` | P0 | ตั้งค่าได้ |
| สถานะออเดอร์ | pending/paid/shipped/refunded | `internal/order` | P0 | +cancelled |
| มัดจำ/แบ่งจ่าย | ไม่มี | `internal/payment` | P0 | ตาราง `payments` |
| เลข Lazada | `wsr_lazada_order` | `internal/order` | P1 | |
| โน้ต | `wsr_notes` | `internal/order` | P1 | |
| กำไร realtime | `pos-system.js` | `internal/order` | P0 | preview จาก server |
| พิมพ์ใบเสร็จ | `printReceipt` | frontend print | P0 | ข้อมูลจาก API |
| หลักฐานลูกค้า vs ที่เห็น | `observed_*` | `internal/customer` | P1 | snapshot ณ วันขาย |
| หลายรายการในออเดอร์ | `wsr_product_ids` | `order_items` | P0 | |

### 5.4 Customers

| ฟีเจอร์เดิม | ระบบเดิม | Go module | Priority |
|---|---|---|---|
| CRUD ลูกค้า | CPT `customer` | `internal/customer` | P0 |
| ชื่อ/เบอร์/อีเมล | post + meta | `customers` | P0 |
| Social name/URL | `wsr_social_*` | `customers` | P1 |
| Sales channel | `wsr_sales_channel` | `customers` | P2 |
| Avatar URL + attachment | `wsr_fb_avatar_*` | `attachments` | P2 |
| Spam flag / flag note | `wsr_fb_avatar_spam`, `wsr_fb_flag*` | `customers.flag` | P1 |
| อันดับ VIP/Gold/Silver | hardcode | `internal/report` | P1 |
| ประวัติซื้อ | คำนวณสด | `/api/v1/customers/{id}/orders` (plan) | P0 |
| เปรียบเทียบลูกค้า vs หลักฐาน | side-by-side | `/orders/[id]` UI | P2 |

### 5.5 Products / Stock

| ฟีเจอร์เดิม | ระบบเดิม | Go module | Priority | หมายเหตุ |
|---|---|---|---|---|
| แคตตาล็อกสินค้า | WooCommerce | `internal/catalog` | P0 | Go เป็นเจ้าของ |
| ต้นทุนสินค้า | `wsr_default_cost` / `_cost` | `products.cost_satang` | P0 | แก้ใน dashboard |
| ราคาตั้ง/ราคาขาย | WC price fields | `products` | P0 | |
| Stock | WC stock | `products.stock_qty` + `stock_movements` | P0 | ตัดทันที |
| Category/Brand/Model | taxonomy | `products` | P1 | text ก่อน |
| สร้าง/แก้สินค้า | ต้องใช้ Woo | `/api/v1/products` | P0 | |
| ปรับสต็อก/รับเข้า | ไม่มี | `/api/v1/products/{id}/stock` | P0 | เขียน movement |
| Import/Export สินค้า | `wsr-tools` | `/api/v1/tools/...` (plan) | P1 | CSV/JSON |
| Bulk update ราคา/ต้นทุน | `handle_sync_product_prices` | `/api/v1/tools/bulk-cost` (plan) | P2 | ต้องมี audit |

### 5.6 Tools / Notifications / Settings

| ฟีเจอร์เดิม | ระบบเดิม | Go module | Priority |
|---|---|---|---|
| Telegram แจ้งออเดอร์ใหม่ | `class-wsr-notifications.php` | `internal/notify` | P1 |
| Telegram สรุปยอดรายวัน | cron 23:00 | `internal/notify` | P1 |
| ข้อมูลร้านสำหรับใบเสร็จ | theme options | `settings` | P0 |
| เลขผู้เสียภาษี/ที่อยู่ | theme options | `settings` | P1 |
| จัดการวิธีจัดส่ง/สถานะ | hardcode | `settings` | P1 |
| Export/Import JSON | `wsr-tools` | `/api/v1/tools` (plan) | P2 |
| Backup/restore | ไม่มี | CLI + pg_dump | P1 |
| Health check | ไม่มี | `/healthz`, `/readyz` | P0 |

### 5.7 Preorder (Phase 3, ถ้ายืนยัน)

| ฟีเจอร์เดิม | ระบบเดิม | Go module | Priority |
|---|---|---|---|
| สร้าง/แก้ preorder | React admin | `internal/preorder` | P3 |
| Multi-item | `_preorder_items` | `preorder_items` | P3 |
| 8-step timeline | `_preorder_steps` | `preorder_steps` | P3 |
| Tracking/courier | `_preorder_tracking*` | `preorders` | P3 |
| Import/Export | `class-preorder-export-import.php` | `/api/v1/preorders/import` (plan) | P3 |
| หน้าสถานะลูกค้า | React public app | คงไว้ที่ WordPress | - |

---

## 6. Data Model

Schema อยู่ที่ `backend/migrations/001_init.sql` และมีคำอธิบายการรันที่
`backend/migrations/README.md` เอกสารนี้สรุปเฉพาะตารางและ invariant

### 6.1 ตารางหลัก

| ตาราง | หน้าที่ |
|---|---|
| `users` | ผู้ใช้หลังบ้าน + role + TOTP |
| `sessions` | session cookie + CSRF token |
| `customers` | ลูกค้า + social/flag/note |
| `products` | สินค้า master + ราคา + ต้นทุน + stock |
| `product_variants` | variant + ราคา/ต้นทุน/stock |
| `orders` | ออเดอร์ + ยอดเงิน + สถานะ + legacy fields |
| `order_items` | snapshot ราคา/ต้นทุน/ชื่อ/SKU |
| `order_status_history` | ประวัติเปลี่ยนสถานะ |
| `payments` | รับชำระ/คืนเงิน (มัดจำ/แบ่งจ่าย) |
| `stock_movements` | movement แบบ append-only |
| `attachments` | ไฟล์/รูป |
| `order_attachments` | หลักฐาน/ใบเสร็จของออเดอร์ |
| `settings` | ค่าร้าน/Telegram/ranking |
| `audit_log` | audit การเงิน |
| `order_counters` | เลขลำดับออเดอร์ต่อวัน |
| `sales_daily` | summary รายวันสำหรับ report |

### 6.2 Invariants ที่ PostgreSQL บังคับ

- `orders.profit_satang` เป็น generated column:
  `bargained + shipping_paid - cost_total - shipping_actual - fees`
- `orders.due_total_satang` เป็น generated column; เป็น 0 เมื่อ refunded/cancelled
- `payments` trigger คำนวณ `paid_total_satang` และ `payment_status`
- `stock_movements` trigger อัปเดต `products.stock_qty` หรือ `product_variants.stock_qty`
  - สต็อกติดลบจะ raise `insufficient_stock` เว้นแต่ `allow_oversell = true`
- `sales_daily` trigger refresh เมื่อ `orders`, `order_items`, `payments` เปลี่ยน
- `next_order_no(date)` สร้างเลข `ORD-YYYYMMDD-XXXX`
- เงินทุกคอลัมน์เป็น `BIGINT` หน่วยสตางค์
- เวลาทั้งหมดเป็น `TIMESTAMPTZ`; report ใช้ `Asia/Bangkok`

### 6.3 หมายเหตุ sqlc

- `sqlc.yaml` ใช้ `sql_package: pgx/v5`
- generated types อาจเป็น `pgtype.Timestamptz`, `pgtype.Date`, `[]byte` สำหรับ jsonb
- แปลงเป็น domain type ใน service layer ไม่แก้โค้ดใน `internal/db`
- `sqlc generate` ต้องไม่ทำให้ไฟล์ใน `internal/db` เปลี่ยนโดยไม่ตั้งใจ

---

## 7. API (Go, JSON)

### 7.1 สัญญา API

- Base path: `/api/v1`
- Content-Type: `application/json`
- Auth: HttpOnly session cookie + `X-CSRF-Token` header สำหรับ mutating request
- CORS: allowlist จาก `CORS_ALLOWED_ORIGINS`
- Idempotency: CORS ยอมรับ header `Idempotency-Key` แต่ยังไม่มี handler ใดบังคับใช้ (รอทำภายหลัง)
- เงิน: `int64` satang ใน JSON
- เวลา: ISO 8601 (`2026-10-12T10:00:00+07:00`)
- Success: `{"data": ...}`
- Error: `{"error": {"code": "...", "message": "...", "fields": {...}}}`
- Pagination: `?page=1&limit=25` (page 1–10000, limit 1–100), response เป็น `{items, page, limit, total}` แบน ไม่มี `meta`
- ตัวกรองรายการใช้ `query=` (ไม่ใช่ `q=`) และ orders ไม่มีตัวกรอง `payment_status`

### 7.2 Auth

| Method | Path | สิทธิ์ | ใช้ทำอะไร |
|---|---|---|---|
| GET | `/api/v1/auth/csrf` | public | ออก CSRF token |
| POST | `/api/v1/auth/login` | public | login + set session cookie |
| GET | `/api/v1/auth/me` | logged-in | ข้อมูลผู้ใช้ปัจจุบัน |
| POST | `/api/v1/auth/logout` | logged-in | logout |

> ยังไม่มี endpoint เปลี่ยนรหัสผ่าน/TOTP/จัดการผู้ใช้ใน API — สร้างผู้ใช้ด้วย CLI `cmd/createuser`

### 7.3 Customers

| Method | Path | สิทธิ์ | ใช้ทำอะไร |
|---|---|---|---|
| GET | `/api/v1/customers?query=&price_grade=&talk_grade=&urgency_grade=&type=&channel=&sort=&page=&limit=` | read group | ค้นหา/รายการ |
| GET | `/api/v1/customers/meta-fields` | read group | registry ของ meta field |
| GET | `/api/v1/customers/{id}` | read group | รายละเอียด + orders/threads/dispositions/meta |
| POST | `/api/v1/customers` | write group | สร้างลูกค้า |
| PATCH | `/api/v1/customers/{id}` | write group | แก้ไข |
| DELETE | `/api/v1/customers/{id}` | write group | soft delete (409 ถ้ามีออเดอร์) |
| PATCH | `/api/v1/customers/{id}/traits` | write group | แก้เงื่อนไขลูกค้า 8 ด้าน |
| POST | `/api/v1/customers/merge` | write group | รวมลูกค้า (ย้าย threads/dispositions) |

### 7.4 Products / Stock

| Method | Path | สิทธิ์ | ใช้ทำอะไร |
|---|---|---|---|
| GET | `/api/v1/products?query=&status=&category=&brand=&stock=&sort=&page=&limit=` | read group | รายการ/ค้นหา |
| GET | `/api/v1/products/facets` | read group | ตัวนับ category/brand/status |
| GET | `/api/v1/products/{id}` | read group | รายละเอียด + variants/movements/orders |
| POST | `/api/v1/products` | write group | สร้างสินค้า |
| PATCH | `/api/v1/products/{id}` | write group | แก้ราคา/ต้นทุน/ข้อมูล |
| POST | `/api/v1/products/{id}/stock` | write group | ปรับสต็อก (เขียน `stock_movements`) |

> ยังไม่มี delete/archive, import/export หรือ stock-movements endpoint — archive ทำผ่าน `PATCH status=archived`
> รูปสินค้าเสิร์ฟที่ `GET /media/products/{file}` (นอก `/api/v1`)

### 7.5 Orders / Payments / Dispositions

| Method | Path | สิทธิ์ | ใช้ทำอะไร |
|---|---|---|---|
| GET | `/api/v1/orders?query=&from=&to=&price_grade=&talk_grade=&urgency_grade=&channel=&source=&status=&page=&limit=` | read group | รายการ |
| GET | `/api/v1/orders/{id}` | read group | รายละเอียด + items + payments |
| POST | `/api/v1/orders` | write group | สร้างออเดอร์ (ตอบ `summary.below_cost`) |
| GET | `/api/v1/payments?from=&to=&method=&direction=&page=&limit=` | read group | รายการรับชำระ |
| GET | `/api/v1/payments/summary?from=&to=` | read group | ยอดรับ/จ่ายตามวิธี |
| GET | `/api/v1/payments/series?from=&to=` | read group | ยอดรับรายเดือน |
| GET | `/api/v1/dispositions?type=&from=&to=&page=&limit=` | read group | แชทที่ไม่ปิดการขาย |

### 7.6 Reports

ทุก endpoint อยู่ใน read group และรับ `from`/`to` (`YYYY-MM-DD`, inclusive, `Asia/Bangkok`)

| Method | Path | ใช้ทำอะไร |
|---|---|---|
| GET | `/api/v1/reports/overview?from=&to=` | KPI หน้า dashboard |
| GET | `/api/v1/reports/summary` | revenue/cost/profit + legacy margin |
| GET | `/api/v1/reports/monthly` | ยอดรายเดือน |
| GET | `/api/v1/reports/products` | ยอดตามหมวด/แบรนด์ |
| GET | `/api/v1/reports/channels` | ยอดตามช่องทาง |
| GET | `/api/v1/reports/grades` | จำนวนลูกค้า/รายได้ตามเกรด |
| GET | `/api/v1/reports/top-customers` | top customers |
| GET | `/api/v1/reports/activity` | ปฏิทินกิจกรรม (by day + weekday×hour) |
| GET | `/api/v1/reports/matrix?rows=price_grade\|talk_grade\|urgency_grade\|channel\|customer_type\|payment_method\|product_category` | matrix มิติ × เดือน |
| GET | `/api/v1/reports/customers` | LTV buckets + new vs repeat |
| GET | `/api/v1/reports/payment-methods` | วิธีจ่าย |
| GET | `/api/v1/reports/products/scatter` | ชิ้น × รายได้ × ต้นทุน |
| GET | `/api/v1/reports/conversion` | อัตราปิดการขาย |
| GET | `/api/v1/reports/histogram?metric=&bins=` | histogram ยอด/กำไรต่อออเดอร์ |
| GET | `/api/v1/reports/sales-heatmap?grain=` | heatmap ยอดขาย |
| GET | `/api/v1/reports/customer-mix` | สถิติหน้าลูกค้า |
| GET | `/api/v1/reports/product-mix` | สถิติหน้าสินค้า |

### 7.7 Workbook / Dimensions / Data quality / Health

| Method | Path | สิทธิ์ | ใช้ทำอะไร |
|---|---|---|---|
| GET | `/api/v1/dimensions` | read group | เงื่อนไข/ช่องทาง/วิธีจ่ายทั้งหมด |
| GET | `/api/v1/workbook/sheets` | read group | รายชื่อชีตที่ archive ไว้ |
| GET | `/api/v1/workbook/sheets/{id}?page=&limit=` | read group | แถวของชีต |
| GET | `/api/v1/workbook/reconciliations` | read group | ผลกระทบยอดของ import ล่าสุด |
| GET | `/api/v1/data-quality` | read group | `v_data_quality` |
| GET | `/healthz` | public | liveness |
| GET | `/readyz` | public | DB check |

> read group = `owner, admin, manager, viewer` · write group = `owner, admin, manager`
> (มาจาก `requireRole` ใน `backend/internal/httpserver/router.go`)

---

## 8. Frontend (Next.js)

### 8.1 Routes

| Path | หน้า |
|---|---|
| `/login` | เข้าสู่ระบบ |
| `/` | Dashboard |
| `/orders` | รายการออเดอร์ |
| `/orders/new` | POS สร้างออเดอร์ |
| `/orders/[id]` | รายละเอียด + payments + สถิติ |
| `/customers` | รายการลูกค้า |
| `/customers/[id]` | โปรไฟล์ + ประวัติ |
| `/products` | แคตตาล็อก |
| `/products/[id]` | รายละเอียด/แก้ไข + stock |
| `/payments` | รายการรับชำระ |
| `/dispositions` | แชทที่ไม่ปิดการขาย |
| `/quality` | data quality |
| `/workbook` | ดูชีตที่ archive จาก Excel |
| `/reports` | redirect ไป `/reports/overview` (คง `?tab=` เดิมให้ทำงาน) |
| `/reports/[section]` | 7 ส่วน: overview · sales · channels · conditions · customers · products · time (sub-tab ผ่าน `?view=`) |
| `/settings` | บัญชี/สิทธิ์ + dimensions + data quality |
| `/tools` | import Excel + catalog manifest + รูปสินค้า + reconciliation |

### 8.2 State (Zustand)

| Store | เก็บอะไร |
|---|---|
| `auth.ts` | user, role, login/logout, bootstrap |

> มี store เดียวที่ `stores/auth.ts` — state ของ POS/reports อยู่ใน component state (sub-tab ของ reports อยู่ใน URL `?view=`)
> ยอดจริงต้องมาจาก `POST /api/v1/orders`

### 8.3 API client

- `lib/api/client.ts`
  - base URL จาก `NEXT_PUBLIC_API_BASE_URL`
  - `credentials: 'include'`
  - แนบ `X-CSRF-Token`
  - จัดการ error shape กลาง
- `lib/api/query.ts` แปลง params เป็น query string (`toQuery`)
- `lib/api/{auth,customers,orders,products,payments,dispositions,dimensions,reports,analytics,dashboard,workbook,quality}.ts` แยกฟังก์ชันตามโดเมน
- `types/api.ts` mirror response ของ Go

### 8.4 UI

- ใช้ shadcn/ui เป็นหลัก: button, input, select, table, dialog, sheet, tabs, card, badge, toast, form
- Tailwind สำหรับ layout
- ECharts 5 สำหรับ Reports
- หน้า POS ใช้ layout 2 คอลัมน์: ค้นหา/ตะกร้า + สรุปยอด
- ตัวเลขเงินจัดรูปแบบที่ frontend จาก satang

---

## 9. กติกาทางธุรกิจ

### 9.1 สูตรเงิน (canonical)

ทุกหน้าและ export ต้องใช้สูตรเดียวกัน:

```text
items_subtotal    = SUM(unit_price * qty)
bargained_total   = ราคาปิดที่ตกลง (ถ้าไม่ระบุ = items_subtotal)
revenue           = bargained_total + shipping_paid
cash_received     = SUM(payments.in) - SUM(payments.out)
receivable        = revenue - cash_received
cogs              = orders.cost_total_satang
profit            = revenue - cost_total - shipping_actual - fees
margin            = profit / revenue
```

**Revenue recognition**

- ออเดอร์ `pending` **ไม่นับเป็นยอดขาย** แม้รับมัดจำแล้ว
- ยอดขายรับรู้เมื่อ `payment_status = 'paid'` และ `status IN ('paid','shipped')`
- เงินมัดจำ/แบ่งจ่ายของออเดอร์ `pending` นับเป็นเงินรับจริง แต่ไม่ใช่ revenue
- รายงานแสดง 2 ตัวเลขแยก: `ยอดขายรับรู้` และ `เงินรับจริง`
- `refunded`/`cancelled` ถูกตัดจาก revenue/profit; เงินคืนเป็น `payments.direction='out'`
- `cogs` ใช้ `orders.cost_total_satang` เป็นแหล่งความจริงเดียว
- `fees` = 0 ใน Phase 1
- ราคาต่อรอง 0 บาท ถือเป็น 0 จริง

### 9.2 Payments

- 1 ออเดอร์มีหลาย payment ได้: มัดจำ, งวดที่ 1, งวดที่ 2, เก็บปลายทาง, คืนเงิน
- `amount_satang` เป็นบวกเสมอ; ทิศทางใช้ `direction` (`in`/`out`)
- `payment_status` คำนวณจากยอด:
  - `0 = unpaid`
  - `0 < paid < due = partial`
  - `paid >= due = paid`
  - คืนเต็ม = `refunded`
- ทุกการบันทึก payment ต้องมี idempotency key + audit
- ห้ามแก้ `payment_status` ด้วยมือ

### 9.3 Stock

- ตัดสต็อกใน PostgreSQL ทันทีที่สร้างออเดอร์
- ลำดับ: `BEGIN` -> lock product/variant -> ตรวจ stock -> insert order/items -> insert `stock_movements('sale', -qty)` -> commit
- ถ้าสต็อกไม่พอ ให้ reject ทั้งออเดอร์
- `allow_oversell` อนุญาตให้ติดลบได้เฉพาะ owner/admin + reason + audit
- ยกเลิกออเดอร์ -> `stock_movements('return', +qty)` อัตโนมัติ
- คืนเงิน -> คืนสต็อกเฉพาะเมื่อเลือก `restock=true`
- ห้าม UPDATE `stock_qty` ตรง ๆ นอก service
- ไม่มี sync กับ WooCommerce; PostgreSQL คือ source of truth เดียว

### 9.4 State machine

**Order status**

```text
pending -> paid -> shipped
pending -> cancelled
paid    -> refunded
shipped -> refunded
refunded/cancelled = final
```

**Payment status**

```text
unpaid -> partial -> paid
paid/partial -> refunded
```

- `pending` + `partial` = รับมัดจำแล้วแต่ยังไม่นับยอดขาย
- `paid` ต้องมี `payment_status='paid'` และยอดรับ >= ยอดสุทธิ
- ทุก transition เขียน `order_status_history` + audit
- ห้ามแก้ราคา/ต้นทุนหลัง `shipped` ยกเว้น owner + reason

### 9.5 ราคา/ต้นทุน override

- ต้องมีสิทธิ์ `order.price_override` หรือ `order.cost_override`
- ต้องส่ง `reason` อย่างน้อย 5 ตัวอักษร
- เก็บ before/after ใน audit
- คำนวณกำไรใหม่ทันทีและ snapshot ลง `order_items`

### 9.6 เลขที่ออเดอร์

- `ORD-YYYYMMDD-XXXX` จาก `next_order_no(date)`
- unique และสร้างใน transaction
- one-shot migration รองรับเลขเดิมจาก WP

### 9.7 ใบเสร็จ

- Phase 1: หน้า `/orders/[id]/receipt` ใน Next.js + browser print
- แสดงชื่อร้าน ที่อยู่ เลขภาษี เลขที่ออเดอร์ วันที่ รายการ ส่วนลด ค่าส่ง ยอดสุทธิ
- แสดงมัดจำที่รับแล้ว ยอดคงค้าง วิธีชำระ เลขอ้างอิง
- Phase 2: PDF

### 9.8 Timezone

- เก็บ `TIMESTAMPTZ`
- report group by `Asia/Bangkok`
- cron/Telegram ใช้ `Asia/Bangkok`
- ห้ามใช้ `time.Now()` ตรง ๆ ใน service; ใช้ `clock.Clock`

---

## 10. Security

### 10.1 Authentication

- Argon2id (memory 64MB, iterations 3, parallelism 4)
- Session cookie: `HttpOnly`, `Secure`, `SameSite=Lax`; ถ้าอยู่คนละ site ใช้ `SameSite=None; Secure`
- Session 12 ชม. sliding, เก็บใน `sessions`
- CSRF double-submit token; mutating request ต้องมี `X-CSRF-Token`
- Login rate limit 5 ครั้ง/15 นาที ต่อ IP+email
- ข้อความ error แบบ generic
- TOTP บังคับ owner/admin (Phase 1.5)

### 10.2 Authorization

- middleware ตรวจ session + role ทุก route
- ownership check สำหรับ resource ของลูกค้า
- staff ไม่เห็นต้นทุน/กำไร
- owner/admin เท่านั้นที่แก้ settings/users

### 10.3 CORS

- allowlist จาก `CORS_ALLOWED_ORIGINS`
- `Access-Control-Allow-Credentials: true`
- allow headers: `Content-Type`, `X-CSRF-Token`, `Idempotency-Key`
- allow methods: `GET`, `POST`, `PATCH`, `DELETE`, `OPTIONS`
- production แนะนำ reverse proxy same-origin (`/api/*` -> Go) เพื่อลด CORS
- dev: `http://localhost:3100`

### 10.4 Data protection

- ไม่เก็บเลขบัตรประชาชนเต็ม; เก็บ 4 หลักท้าย
- mask เบอร์/อีเมลใน log
- audit log เก็บ 2 ปี
- backup เข้ารหัส
- PDPA: soft delete + anonymize (Phase 3)

### 10.5 Input/Output

- validate ทุก payload ที่ boundary (Go)
- sqlc parameterized query
- ตรวจ enum ทุก field
- CSV export กัน formula injection (`=`, `+`, `-`, `@` -> prefix `'`)
- upload จำกัดขนาด 5MB, ตรวจ MIME, random filename

### 10.6 สิ่งที่ไม่พอร์ตจากระบบเดิม

- ไม่เชื่อราคา/ต้นทุนจาก client
- ไม่เปิด public REST ของ sales/customer
- ไม่มี 5 สูตรกำไร
- ไม่มี Turnstile secret hardcode
- ไม่มี `export.php` / migration script อันตราย
- ไม่มีข้อมูล demo/seed ใน production
- ไม่มี dependency ต่อ WooCommerce

---

## 11. Migration จาก WordPress (One-shot)

### 11.1 หลักการ

- one-shot เท่านั้น: export -> import -> validate -> cutover ในหน้าต่างปิดระบบครั้งเดียว
- ไม่มี dual-run และไม่มี sync ต่อเนื่อง
- ก่อนเริ่ม: freeze การคีย์ออเดอร์ใน WP, backup DB, บันทึกยอดปิดรอบ
- import ต้อง dry-run ได้และ idempotent ด้วย `legacy_id`
- เก็บ WP ไว้อ่านย้อนหลัง 1-3 เดือน

### 11.2 แหล่งข้อมูล

| ข้อมูล | ที่มา | ปลายทาง |
|---|---|---|
| Products | `wp_posts` + `wp_postmeta` + terms (import ครั้งเดียว) | `products`, `product_variants` |
| Customers | CPT `customer` + meta | `customers` |
| Sales records | CPT `sales_record` + meta | `orders`, `order_items`, `payments` |
| Preorders | CPT `preorder` + meta | `preorders`, `preorder_items`, `preorder_steps` |
| Stock | `_stock`, `_manage_stock` | `products.stock_qty` + `stock_movements('import')` |
| Settings | `raka_theme_options`, `wsr_tg_*` | `settings` |

### 11.3 กติกาการ map

- **Products**: `legacy_id` = WP post ID; `cost_satang` จาก `wsr_default_cost` หรือ `_cost`; `stock_qty` จาก `_stock`; ถ้าไม่มีต้นทุนให้ 0 และ flag `needs_review`
- **Customers**: `legacy_id` = CPT ID; เบอร์ซ้ำให้ merge และเก็บข้อมูลเดิมใน `legacy_meta`
- **Sales records**: `legacy_id` = CPT ID; `source='import'`; `order_no` ใช้ `_preorder_no` หรือ `LEGACY-<id>`
- **Items**: `wsr_product_ids` มี id ซ้ำตาม qty -> group เป็น `qty`
- **Payments**:
  - `paid`/`shipped` -> `payments(direction='in', method='legacy')` เท่ากับ revenue
  - `pending` -> ไม่สร้าง payment (มัดจำเดิมไม่มีข้อมูล)
  - `refunded` -> สร้าง in เต็ม + out เต็ม เพื่อให้ cashflow สุทธิเป็น 0
- **Preorders**: map steps/items; เก็บ `legacy_wc_order_id` เฉพาะข้อมูลเก่า
- **Settings**: telegram, shop profile, delivery methods

### 11.4 กรณีต้นทุนรายชิ้นไม่ครบ

1. **แยกได้**: มีต้นทุนต่อสินค้า/บรรทัด -> `unit_cost_satang`, `cost_source='snapshot'`
2. **แยกตามสัดส่วนได้**: มีต้นทุนรวม + ราคาต่อบรรทัด -> allocate ตามสัดส่วนราคา, ปัดเศษเข้าบรรทัดสุดท้าย, `cost_source='legacy_allocated'`
3. **แยกไม่ได้**: ยึดยอดรวมเดิม
   - สร้าง line item เดียว `Legacy sale (aggregated)` qty=1
   - `line_price` = ยอดขายเดิม, `line_cost` = ต้นทุนรวมเดิม
   - `orders.cost_total_satang` = ต้นทุนรวมเดิม, `cost_source='legacy_total'`
   - เก็บ `legacy_meta` = `{wsr_cost_price, wsr_selling_price, wsr_bargained_price, wsr_product_ids}`
   - `notes` ระบุ "แยกต้นทุนรายชิ้นไม่ได้; ใช้ยอดรวมเดิม"
4. **ต้นทุนรวมหาย**: `cost_total_satang=0`, `cost_source='legacy_total'`, flag `needs_review`; ห้ามเดาต้นทุน

> ห้าม recompute `cost_total_satang` จาก line items ที่แยกไม่ได้

### 11.5 การตรวจสอบหลัง migrate

- จำนวนออเดอร์/ลูกค้า/สินค้า/items ตรง
- ยอดขายรายเดือน ต้นทุนรวม กำไร ตรงกับสูตร canonical
- จำนวน `pending` และ `paid` ตรง
- เงินรับจริง (`payments`) ตรงกับยอดปิดรอบ
- สต็อกยกมาเป็น opening balance และไม่ติดลบผิดปกติ
- `bargained_price = 0` ต้องคงเป็น 0
- ออเดอร์ที่แยกต้นทุนไม่ได้ต้องมี `cost_source='legacy_total'` + note
- ลูกค้าเบอร์ซ้ำถูก merge/flag

### 11.6 Cutover

1. ประกาศปิดรับออเดอร์ใน WP 1-2 ชั่วโมง
2. Backup WP + PostgreSQL + export รอบสุดท้าย
3. Import dry-run + reconcile
4. แก้ delta แล้ว import จริงรอบเดียว
5. สลับ URL/ประกาศใช้ Go + Next.js เป็นระบบหลัก; WP read-only
6. Rollback: snapshot ก่อน import + ขั้นตอนเปิด WP POS กลับ (ทดสอบก่อนวันจริง)

---

## 12. Testing & Quality Gates

### 12.1 Backend

- Unit: pricing, payment status, stock, state machine, money, CSV escaping
- Integration: `testcontainers-go` + PostgreSQL
  - สร้าง order -> ตรวจ totals/items/stock_movements/stock_qty/payments/audit
  - ยกเลิก order -> ตรวจการคืนสต็อก
  - บันทึกมัดจำ -> `payment_status=partial`, ยอดขายยังไม่ถูกนับ
  - report endpoint เทียบ fixture
  - migration dry-run + reconcile
- API contract tests: status code, error shape, pagination, auth, CSRF, CORS

### 12.2 Frontend

- Vitest + React Testing Library: form, table, money formatting, stores
- Playwright E2E: login -> customer -> product -> order -> payment -> receipt -> report

### 12.3 Quality gates

- Backend: `go test ./...`, `go vet ./...`, `staticcheck ./...`, `golangci-lint run`
- sqlc: `sqlc generate` ต้องไม่ diff
- Migration: `goose up` / `goose down` ผ่าน
- Frontend: `pnpm typecheck`, `pnpm lint`, `pnpm build`
- ไม่มี secret ใน repo

### 12.4 Performance targets

- Dashboard P95 < 300ms ที่ 100k orders
- POS search P95 < 150ms
- Order create P95 < 250ms (รวมตัดสต็อก + payment)
- Report เดือน P95 < 500ms (ใช้ `sales_daily`)

---

## 13. Roadmap

### Phase 0 - Foundation (2-3 วัน)

**Backend**

- scaffold `cmd/api`, config, logger, graceful shutdown
- PostgreSQL + pgx + goose + sqlc
- middleware: request id, CORS, auth, CSRF, recover
- auth: login/logout/me, session cookie, CSRF
- `GET /healthz`, `GET /readyz`

**Frontend**

- scaffold Next.js App Router + TypeScript strict
- Tailwind + shadcn/ui
- layout, login page, protected layout
- Zustand auth store + API client
- หน้า dashboard เปล่า + toast/error handling

**Acceptance**

- `goose up` ผ่าน, `sqlc generate` ผ่าน
- login จาก Next.js ได้, session cookie ทำงาน, protected route ทำงาน
- CORS ระหว่าง `localhost:3100` กับ `localhost:8080` ผ่าน
- `pnpm build` ผ่าน

### Phase 1 - Core Back-office (2 สัปดาห์)

- customers CRUD + search
- products CRUD + stock adjust + import
- POS สร้างออเดอร์ (server pricing, stock ตัดทันที, override + audit)
- payments: รับเต็ม/มัดจำ/แบ่งจ่าย
- orders list/detail/edit/status/cancel + restock
- receipt page + print
- audit log
- users/roles

**Acceptance**: สร้างออเดอร์จริงได้, ตัดสต็อกทันที, ยอดตรงสูตร canonical, override มี audit, พิมพ์ใบเสร็จได้

### Phase 2 - Reports + Notifications (1.5 สัปดาห์)

- dashboard + 8 report tabs
- `sales_daily` + drill-down
- cashflow (ยอดขายรับรู้ vs เงินรับจริง)
- CSV export
- Telegram new order + daily summary
- settings page

**Acceptance**: ตัวเลข dashboard/report ตรงกับ SQL, export เปิดใน Excel ได้, pending ไม่ถูกนับเป็นยอดขาย

### Phase 3 - Migration + Hardening (1.5 สัปดาห์)

- one-shot migration + reconciliation report
- products/orders import/export tools
- preorder admin (ถ้ายืนยัน)
- TOTP, rate limit, backup/restore
- security review

**Acceptance**: feature parity checklist ผ่าน, migrate ครบ, ตัวเลขตรง, security review ผ่าน

### Phase 4 - Optional

- preorder เต็มระบบ
- loyalty admin
- PDF receipt / e-tax
- partial refund/fees
- multi-warehouse
- mobile PWA

---

## 14. Deployment & Operations

### 14.1 Runtime

```text
Caddy/Nginx (TLS)
  /api/*  -> backend (Go, :8080)
  /*      -> frontend (Next.js, :3000)
  -> PostgreSQL 16

WordPress/WooCommerce ไม่อยู่ใน runtime; ใช้เฉพาะ one-shot migration
```

### 14.2 Docker Compose

- `db`: PostgreSQL + volume
- `api`: Go binary, non-root
- `web`: Next.js standalone build
- `caddy`: reverse proxy + TLS
- backup cron: `pg_dump` daily + retention 30 วัน

### 14.3 Environment

**Backend**

```text
APP_ENV=production
HTTP_ADDR=:8080
DATABASE_URL=postgres://...
SESSION_SECRET=...
CORS_ALLOWED_ORIGINS=https://dashboard.example.com
COOKIE_DOMAIN=
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
TZ=Asia/Bangkok
```

**Frontend**

```text
NEXT_PUBLIC_API_BASE_URL=/api/v1
NEXT_PUBLIC_APP_NAME=RAKA Dashboard
```

- secret ทั้งหมดอยู่ใน backend/env/secret manager
- ห้ามใส่ secret ใน `NEXT_PUBLIC_*`
- production แนะนำ same-origin ผ่าน Caddy; CORS ใช้เมื่อแยก origin

### 14.4 Observability

- JSON logs + request id
- `/healthz`, `/readyz`
- alert: DB down, order create error rate, stock ติดลบ, payment ไม่ตรง, outbox ค้าง
- ไม่ใช้ Prometheus ใน Phase 1

---

## 15. Decisions

| # | คำถาม | ตัวเลือก | ค่าแนะนำ |
|---|---|---|---|
| 1 | ฐานข้อมูล | PostgreSQL / MySQL 8 | **PostgreSQL** (ยืนยันแล้ว) |
| 2 | เชื่อมต่อ WooCommerce | ใช่ / ไม่ | **ไม่ - Standalone** (ยืนยันแล้ว) |
| 3 | สถาปัตยกรรม | Go API + Next.js / อื่น | **Go API + Next.js** (ยืนยันแล้ว) |
| 4 | Auth | cookie + CSRF + TOTP / JWT | **cookie + CSRF + TOTP** |
| 5 | Preorder admin | อยู่ใน Go / คงไว้ WP | **คงไว้ WP ก่อน** (Phase 3) |
| 6 | Loyalty admin | อยู่ใน Go / ไม่ | **ไม่** |
| 7 | Migration | one-shot / dual-run | **One-shot** (ยืนยันแล้ว) |
| 8 | ใบเสร็จ | frontend print / PDF | **frontend print ก่อน** |
| 9 | สต็อกติดลบ | ห้าม / อนุญาต owner | **ห้ามโดยค่าเริ่มต้น** |
| 10 | การรับชำระ | รับเต็ม / มัดจำ+แบ่งจ่าย | **มัดจำ+แบ่งจ่าย** (ยืนยันแล้ว) |
| 11 | ต้นทุนเก่าไม่ครบ | เดา / ยึดยอดรวมเดิม | **ยึดยอดรวมเดิม + note** (ยืนยันแล้ว) |
| 12 | Hosting | VPS เดียวกับ WP / แยก | แยก container ได้ |
| 13 | ผู้ใช้และสิทธิ์ | ใครเป็น owner/admin/manager/staff | รอรายชื่อ |
| 14 | ข้อมูลลูกค้า/PDPA | เก็บอะไรได้บ้าง, retention | รอกำหนด |
| 15 | ชื่อโดเมน | เช่น dashboard.raka-gadget.com | รอ |
| 16 | CORS origin | dev/prod | `http://localhost:3100` + prod domain |
| 17 | Frontend rendering | client-side / SSR | client-side ก่อน (Phase 0-1) |

> ข้อ 1, 2, 3, 7, 10, 11 ยืนยันแล้ว; ที่เหลือรอการตัดสินใจก่อน Phase 0

---

## 16. Definition of Done

- [ ] สร้างออเดอร์จาก POS ได้ โดย Go เป็นผู้คำนวณทั้งหมด
- [ ] ราคา/ต้นทุน override มีสิทธิ์ + reason + audit
- [ ] ต้นทุน snapshot ต่อบรรทัดและรายงานย้อนหลังไม่เปลี่ยน
- [ ] ตัดสต็อกใน PostgreSQL ทันที + `stock_movements` ครบ
- [ ] `pending` ไม่ถูกนับเป็นยอดขาย; มัดจำแสดงเป็นเงินรับจริง
- [ ] Payments รองรับมัดจำ/แบ่งจ่าย/คืนเงิน
- [ ] สูตรกำไรสูตรเดียว ใช้ทั้ง dashboard/report/CSV/Telegram
- [ ] Dashboard + 8 report tabs ครบใน Next.js
- [ ] Customer/Product/Order CRUD ครบ
- [ ] ใบเสร็จพิมพ์ได้และแสดงยอดคงค้าง
- [ ] CSV export ปลอดภัยจาก formula injection
- [ ] Role/permission ทำงานตาม matrix
- [ ] One-shot migration ครบและ reconcile ตัวเลขได้
- [ ] ออเดอร์ที่ต้นทุนรายชิ้นไม่ครบมี `cost_source='legacy_total'` + note
- [ ] Backup/restore ทดสอบแล้ว
- [ ] ไม่มี secret ใน repo
- [ ] CI ผ่าน (Go test/vet/lint, sqlc diff, goose up/down, frontend typecheck/lint/build)
- [ ] UAT กับผู้ใช้จริงผ่าน

---

## 17. ขั้นตอนถัดไป

1. สร้าง backend scaffold: chi, config, pgx, goose, sqlc, middleware
2. รัน `goose up` กับ PostgreSQL 16 และ `sqlc generate`
3. สร้าง frontend scaffold: Next.js, Tailwind, shadcn/ui, Zustand, API client
4. ทำ auth vertical slice: login -> session -> protected layout
5. ทำ POS vertical slice: customer -> product -> stock -> order -> payment -> receipt
6. ทำ reports + dashboard
7. เตรียม one-shot migration + reconciliation report
8. UAT หลัง Phase 1

---

## 18. พอร์ตข้อมูลจาก `sales_report_fb_chats.xlsx`

รายละเอียดเต็มอยู่ที่ [`docs/excel-to-db-port-plan.md`](docs/excel-to-db-port-plan.md)
และสัญญา API ที่ [`docs/api-contract.md`](docs/api-contract.md)

### 18.1 หลักการ

- **ทุกชีตเดินได้จากตารางเดียว**: ชีต `Dashboard`, `สรุปตามสินค้า`, `สรุปรายเดือน` เป็น **view**
  (`008_report_views.sql`) ไม่ใช่ตาราง เพื่อไม่ให้ยอดสรุปขัดกับออเดอร์
- **ชื่อแชท ≠ ชื่อลูกค้า**: `chat_threads.display_name` เก็บชื่อแชทดิบ (มี `(Order N)` ได้)
  ส่วน `customers.name` คือบุคคลจริงจากชีต CRM
- **เงื่อนไขเป็นตารางจริง**: `genders`, `price_grades`, `urgency_grades`, `talk_grades`,
  `customer_types`, `relationship_types`, `delivery_channels`, `payment_methods`,
  `sales_sources`, `disposition_types` — ผูก FK ทั้ง `customers` และ `orders`
- **Snapshot ณ วันขาย**: `orders.*_id` คือค่าตอนขาย, `customers.*_id` คือค่าปัจจุบัน
  (trigger `derive_customer_traits()` คัดลอกจากออเดอร์ล่าสุด เว้นแต่ค่าเหล่านั้นมาจากชีต CRM หรือแก้ด้วยมือ)
- **ทุกแถวตามกลับไปหาต้นทางได้**: `orders.import_id/source_sheet/source_row` และ
  `workbook_import_rows` ที่เก็บ payload เดิมแบบ append-only

### 18.2 กติกาเงินที่ใช้กับข้อมูลย้อนหลัง

| ค่าจากไฟล์ | เก็บที่ |
| --- | --- |
| ยอดสินค้าสุทธิ | `orders.bargained_total_satang` (= `items_subtotal_satang`) |
| ยอดโอนรวม | `payments.amount_satang` -> trigger -> `orders.paid_total_satang` |
| ต้นทุนจริง | `orders.cost_total_satang` (`cost_source='legacy_total'`) |
| ค่าส่ง / ค่าแมส / ค่ากลาง | `orders.fees_satang` |
| กำไรตามไฟล์ | `orders.legacy_profit_satang` (ค่าที่พิมพ์ไว้ ใช้กระทบยอด) |
| กำไรที่ระบบคำนวณ | `orders.profit_satang` (generated: ยอดขาย + ค่าส่งที่เก็บได้ - ต้นทุน - ค่าส่งจริง - ค่าธรรมเนียม) |
| ราคาตั้ง / กำไรตามราคาตั้ง | `orders.list_price_total_satang` / `orders.list_profit_satang` (มีเฉพาะ 13 แถว) |

กำไรตามไฟล์เป็นค่าที่กรอกมือ 12 จาก 217 แถวไม่ตรงกับสูตร (อีก 3 แถวไม่มีทั้งต้นทุนและกำไร จึงเทียบไม่ได้)
(`docs/excel-to-db-port-plan.md` §2) จึงเก็บไว้เป็น `legacy_profit_satang` และกระทบยอดกับคอลัมน์นั้น ไม่ใช่ `profit_satang`

### 18.3 ขั้นตอน import

```bash
cd backend
export DATABASE_URL="postgres://postgres:test@localhost:5433/raka?sslmode=disable"

go run ./cmd/migrate -command up
python imports/prepare_sales_workbook.py ../sales_report_fb_chats.xlsx --check     # ตรวจยอดจากไฟล์ ไม่ต้องต่อ DB
python imports/prepare_sales_workbook.py ../sales_report_fb_chats.xlsx --dry-run   # พิมพ์แผน ไม่เขียนอะไร
python imports/prepare_sales_workbook.py ../sales_report_fb_chats.xlsx \
  --importer imports/sales_workbook.sql \
  --output "$HOME/raka-import/sales_workbook.sql"   # เขียน SQL นอก repo (abort ถ้ายอดไม่ตรง)
psql "$DATABASE_URL" -f "$HOME/raka-import/sales_workbook.sql"
```

ตัวเลขที่ต้องได้หลัง import (`workbook_reconciliations` จะบันทึกให้):

| ชีต | เมตริก |
| --- | --- |
| สรุปยอดปิดการขาย | 217 ออเดอร์ · 230 ชิ้น · 35,225,099 · 35,881,299 · 27,467,738 · 7,609,062 (สตางค์) |
| โปรไฟล์ลูกค้า (CRM) | 163 คน |
| แชทที่ยกเลิกหรือสอบถาม | 15 แถวต้นทาง (แตกเป็น 25 แถวเมื่อแยกแถวที่รวม 9 คน) |
| สรุปตามสินค้า | 17 หมวด/แบรนด์ |
| สรุปรายเดือน | 12 เดือน |

### 18.4 สิ่งที่เพิ่มจากระบบเดิม

- หน้า `/customers/[id]`: การ์ด 360 (เงื่อนไข 7 ตัว + สถิติซื้อ + thread + ออเดอร์ + ประวัติที่ไม่ปิดการขาย) และแก้เงื่อนไขได้
- หน้า `/orders` และ `/orders/[id]`: แสดงชื่อแชทคู่กับชื่อลูกค้า, ช่องทางชำระ/จัดส่ง, tracking, ส่วนต่างกำไรตามไฟล์
- หน้า `/dispositions`: แชทที่ไม่ปิดการขาย พร้อมเหตุผล
- หน้า `/reports`: สรุปทุกชีตของ Excel จาก DB
- หน้า `/quality`: `v_data_quality` (ชื่อแชทไม่ผูก, สินค้าไม่ผูก, กำไรติดลบ, กำไรตามไฟล์ไม่ตรง, เงื่อนไขว่าง)
- `GET /workbook/reconciliations`: ผลกระทบยอดของ import ล่าสุด
