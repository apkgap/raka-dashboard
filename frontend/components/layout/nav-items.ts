import {
  BarChart3,
  History,
  LayoutDashboard,
  MessageSquareOff,
  Package,
  PlusCircle,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import type { Role } from "@/types/api";

export type NavChild = {
  title: string;
  href: string;
};

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  roles?: Role[];
  children?: NavChild[];
};

export const navItems: NavItem[] = [
  {
    title: "ภาพรวม",
    href: "/",
    icon: LayoutDashboard,
    roles: ["owner", "admin", "manager", "viewer"],
  },
  {
    title: "สร้างออเดอร์ (POS)",
    href: "/orders/new",
    icon: PlusCircle,
  },
  {
    title: "ออเดอร์",
    href: "/orders",
    icon: ShoppingCart,
    children: [
      { title: "ตามช่วงวันที่", href: "/orders" },
      { title: "ออเดอร์รวม", href: "/orders/all" },
    ],
  },
  {
    title: "ลูกค้า",
    href: "/customers",
    icon: Users,
  },
  {
    title: "สินค้า",
    href: "/products",
    icon: Package,
    roles: ["owner", "admin", "manager", "viewer"],
  },
  {
    title: "รับชำระ",
    href: "/payments",
    icon: Wallet,
    roles: ["owner", "admin", "manager", "viewer"],
  },
  {
    title: "แชทที่ไม่ปิดการขาย",
    href: "/dispositions",
    icon: MessageSquareOff,
    roles: ["owner", "admin", "manager", "viewer"],
  },
  {
    title: "รายงาน",
    href: "/reports/overview",
    icon: BarChart3,
    roles: ["owner", "admin", "manager", "viewer"],
    children: [
      { title: "ภาพรวม", href: "/reports/overview" },
      { title: "ยอดขาย", href: "/reports/sales" },
      { title: "ช่องทาง", href: "/reports/channels" },
      { title: "เงื่อนไขลูกค้า", href: "/reports/conditions" },
      { title: "ลูกค้า", href: "/reports/customers" },
      { title: "สินค้า", href: "/reports/products" },
      { title: "เวลา", href: "/reports/time" },
    ],
  },
  {
    title: "คุณภาพข้อมูล",
    href: "/quality",
    icon: ShieldCheck,
    roles: ["owner", "admin", "manager", "viewer"],
  },
  {
    title: "ข้อมูลย้อนหลัง",
    href: "/workbook",
    icon: History,
    roles: ["owner", "admin", "manager", "viewer"],
  },
  {
    title: "ตั้งค่า",
    href: "/settings",
    icon: Settings,
    roles: ["owner", "admin"],
  },
  {
    title: "เครื่องมือ",
    href: "/tools",
    icon: Wrench,
    roles: ["owner", "admin"],
  },
];

export function filterNavItems(role: Role | undefined): NavItem[] {
  if (!role) {
    return [];
  }
  return navItems.filter((item) => !item.roles || item.roles.includes(role));
}