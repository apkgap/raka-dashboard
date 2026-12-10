import { ApiError } from "@/lib/api/client";

export function customerFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) {
    return {};
  }

  return { ...(error.fields ?? {}) };
}

export function customerErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "invalid_field":
        return "ข้อมูลบางช่องไม่ถูกต้อง ดูข้อความใต้ช่องที่ระบุ";
      case "meta_field_required":
        return "ยังกรอกข้อมูลเพิ่มเติมที่จำเป็นไม่ครบ";
      case "customer_not_found":
        return "ไม่พบลูกค้ารายนี้ อาจถูกลบหรือถูกรวมไปแล้ว";
      case "customer_has_orders":
        return "ลูกค้ารายนี้มีประวัติออเดอร์อยู่ จึงลบไม่ได้";
      case "method_not_allowed":
        return "ระบบหลังบ้านยังไม่เปิดให้บันทึกข้อมูลลูกค้า ลองใหม่ภายหลัง";
      default:
        return error.message;
    }
  }

  return error instanceof Error ? error.message : fallback;
}

export function deleteCustomerErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "customer_has_orders":
        return "ลบลูกค้ารายนี้ไม่ได้ เพราะมีประวัติออเดอร์อยู่ในระบบ ประวัติการขายต้องมีเจ้าของเสมอ ถ้าต้องการซ่อนรายการนี้ให้รวมลูกค้าเข้ากับรายการอื่นแทน";
      case "customer_not_found":
        return "ไม่พบลูกค้ารายนี้ อาจถูกลบไปแล้ว";
      case "method_not_allowed":
        return "ระบบหลังบ้านยังไม่เปิดให้ลบลูกค้า ลองใหม่ภายหลัง";
      default:
        return error.message;
    }
  }
  return error instanceof Error ? error.message : "ลบลูกค้าไม่สำเร็จ";
}