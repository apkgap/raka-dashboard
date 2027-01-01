import { ApiError } from "@/lib/api/client";

type ErrorInfo = {
  title: string;
  detail: string;
  art: "map" | "lock" | "clock" | "gears" | "sand" | "plug";
  action: "home" | "login" | "retry";
};
export const errorPages: Record<string, ErrorInfo> = {
  400: {
    title: "คำขอไม่ถูกต้อง",
    detail: "ตรวจสอบข้อมูลที่กรอกแล้วลองอีกครั้ง",
    art: "map",
    action: "home",
  },
  401: {
    title: "กรุณาเข้าสู่ระบบ",
    detail: "เข้าสู่ระบบอีกครั้งเพื่อใช้งานต่อ",
    art: "lock",
    action: "login",
  },
  403: {
    title: "ไม่มีสิทธิ์เข้าถึง",
    detail: "บัญชีนี้ยังไม่มีสิทธิ์เปิดหน้านี้",
    art: "lock",
    action: "home",
  },
  404: {
    title: "ไม่พบหน้านี้",
    detail: "ลิงก์อาจเปลี่ยนไป หรือหน้านี้ถูกลบแล้ว",
    art: "map",
    action: "home",
  },
  405: {
    title: "ไม่รองรับคำขอนี้",
    detail: "เปิดรายการจากเมนูหลักอีกครั้ง",
    art: "plug",
    action: "home",
  },
  408: {
    title: "คำขอหมดเวลา",
    detail: "ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง",
    art: "sand",
    action: "retry",
  },
  409: {
    title: "ข้อมูลมีการเปลี่ยนแปลง",
    detail: "โหลดข้อมูลล่าสุดก่อนทำรายการต่อ",
    art: "gears",
    action: "retry",
  },
  410: {
    title: "หน้านี้ถูกลบแล้ว",
    detail: "กลับไปค้นหารายการอื่นจากหน้าหลัก",
    art: "map",
    action: "home",
  },
  413: {
    title: "ข้อมูลมีขนาดใหญ่เกินไป",
    detail: "ลดขนาดไฟล์ก่อนส่งอีกครั้ง",
    art: "map",
    action: "home",
  },
  415: {
    title: "ไม่รองรับไฟล์ชนิดนี้",
    detail: "เลือกไฟล์ในรูปแบบที่ระบบรองรับ",
    art: "plug",
    action: "home",
  },
  422: {
    title: "ข้อมูลไม่ถูกต้อง",
    detail: "ตรวจสอบข้อมูลให้ครบถ้วนก่อนทำรายการ",
    art: "map",
    action: "home",
  },
  429: {
    title: "คำขอถี่เกินไป",
    detail: "รอสักครู่แล้วลองอีกครั้ง",
    art: "sand",
    action: "retry",
  },
  500: {
    title: "ระบบขัดข้อง",
    detail: "เกิดข้อผิดพลาดระหว่างทำงาน ลองเปิดหน้านี้อีกครั้ง",
    art: "clock",
    action: "retry",
  },
  501: {
    title: "ยังไม่รองรับการทำงานนี้",
    detail: "ฟังก์ชันนี้ยังไม่พร้อมให้บริการ",
    art: "gears",
    action: "home",
  },
  502: {
    title: "เชื่อมต่อระบบไม่ได้",
    detail: "เซิร์ฟเวอร์ตอบกลับไม่สมบูรณ์ ลองอีกครั้งในอีกสักครู่",
    art: "plug",
    action: "retry",
  },
  503: {
    title: "ระบบไม่พร้อมให้บริการ",
    detail: "ระบบอาจกำลังปรับปรุง กรุณาลองอีกครั้งในอีกสักครู่",
    art: "gears",
    action: "retry",
  },
  504: {
    title: "หมดเวลารอ",
    detail: "เซิร์ฟเวอร์ใช้เวลาตอบกลับนานเกินไป",
    art: "sand",
    action: "retry",
  },
  505: {
    title: "ไม่รองรับ HTTP เวอร์ชันนี้",
    detail: "ลองเปิดหน้าหลักด้วยเบราว์เซอร์เวอร์ชันล่าสุด",
    art: "plug",
    action: "home",
  },
  offline: {
    title: "ไม่มีการเชื่อมต่อ",
    detail: "ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง",
    art: "plug",
    action: "retry",
  },
  network: {
    title: "เชื่อมต่อระบบไม่ได้",
    detail: "ตรวจสอบเครือข่ายแล้วลองอีกครั้ง",
    art: "plug",
    action: "retry",
  },
  unknown: {
    title: "โหลดข้อมูลไม่สำเร็จ",
    detail: "กรุณาลองอีกครั้ง",
    art: "gears",
    action: "retry",
  },
};

export function errorCode(error: unknown) {
  if (error instanceof ApiError) return String(error.status);
  if (typeof navigator !== "undefined" && !navigator.onLine) return "offline";
  if (
    error instanceof TypeError &&
    /fetch|network|load failed/i.test(error.message)
  )
    return "network";
  return "unknown";
}
