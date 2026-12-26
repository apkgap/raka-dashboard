import { RiBarChart2Line, RiHistoryLine, RiDashboardLine, RiChatOffLine, RiInboxLine, RiAddCircleLine, RiQrCodeLine, RiSettings3Line, RiShieldCheckLine, RiShoppingCartLine, RiGroupLine, RiWalletLine, RiWrenchLine } from "@remixicon/react";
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
    roles: ["owner", "admin", "manager", "viewer"],
  },
  {
    title: "สร้างออเดอร์ (POS)",
    href: "/orders/new",
    icon: RiAddCircleLine,
  },
  {
    title: "สร้าง QR รับเงิน",
    href: "/qr",
    icon: RiQrCodeLine,
  },
  {
    title: "ออเดอร์",
    href: "/orders",
    icon: RiShoppingCartLine,
    children: [
      { title: "ตามช่วงวันที่", href: "/orders" },
      { title: "ออเดอร์รวม", href: "/orders/all" },
    ],
  },
  {
    title: "ลูกค้า",
    href: "/customers",
    icon: RiGroupLine,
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
  },
  {
    title: "รับชำระ",
    href: "/payments",
    icon: RiWalletLine,
    roles: ["owner", "admin", "manager", "viewer"],
  },
  {
    title: "แชทที่ไม่ปิดการขาย",
    href: "/dispositions",
    icon: RiChatOffLine,
    roles: ["owner", "admin", "manager", "viewer"],
  },
  {
    title: "รายงาน",
    href: "/reports/overview",
    icon: RiBarChart2Line,
    roles: ["owner", "admin", "manager", "viewer"],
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
    roles: ["owner", "admin", "manager", "viewer"],
  },
  {
    title: "ข้อมูลย้อนหลัง",
    href: "/workbook",
    icon: RiHistoryLine,
    roles: ["owner", "admin", "manager", "viewer"],
  },
  {
    title: "ตั้งค่า",
    href: "/settings",
    icon: RiSettings3Line,
    roles: ["owner", "admin"],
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