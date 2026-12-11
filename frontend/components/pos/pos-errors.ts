import { ApiError } from "@/lib/api/client";

import type { PosLineFieldErrors } from "@/components/pos/pos-types";

export type OrderFieldErrors = {
  /** Per-line errors keyed by the line index used in `items.<n>.<field>`. */
  rows: Record<number, PosLineFieldErrors>;
  /** Errors that do not belong to a line, still keyed by contract field name. */
  rest: Record<string, string>;
};

const lineFieldMap: Record<string, keyof PosLineFieldErrors> = {
  qty: "qty",
  unit_price_satang: "unit_price_satang",
  unit_cost_satang: "unit_cost_satang",
  notes: "notes",
};

export function orderFieldErrors(error: unknown): OrderFieldErrors {
  const rows: Record<number, PosLineFieldErrors> = {};
  const rest: Record<string, string> = {};

  if (!(error instanceof ApiError)) {
    return { rows, rest };
  }

  for (const [field, message] of Object.entries(error.fields ?? {})) {
    const match = /^items\.(\d+)\.([a-z_]+)$/.exec(field);
    if (match) {
      const index = Number(match[1]);
      const key = lineFieldMap[match[2]];
      if (key) {
        rows[index] = { ...(rows[index] ?? {}), [key]: message };
        continue;
      }
    }
    rest[field] = message;
  }

  return { rows, rest };
}

export function orderErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "invalid_field":
        return "ข้อมูลบางช่องไม่ถูกต้อง ตรวจสอบข้อความใต้ช่องที่ระบุ";
      case "customer_not_found":
        return "ไม่พบลูกค้ารายนี้ในระบบ กรุณาเลือกใหม่";
      case "product_not_found":
        return error.message;
      case "not_found":
        return `ยังไม่พบ POST /api/v1/orders ในเซิร์ฟเวอร์ที่รันอยู่ (404) — ${error.message}`;
      case "method_not_allowed":
        return "เซิร์ฟเวอร์ที่รันอยู่ยังไม่เปิด POST /orders (405) กรุณารอ API เวอร์ชันใหม่";
      case "csrf_failed":
        return "เซสชันความปลอดภัยหมดอายุ กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง";
      default:
        return error.message;
    }
  }

  return error instanceof Error ? error.message : fallback;
}

export function isMissingReference(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === "customer_not_found" || error.code === "product_not_found")
  );
}

/** True while the running API has no working POST /orders yet. */
export function isOrderEndpointMissing(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 404 || error.status === 405 || error.status === 501)
  );
}