# CRUSH.md — ข้อตกลงถาวรของโปรเจกต์นี้

ไฟล์นี้ถูกอ่านทุก session เก็บเฉพาะสิ่งที่ "เคยบอกแล้ว" และไม่ควรถามซ้ำ

## กติกาที่ตกลงไว้แล้ว

- **ห้ามเปลี่ยนรหัสผู้ใช้ระบบ** — `owner@example.com` + รหัสผ่านจริงเก็บในตัวแปรสภาพแวดล้อม (`DATABASE_URL` อ่านที่ `backend/internal/config/config.go`) — ห้ามใส่รหัสลงไฟล์ใน repo
  ตัวอย่างตัวแปรอยู่ที่ `backend/.env.example` และ `frontend/.env.example` เท่านั้น (ไม่มี `.env.example` ที่ root)
  (pgAdmin เป็นอีกชุดแยกกัน อย่าสับสน)
- **ห้าม reset/drop ฐานข้อมูล** โดยไม่ถามก่อน เพราะข้อมูล import มาจาก Excel แล้ว
- **ห้ามใช้ `git checkout -- <path>` / `git restore` ทับไฟล์ที่ผู้ใช้กำลังแก้** (งานที่ยังไม่ commit จะหาย) — ถ้าต้องย้อนโค้ดที่ผมแก้เอง ให้ย้อนเฉพาะไฟล์ที่ผมแก้ และตรวจ `git status` ก่อนทุกครั้ง
- **ห้ามแตะ/เขียนทับไฟล์ที่ผู้ใช้แก้เองโดยไม่ขอ** — งานที่ผู้ใช้แก้ (เช่น สี ขนาด ระยะห่าง) เป็นสิทธิ์ของผู้ใช้ ให้ทำแค่ที่ผู้ใช้สั่งชัดเจน
- **หลังผู้ใช้แก้ไฟล์ ให้เตือน "commit + push" ทันที** (`git add -A && python scripts/check_no_secrets.py && git commit && git push`) ห้าม `git pull`/`checkout`/`restore` ลงมาทับงานในworking tree
- **ห้าม restart/touch dev server (port 3100) โดยไม่บอก** — ทุกครั้งที่ restart หรือลบ `.next-dev` แท็บที่เปิดอยู่จะขาด HMR ต้องให้ผู้ใช้ hard reload 1 ครั้ง; ถ้าจำเป็นให้ restart ให้แจ้งก่อน/หลังทุกครั้ง
- ตอบเป็นภาษาไทย; โค้ด/identifier เป็นภาษาอังกฤษ
- **commit + push ทุกครั้งที่งานเสร็จ** (หลัง gate ผ่าน): `git add -A && python scripts/check_no_secrets.py && git commit && git push`
- **ห้าม push ข้อมูลส่วนตัวหรือ SQL ที่มีข้อมูลลูกค้าขึ้น GitHub** — ตรวจด้วย `python scripts/check_no_secrets.py` ก่อน commit ทุกครั้ง
- โฟลเดอร์ source: ไม่มี `src/` — frontend อยู่ที่ `frontend/{app,components,lib,hooks,stores,types}`,
  backend ที่ `backend/internal`
- เงินทั้งหมดเป็น **satang (BIGINT)** ไม่ใช่ float; เวลาเป็น `timestamptz` เขต `Asia/Bangkok`
- **ทุก element ที่ลง DOM ต้องมี custom `id` + `data-testid` + `className` ห้ามหลุด** — ใช้ `cd frontend && npx node scripts/add-element-ids.mjs` เติมให้ทั้งโปรเจกต์
  id ต้องไม่ซ้ำทั้งหน้า: element ที่อยู่ใน `.map()` ใช้ `id={`<ชื่อ>-${แถว.id}`}` ไม่ใช่ค่าคงที่; ห้ามใช้ id เดิมซ้ำในไฟล์เดียว (ถ้าซ้ำให้เปลี่ยนตัวท้าย)
  component ที่ส่ง prop ลง DOM ตรง ๆ (`Link`, `Table*`, `Badge`, `GradeBadge` ฯลฯ) ต้องมี id/class/testid เช่นกัน

## สภาพแวดล้อมที่ใช้จริง

| อะไร | ค่า |
| --- | --- |
| DB | container `raka-pg` → `postgres://postgres:<password>@localhost:5433/raka?sslmode=disable` (รหัสอยู่ใน container env) |
| pgAdmin | http://localhost:5051 · อีเมล/รหัสดูจาก container env (`docker inspect raka-pgadmin`) · server ต้องชี้ `host.docker.internal:5433` |
| Backend | `cd backend` + `DATABASE_URL=... HTTP_ADDR=:8080 CORS_ALLOWED_ORIGINS=http://localhost:3100 go run ./cmd/api` |
| Frontend | `cd frontend` + `npm run dev` → http://localhost:3100 (ต้องมี backend ที่ 8080) |
| Migrations | `cd backend` + `go run ./cmd/migrate -command up` (goose, 001–013) |
| Import | `cd backend && python imports/prepare_sales_workbook.py ../sales_report_fb_chats.xlsx --check` ก่อนเขียนจริง |

## สถานะงานที่ค้าง/เคยแจ้ง

- ระบบสินค้า (`/products`) ใช้งานได้แล้ว: list/detail/create/edit + ปรับสต็อก
  (สินค้า active ทุกตัวมี SKU แล้ว แต่ `cost_satang` ยังเป็น 0 ต้องเติมภายหลัง)
- Audit โค้ดซ้ำเสร็จแล้วที่ `docs/duplication-audit.md` (15 findings) — ยังไม่ได้ refactor
- แผนพอร์ต Excel: `docs/excel-to-db-port-plan.md` · API contract: `docs/api-contract.md`

## Quality gates ที่ต้องผ่านก่อนบอกว่าเสร็จ

```
cd backend  && go build ./... && go vet ./... && go test ./...
cd frontend && npx tsc --noEmit && npx next lint && npx next build
```

## วินัยการตอบ (บังคับ)

- **ห้ามพ่นข้อมูลระบบออกมาทั้งหมด** — ไม่ paste JSON payload ยาว, log, รายชื่อไฟล์, หรือเนื้อไฟล์เต็ม ให้สรุปเป็นตัวเลข/ตารางสั้น
- ตอบไม่เกิน 4 บรรทัดเป็นค่าเริ่มต้น; เกินได้เฉพาะเมื่อขอรายละเอียดหรืองานใหญ่
- หลักฐานให้ยกเป็น `path:line` หรือตัวเลข 1-2 ค่า ไม่ต้องยกทั้ง response
- ข้อมูลยาว (ผล scan, diff, SQL) ให้เขียนลงไฟล์ใน `%TEMP%` หรือ `docs/` แล้วบอก path แทนการพิมพ์
- ถ้าต้องรายงานหลายจุด ให้เป็นตาราง 1 บรรทัดต่อจุด ไม่ใช่ย่อหน้าอธิบาย
