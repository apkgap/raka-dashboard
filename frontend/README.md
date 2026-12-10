# RAKA Dashboard Frontend

Next.js App Router + TypeScript สำหรับหลังบ้าน RAKA GADGET (Standalone, ไม่เชื่อม WooCommerce)

## Stack

- Next.js (App Router)
- TypeScript strict
- Tailwind CSS
- shadcn/ui
- Zustand
- Apache ECharts 5
- react-hook-form + zod

## Environment

```text
NEXT_PUBLIC_API_BASE_URL=/api/v1
NEXT_PUBLIC_APP_NAME=RAKA Dashboard
```

- dev แยก origin: `NEXT_PUBLIC_API_BASE_URL=http://localhost:8080/api/v1`
- dev server รันที่ `http://localhost:3100` (กัน port 3000 ชนกับโปรเจกต์อื่น)
- prod แนะนำ same-origin ผ่าน reverse proxy: `/api/*` -> Go API

## Phase 0

- scaffold app router + layout
- login page + auth store
- protected layout
- API client (cookie + CSRF)
- shadcn/ui base components
- empty dashboard + error/toast handling

## Commands

```bash
npm install
npm run dev
npm run typecheck
npm run lint
npm run build
```