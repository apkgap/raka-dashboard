"use client";

import { Suspense, useState } from "react";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { RiArrowDownSLine, RiAddCircleLine } from "@remixicon/react";

import { useAuthStore } from "@/stores/auth";
import { cn } from "@/lib/utils";
import { filterNavItems } from "@/components/layout/nav-items";
import { RakaLogo } from "@/components/layout/raka-logo";
import { useSidebar } from "@/components/layout/sidebar-context";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";

/** True when `href` is the page itself or an ancestor of it. Matches query params when present. */
function matchesPath(pathname: string, search: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  const qIdx = href.indexOf("?");
  if (qIdx >= 0) {
    const hrefPath = href.slice(0, qIdx);
    if (pathname !== hrefPath) {
      return false;
    }
    const hrefParams = new URLSearchParams(href.slice(qIdx + 1));
    const currentParams = new URLSearchParams(search);
    for (const [k, v] of hrefParams.entries()) {
      if (currentParams.get(k) !== v) {
        return false;
      }
    }
    return true;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The deepest menu entry that covers `pathname` (plus query params when present).
 * Only one entry may be active, so `/orders/new` beats `/orders` and
 * `/settings?tab=warranty` beats `/settings`.
 */
function deepestMatch(pathname: string, search: string, hrefs: string[]): string | null {
  return hrefs.reduce<string | null>((best, href) => {
    if (!matchesPath(pathname, search, href)) {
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
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const role = useAuthStore((state) => state.user?.role);
  const items = filterNavItems(role);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  // A group opens by itself when one of its children is the current page, so a
  // refresh or a shared link lands with the menu already showing where you are.
  const activeHref = deepestMatch(
    pathname,
    search,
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
      "group flex h-11 items-center gap-3 rounded-md px-3.5 text-sm font-normal transition-colors",
      active
        ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
        : "text-sidebar-foreground/85 hover:bg-sidebar-accent/65 hover:text-sidebar-accent-foreground",
      collapsed && "justify-center px-0",
    );

  return (
    <nav
      id="layout-app-sidebar-nav-1"
      data-testid="layout-app-sidebar-nav-1"
      className="flex flex-col gap-1.5 px-2.5"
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
                  "flex h-11 flex-1 items-center gap-3 px-3.5 text-sm font-normal",
                  active
                    ? "font-medium text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/85 hover:text-sidebar-accent-foreground",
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
                <RiArrowDownSLine data-testid="layout-app-sidebar-RiArrowDownSLine-1" id={`layout-app-sidebar-RiArrowDownSLine-1-${item.href}`}
                  className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")}
                />
              </button>
            </div>

            {open && (
              <ul id={`layout-app-sidebar-ul-1-${item.href}`} data-testid="layout-app-sidebar-ul-1" className="mb-1.5 ml-4 mt-1 flex flex-col gap-1 border-l border-sidebar-border pl-2.5">
                {children.map((child) => {
                  const childIsActive = child.href === activeHref;
                  return (
                    <li id={`layout-app-sidebar-li-1-${child.href}`} className="layout-app-sidebar-li-1" data-testid="layout-app-sidebar-li-1" key={child.href}>
                      <Link data-testid="layout-app-sidebar-Link-3" id={`layout-app-sidebar-Link-3-${child.href}`}
                        href={child.href}
                        onClick={onNavigate}
                        aria-current={childIsActive ? "page" : undefined}
                        className={cn(
                          "flex h-10 items-center rounded-md px-3 text-sm font-light transition-colors",
                          childIsActive
                            ? "bg-sidebar-accent text-sidebar-accent-foreground"
                            : "text-sidebar-foreground/75 hover:bg-sidebar-accent/55 hover:text-sidebar-accent-foreground",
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
        "flex h-16 shrink-0 items-center gap-3 border-b border-sidebar-border px-4 text-sidebar-foreground",
        collapsed && "justify-center px-0",
      )}
    >
      <RakaLogo collapsed={collapsed} />
    </Link>
  );
}

export function AppSidebar() {
  const { collapsed, mobileOpen, setMobileOpen } = useSidebar();

  return (
    <>
      <aside id="layout-app-sidebar-aside-1" data-testid="layout-app-sidebar-aside-1"
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex",
          collapsed ? "w-16" : "w-72",
        )}
      >
        <SidebarBrand collapsed={collapsed} />
        <div id="layout-app-sidebar-div-1" data-testid="layout-app-sidebar-div-1" className="sidebar-scroll min-h-0 flex-1 overflow-y-auto pt-4 pb-6">
          <Suspense fallback={null}>
            <NavList collapsed={collapsed} />
          </Suspense>
        </div>
        <div id="layout-app-sidebar-div-2" data-testid="layout-app-sidebar-div-2" className="shrink-0 border-t border-sidebar-border p-3.5">
          {!collapsed && (
            <p id="layout-app-sidebar-p-1" data-testid="layout-app-sidebar-p-1" className="mb-2.5 px-1 text-xs leading-relaxed text-sidebar-foreground/70">
              ระบบหลังบ้านแบบ Standalone
            </p>
          )}
          <Button data-testid="layout-app-sidebar-Button-1" id="layout-app-sidebar-Button-1"
            asChild
            size={collapsed ? "icon" : "default"}
            className={cn(
              "h-11 w-full gap-2 text-sm font-medium bg-sidebar-foreground text-sidebar hover:bg-sidebar-accent-foreground dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90",
              collapsed && "w-11",
            )}
          >
            <Link data-testid="layout-app-sidebar-Link-5" id="layout-app-sidebar-Link-5" className="layout-app-sidebar-Link-5" href="/orders/new" title="สร้างออเดอร์">
              <RiAddCircleLine data-testid="layout-app-sidebar-RiAddCircleLine-1" id="layout-app-sidebar-RiAddCircleLine-1" className="h-4 w-4" />
              {!collapsed && <span id="layout-app-sidebar-span-6" className="layout-app-sidebar-span-6" data-testid="layout-app-sidebar-span-6">สร้างออเดอร์</span>}
            </Link>
          </Button>
        </div>
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent data-testid="layout-app-sidebar-SheetContent-1" id="layout-app-sidebar-SheetContent-1" side="left" className="sidebar-scroll w-72 overflow-y-auto border-r border-sidebar-border bg-sidebar p-0 text-sidebar-foreground">
          <SidebarBrand collapsed={false} />
          <div id="layout-app-sidebar-div-3" data-testid="layout-app-sidebar-div-3" className="py-3">
            <Suspense fallback={null}>
              <NavList collapsed={false} onNavigate={() => setMobileOpen(false)} />
            </Suspense>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
