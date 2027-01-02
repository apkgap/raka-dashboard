import { RiCalendar2Line, RiBarChart2Line, RiDownload2Line, RiHistoryLine, RiDashboardLine, RiChatOffLine, RiInboxLine, RiAddCircleLine, RiQrCodeLine, RiSettings3Line, RiShieldCheckLine, RiShoppingCartLine, RiSparkling2Line, RiGroupLine, RiWalletLine, RiWrenchLine } from "@remixicon/react";
import type { RemixiconComponentType } from "@remixicon/react";

import type { Role } from "@/types/api";

export type NavChild = {
  title: string;
  href: string;
};

export type NavItem = {
  title: string;
  href: string;
  icon: RemixiconComponentType;
  roles?: Role[];
  children?: NavChild[];
};

export const navItems: NavItem[] = [
  {
    title: "ภาพรวม",
    href: "/",
    icon: RiDashboardLine,
    roles: ["owner", "admin", "manager"],
  },
  {
    title: "สร้างออเดอร์ (POS)",
    href: "/orders/new",
    icon: RiAddCircleLine,
    roles: ["owner", "admin", "manager"],
  },
  {
    title: "ผู้ช่วย AI",
    href: "/assistant",
    icon: RiSparkling2Line,
    roles: ["owner", "admin", "manager"],
  },
  {
    title: "สร้าง QR รับเงิน",
    href: "/qr",
    icon: RiQrCodeLine,
    roles: ["owner", "admin", "manager", "staff"],
  },
  {
    title: "ออเดอร์",
    href: "/orders",
    icon: RiShoppingCartLine,
    roles: ["owner", "admin", "manager"],
    children: [
      { title: "ตามช่วงวันที่", href: "/orders" },
      { title: "ออเดอร์รวม", href: "/orders/all" },
    ],
  },
  {
    title: "ลูกค้า",
    href: "/customers",
    icon: RiGroupLine,
    roles: ["owner", "admin", "manager"],
    children: [
      { title: "รายชื่อลูกค้า", href: "/customers" },
      { title: "ประเมินสมาชิก", href: "/customers/membership" },
    ],
  },
  {
    title: "สินค้า",
    href: "/products",
    icon: RiInboxLine,
    roles: ["owner", "admin", "manager", "viewer"],
    children: [
      { title: "รายการสินค้า", href: "/products" },
      { title: "เพิ่มสินค้า", href: "/products/new" },
    ],
  },
  {
    title: "ปฏิทินวันหยุด",
    href: "/calendar",
    icon: RiCalendar2Line,
    roles: ["owner", "admin", "manager", "viewer"],
  },
  {
    title: "รับชำระ",
    href: "/payments",
    icon: RiWalletLine,
    roles: ["owner", "admin", "manager"],
  },
  {
    title: "แชทที่ไม่ปิดการขาย",
    href: "/dispositions",
    icon: RiChatOffLine,
    roles: ["owner", "admin", "manager"],
  },
  {
    title: "รายงาน",
    href: "/reports/overview",
    icon: RiBarChart2Line,
    roles: ["owner", "admin", "manager"],
    children: [
      { title: "ภาพรวม", href: "/reports/overview" },
      { title: "ยอดขายและเวลา", href: "/reports/sales" },
      { title: "สินค้า", href: "/reports/products" },
      { title: "ลูกค้า", href: "/reports/customers" },
      { title: "ช่องทางและจัดส่ง", href: "/reports/channels" },
    ],
  },
  {
    title: "คุณภาพข้อมูล",
    href: "/quality",
    icon: RiShieldCheckLine,
    roles: ["owner", "admin", "manager"],
  },
  {
    title: "ข้อมูลย้อนหลัง",
    href: "/workbook",
    icon: RiHistoryLine,
    roles: ["owner", "admin", "manager"],
  },
  {
    title: "ส่งออกข้อมูล",
    href: "/exports",
    icon: RiDownload2Line,
    roles: ["owner", "admin", "manager"],
  },
  {
    title: "ตั้งค่า",
    href: "/settings",
    icon: RiSettings3Line,
    roles: ["owner", "admin"],
    children: [
      { title: "รับชำระเงิน", href: "/settings?tab=payment" },
      { title: "บัญชีและสิทธิ์", href: "/settings?tab=account" },
      { title: "ผู้ช่วย AI", href: "/settings?tab=assistant" },
      { title: "Telegram", href: "/settings?tab=telegram" },
      { title: "LINE", href: "/settings?tab=line" },
      { title: "การรับประกัน", href: "/settings?tab=warranty" },
      { title: "เงื่อนไขลูกค้า", href: "/settings?tab=conditions" },
      { title: "คุณภาพข้อมูล", href: "/settings?tab=quality" },
    ],
  },
  {
    title: "เครื่องมือ",
    href: "/tools",
    icon: RiWrenchLine,
    roles: ["owner", "admin"],
  },
];

export function filterNavItems(role: Role | undefined): NavItem[] {
  if (!role) {
    return [];
  }
  return navItems.filter((item) => !item.roles || item.roles.includes(role));
}