"use client";

import { useState } from "react";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RiArrowDownSLine, RiAddCircleLine } from "@remixicon/react";

import { useAuthStore } from "@/stores/auth";
import { cn } from "@/lib/utils";
import { filterNavItems } from "@/components/layout/nav-items";
import { useSidebar } from "@/components/layout/sidebar-context";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";

/** True when `href` is the page itself or an ancestor of it. */
function matchesPath(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The deepest menu entry that covers `pathname`. Only one entry may be active,
 * so `/orders/new` beats `/orders` and `/orders/all` beats `/orders` instead of
 * lighting up the POS page and both order sub-items at once.
 */
function deepestMatch(pathname: string, hrefs: string[]): string | null {
  return hrefs.reduce<string | null>((best, href) => {
    if (!matchesPath(pathname, href)) {
      return best;
    }
    return best === null || href.length > best.length ? href : best;
  }, null);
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
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  // A group opens by itself when one of its children is the current page, so a
  // refresh or a shared link lands with the menu already showing where you are.
  const activeHref = deepestMatch(
    pathname,
    items.flatMap((item) => [
      item.href,
      ...(item.children ?? []).map((child) => child.href),
    ]),
  );
  const activeGroup = items.find((item) =>
    (item.children ?? []).some((child) => child.href === activeHref),
  )?.href;

  const linkClass = (active: boolean) =>
    cn(
      "group flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
      active
        ? "bg-sidebar-accent text-sidebar-accent-foreground"
        : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
      collapsed && "justify-center px-0",
    );

  return (
    <nav
      id="layout-app-sidebar-nav-1"
      data-testid="layout-app-sidebar-nav-1"
      className="flex flex-col gap-1 px-2"
      aria-label="เมนูหลัก"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const children = item.children ?? [];
        const childActive = children.some((child) => child.href === activeHref);
        const active =
          activeHref !== null &&
          (item.href === activeHref || childActive);
        const open = openGroups[item.href] ?? item.href === activeGroup;

        if (children.length === 0 || collapsed) {
          return (
            <Link data-testid="layout-app-sidebar-Link-1" id={`layout-app-sidebar-Link-1-${item.href}`}
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              title={collapsed ? item.title : undefined}
              aria-current={active ? "page" : undefined}
              className={linkClass(active)}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && (
                <span id={`layout-app-sidebar-span-1-${item.href}`} data-testid="layout-app-sidebar-span-1" className="min-w-0 truncate">
                  {item.title}
                </span>
              )}
            </Link>
          );
        }

        return (
          <div id={`layout-app-sidebar-div-1-${item.href}`} data-testid="layout-app-sidebar-div-1" key={item.href} className="flex flex-col">
            <div id={`layout-app-sidebar-div-2-${item.href}`} data-testid="layout-app-sidebar-div-2"
              className={cn(
                "flex items-center rounded-md",
                active &&
                  !childActive &&
                  "bg-sidebar-accent text-sidebar-accent-foreground",
              )}
            >
              <Link data-testid="layout-app-sidebar-Link-2" id={`layout-app-sidebar-Link-2-${item.href}`}
                href={item.href}
                onClick={onNavigate}
                aria-current={active && !childActive ? "page" : undefined}
                className={cn(
                  "flex h-9 flex-1 items-center gap-3 px-3 text-sm font-medium",
                  active
                    ? "text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/80 hover:text-sidebar-accent-foreground",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span id={`layout-app-sidebar-span-1-${item.href}`} data-testid="layout-app-sidebar-span-1" className="min-w-0 truncate">{item.title}</span>
              </Link>
              <button id={`layout-app-sidebar-button-1-${item.href}`} data-testid="layout-app-sidebar-button-1"
                type="button"
                onClick={() =>
                  setOpenGroups((current) => ({ ...current, [item.href]: !open }))
                }
                aria-expanded={open}
                aria-label={`${open ? "ย่อ" : "ขยาย"}เมนู ${item.title}`}
                className="mr-1 flex h-7 w-7 items-center justify-center rounded text-sidebar-foreground/60 hover:bg-sidebar-accent/60"
              >
                <RiArrowDownSLine
                  className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")}
                />
              </button>
            </div>

            {open && (
              <ul id={`layout-app-sidebar-ul-1-${item.href}`} data-testid="layout-app-sidebar-ul-1" className="mb-1 ml-4 mt-0.5 flex flex-col gap-0.5 border-l pl-2">
                {children.map((child) => {
                  const childIsActive = child.href === activeHref;
                  return (
                    <li id={`layout-app-sidebar-li-1-${child.href}`} className="layout-app-sidebar-li-1" data-testid="layout-app-sidebar-li-1" key={child.href}>
                      <Link data-testid="layout-app-sidebar-Link-3" id={`layout-app-sidebar-Link-3-${child.href}`}
                        href={child.href}
                        onClick={onNavigate}
                        aria-current={childIsActive ? "page" : undefined}
                        className={cn(
                          "flex h-8 items-center rounded-md px-2 text-xs transition-colors",
                          childIsActive
                            ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                            : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground",
                        )}
                      >
                        <span id={`layout-app-sidebar-span-2-${child.href}`} data-testid="layout-app-sidebar-span-2" className="min-w-0 truncate">{child.title}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}

function SidebarBrand({ collapsed }: { collapsed: boolean }) {
  return (
    <Link data-testid="layout-app-sidebar-Link-4" id="layout-app-sidebar-Link-4"
      href="/"
      className={cn(
        "flex h-14 items-center gap-3 border-b px-4",
        collapsed && "justify-center px-0",
      )}
    >
      <span id="layout-app-sidebar-span-2" data-testid="layout-app-sidebar-span-2" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
        R
      </span>
      {!collapsed && (
        <span id="layout-app-sidebar-span-3" data-testid="layout-app-sidebar-span-3" className="min-w-0">
          <span id="layout-app-sidebar-span-4" data-testid="layout-app-sidebar-span-4" className="block text-sm font-semibold leading-tight">
            RAKA
          </span>
          <span id="layout-app-sidebar-span-5" data-testid="layout-app-sidebar-span-5" className="block text-xs leading-tight text-muted-foreground">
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
        <div id="layout-app-sidebar-div-1" data-testid="layout-app-sidebar-div-1" className="flex-1 overflow-y-auto py-3">
          <NavList collapsed={collapsed} />
        </div>
        <div id="layout-app-sidebar-div-2" data-testid="layout-app-sidebar-div-2" className="border-t p-3">
          {!collapsed && (
            <p id="layout-app-sidebar-p-1" data-testid="layout-app-sidebar-p-1" className="mb-2 px-1 text-xs leading-relaxed text-muted-foreground">
              ระบบหลังบ้านแบบ Standalone
            </p>
          )}
          <Button
            asChild
            size={collapsed ? "icon" : "sm"}
            className={cn("w-full", collapsed && "w-9")}
          >
            <Link data-testid="layout-app-sidebar-Link-5" id="layout-app-sidebar-Link-5" className="layout-app-sidebar-Link-5" href="/orders/new" title="สร้างออเดอร์">
              <RiAddCircleLine className="h-4 w-4" />
              {!collapsed && <span id="layout-app-sidebar-span-6" className="layout-app-sidebar-span-6" data-testid="layout-app-sidebar-span-6">สร้างออเดอร์</span>}
            </Link>
          </Button>
        </div>
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 overflow-y-auto p-0">
          <SidebarBrand collapsed={false} />
          <div id="layout-app-sidebar-div-3" data-testid="layout-app-sidebar-div-3" className="py-3">
            <NavList collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}