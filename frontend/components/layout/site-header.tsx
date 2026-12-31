"use client";

import { usePathname, useRouter } from "next/navigation";
import { RiLogoutBoxRLine, RiMenuLine, RiSideBarLine } from "@remixicon/react";

import { ROLE_LABELS } from "@/components/settings/role-labels";
import { useAuthStore } from "@/stores/auth";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { cn } from "@/lib/utils";
import { useSidebar } from "@/components/layout/sidebar-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const titles: Record<string, string> = {
  "/": "ภาพรวม",
  "/orders": "ออเดอร์",
  "/orders/all": "ออเดอร์รวม",
  "/orders/new": "สร้างออเดอร์ (POS)",
  "/customers": "ลูกค้า",
  "/customers/membership": "ประเมินสมาชิกลูกค้า",
  "/products": "สินค้า",
  "/payments": "รับชำระ",
  "/dispositions": "แชทที่ไม่ปิดการขาย",
  "/reports": "รายงาน",
  "/quality": "คุณภาพข้อมูล",
  "/workbook": "ข้อมูลย้อนหลัง",
  "/exports": "ส่งออกข้อมูล",
  "/settings": "ตั้งค่า",
  "/tools": "เครื่องมือ",
};

function titleFor(pathname: string): string {
  if (titles[pathname]) {
    return titles[pathname];
  }
  if (pathname.startsWith("/orders/")) {
    return "รายละเอียดออเดอร์";
  }
  if (pathname.startsWith("/customers/")) {
    return "รายละเอียดลูกค้า";
  }
  if (pathname.startsWith("/products/")) {
    return "รายละเอียดสินค้า";
  }
  if (pathname.startsWith("/reports")) {
    return "รายงาน";
  }
  return "RAKA Dashboard";
}

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { collapsed, toggleCollapsed, setMobileOpen } = useSidebar();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  return (
    <header id="layout-site-header-header-1" data-testid="layout-site-header-header-1" className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b bg-background px-4 transform-gpu [will-change:transform] md:px-6">
      <Button data-testid="layout-site-header-Button-1" id="layout-site-header-Button-1"
        variant="ghost"
        size="icon"
        className="lg:hidden"
        onClick={() => setMobileOpen(true)}
        aria-label="เปิดเมนู"
      >
        <RiMenuLine data-testid="layout-site-header-RiMenuLine-1" id="layout-site-header-RiMenuLine-1" className="h-4 w-4" />
      </Button>

      <Button data-testid="layout-site-header-Button-2" id="layout-site-header-Button-2"
        variant="ghost"
        size="icon"
        className="hidden lg:inline-flex"
        onClick={toggleCollapsed}
        aria-label={collapsed ? "ขยายเมนู" : "ย่อเมนู"}
      >
        <RiSideBarLine data-testid="layout-site-header-RiSideBarLine-1" id="layout-site-header-RiSideBarLine-1"
          className={cn("h-4 w-4 transition-transform", collapsed && "rotate-180")}
        />
      </Button>

      <h1 id="layout-site-header-h1-1" data-testid="layout-site-header-h1-1" className="min-w-0 truncate text-sm font-semibold md:text-base">
        {titleFor(pathname)}
      </h1>

      <div id="layout-site-header-div-1" data-testid="layout-site-header-div-1" className="ml-auto flex shrink-0 items-center gap-2">
        {user && (
          <>
            <span id="layout-site-header-span-1" data-testid="layout-site-header-span-1" className="hidden text-xs text-muted-foreground sm:inline">
              {user.email}
            </span>
            <Badge data-testid="layout-site-header-Badge-1" id="layout-site-header-Badge-1" className="layout-site-header-Badge-1" variant="outline">{ROLE_LABELS[user.role] ?? user.role}</Badge>
          </>
        )}
        <ThemeToggle />
        <Button data-testid="layout-site-header-Button-3" id="layout-site-header-Button-3" className="layout-site-header-Button-3"
          variant="ghost"
          size="icon"
          onClick={handleLogout}
          aria-label="ออกจากระบบ"
          title="ออกจากระบบ"
        >
          <RiLogoutBoxRLine data-testid="layout-site-header-RiLogoutBoxRLine-1" id="layout-site-header-RiLogoutBoxRLine-1" className="h-4 w-4" />
        </Button>
      </div>
    </header>
  );
}