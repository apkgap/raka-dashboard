"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { RiMenuLine, RiSideBarLine, RiSparkling2Line } from "@remixicon/react";

import { useAuthStore } from "@/stores/auth";
import { AssistantPanel } from "@/components/assistant/assistant-panel";
import { AccountMenu } from "@/components/layout/account-menu";
import { NotificationBell } from "@/components/layout/notification-bell";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { cn } from "@/lib/utils";
import { useSidebar } from "@/components/layout/sidebar-context";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

const titles: Record<string, string> = {
  "/": "ภาพรวม",
  "/orders": "ออเดอร์",
  "/orders/all": "ออเดอร์รวม",
  "/orders/new": "สร้างออเดอร์ (POS)",
  "/assistant": "ผู้ช่วย AI",
  "/account": "บัญชีและข้อมูลส่วนตัว",
  "/customers": "ลูกค้า",
  "/customers/membership": "ประเมินสมาชิกลูกค้า",
  "/products": "สินค้า",
  "/calendar": "ปฏิทินวันหยุด",
  "/products/new": "เพิ่มสินค้าใหม่",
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
  const { collapsed, toggleCollapsed, mobileOpen, setMobileOpen } = useSidebar();
  const user = useAuthStore((state) => state.user);
  const title = titleFor(pathname);

  return (
    <header
      id="layout-site-header-header-1"
      data-testid="layout-site-header-header-1"
      className="sticky top-0 z-30 flex h-14 shrink-0 transform-gpu items-center gap-2 border-b bg-card px-2 [will-change:transform] sm:gap-4 sm:px-4 md:px-6 lg:h-16"
    >
      <Button
        id="layout-site-header-Button-1"
        data-testid="layout-site-header-Button-1"
        variant="ghost"
        size="icon"
        className="size-10 shrink-0 rounded-lg focus-visible:outline focus-visible:outline-ring lg:hidden"
        onClick={() => setMobileOpen(true)}
        aria-label="เปิดเมนู"
        aria-expanded={mobileOpen}
        aria-haspopup="dialog"
      >
        <RiMenuLine
          id="layout-site-header-RiMenuLine-1"
          data-testid="layout-site-header-RiMenuLine-1"
          className="!size-5"
          aria-hidden="true"
        />
      </Button>
      <Button
        id="layout-site-header-Button-2"
        data-testid="layout-site-header-Button-2"
        variant="ghost"
        size="icon"
        className="hidden shrink-0 rounded-lg bg-muted/60 focus-visible:outline focus-visible:outline-ring lg:inline-flex"
        onClick={toggleCollapsed}
        aria-expanded={!collapsed}
        aria-label={collapsed ? "ขยายเมนู" : "ย่อเมนู"}
      >
        <RiSideBarLine
          id="layout-site-header-RiSideBarLine-1"
          data-testid="layout-site-header-RiSideBarLine-1"
          aria-hidden="true"
          className={cn("!size-[18px] transition-transform", collapsed && "rotate-180")}
        />
      </Button>
      <h1
        id="layout-site-header-h1-1"
        data-testid="layout-site-header-h1-1"
        className="min-w-0 truncate text-base font-semibold md:text-lg"
        title={title}
      >
        {title}
      </h1>
      <div
        id="layout-site-header-div-1"
        data-testid="layout-site-header-div-1"
        className="ml-auto flex shrink-0 items-center gap-1 sm:gap-3"
      >
        {user && ["owner", "admin", "manager"].includes(user.role) && (
          <>
            <NotificationBell />
            <HeaderAssistantDrawer />
          </>
        )}
        <ThemeToggle />
        {user && <AccountMenu key={user.id} user={user} />}
      </div>
    </header>
  );
}

function HeaderAssistantDrawer() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        id="header-assistant-trigger"
        type="button"
        variant="ghost"
        size="icon"
        aria-label="เปิดผู้ช่วย AI"
        onClick={() => setOpen(true)}
        className="shrink-0 rounded-lg text-muted-foreground hover:bg-muted/70 hover:text-foreground"
      >
        <RiSparkling2Line id="header-assistant-icon" className="!size-[18px]" aria-hidden="true" />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          id="header-assistant-drawer"
          side="right"
          className="flex w-full flex-col p-0 sm:max-w-lg"
        >
          <SheetTitle className="sr-only">ผู้ช่วย AI</SheetTitle>
          <AssistantPanel compact />
        </SheetContent>
      </Sheet>
    </>
  );
}
