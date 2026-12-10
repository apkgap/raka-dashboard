"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PlusCircle } from "lucide-react";

import { useAuthStore } from "@/stores/auth";
import { cn } from "@/lib/utils";
import { filterNavItems } from "@/components/layout/nav-items";
import { useSidebar } from "@/components/layout/sidebar-context";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";

function isActive(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const role = useAuthStore((state) => state.user?.role);
  const items = filterNavItems(role);

  return (
    <nav id="layout-app-sidebar-nav-1" data-testid="layout-app-sidebar-nav-1" className="flex flex-col gap-1 px-2">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            title={collapsed ? item.title : undefined}
            className={cn(
              "group flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
              active
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
              collapsed && "justify-center px-0",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!collapsed && <span data-testid="layout-app-sidebar-span-1" className="truncate">{item.title}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarBrand({ collapsed }: { collapsed: boolean }) {
  return (
    <Link
      href="/"
      className={cn(
        "flex h-14 items-center gap-3 border-b px-4",
        collapsed && "justify-center px-0",
      )}
    >
      <span data-testid="layout-app-sidebar-span-2" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
        R
      </span>
      {!collapsed && (
        <span data-testid="layout-app-sidebar-span-3" className="min-w-0">
          <span data-testid="layout-app-sidebar-span-4" className="block text-sm font-semibold leading-tight">
            RAKA
          </span>
          <span data-testid="layout-app-sidebar-span-5" className="block text-[11px] leading-tight text-muted-foreground">
            Dashboard
          </span>
        </span>
      )}
    </Link>
  );
}

export function AppSidebar() {
  const { collapsed, mobileOpen, setMobileOpen } = useSidebar();

  return (
    <>
      <aside id="layout-app-sidebar-aside-1" data-testid="layout-app-sidebar-aside-1"
        className={cn(
          "hidden shrink-0 flex-col border-r bg-sidebar md:flex",
          collapsed ? "w-16" : "w-64",
        )}
      >
        <SidebarBrand collapsed={collapsed} />
        <div data-testid="layout-app-sidebar-div-1" className="flex-1 overflow-y-auto py-3">
          <NavList collapsed={collapsed} />
        </div>
        <div data-testid="layout-app-sidebar-div-2" className="border-t p-3">
          {!collapsed && (
            <p data-testid="layout-app-sidebar-p-1" className="mb-2 px-1 text-[11px] leading-relaxed text-muted-foreground">
              ระบบหลังบ้านแบบ Standalone
            </p>
          )}
          <Button
            asChild
            size={collapsed ? "icon" : "sm"}
            className={cn("w-full", collapsed && "w-9")}
          >
            <Link href="/orders/new" title="สร้างออเดอร์">
              <PlusCircle className="h-4 w-4" />
              {!collapsed && <span data-testid="layout-app-sidebar-span-6">สร้างออเดอร์</span>}
            </Link>
          </Button>
        </div>
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <SidebarBrand collapsed={false} />
          <div data-testid="layout-app-sidebar-div-3" className="py-3">
            <NavList collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}