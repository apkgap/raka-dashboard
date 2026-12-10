import { ApiError } from "@/lib/api/client";

export function productFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) {
    return {};
  }

  const fields = { ...(error.fields ?? {}) };
  if (error.code === "sku_taken" && !fields.sku) {
    fields.sku = "SKU นี้ถูกใช้กับสินค้าอื่นแล้ว";
  }
  return fields;
}

export function productErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "invalid_field":
        return "ข้อมูลบางช่องไม่ถูกต้อง ดูข้อความใต้ช่องที่ระบุ";
      case "sku_taken":
        return "SKU ซ้ำกับสินค้าอื่น";
      case "product_not_found":
        return "ไม่พบสินค้านี้ในระบบ";
      case "insufficient_stock":
        return "สต็อกไม่พอสำหรับการตัดออก และสินค้านี้ไม่เปิดให้ขายเกินสต็อก";
      default:
        return error.message;
    }
  }

  return error instanceof Error ? error.message : fallback;
}