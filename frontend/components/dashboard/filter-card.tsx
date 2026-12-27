"use client";

import * as React from "react";
import { RiArrowDownSLine, RiCloseLine, RiFilter3Line } from "@remixicon/react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function FilterCard({
  title = "ตัวกรอง",
  description,
  countLabel,
  activeCount = 0,
  onReset,
  className,
  children,
}: {
  title?: string;
  description?: string;
  countLabel?: string;
  activeCount?: number;
  onReset?: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <section
      id="dashboard-filter-card-section-1"
      data-testid="dashboard-filter-card-section-1"
      aria-label={title}
      className={cn(
        "overflow-hidden rounded-xl border border-border/90 bg-muted/35 shadow-sm dark:border-zinc-700/80 dark:bg-zinc-900/85",
        className,
      )}
    >
      <div
        id="dashboard-filter-card-div-1"
        data-testid="dashboard-filter-card-div-1"
        className={cn(
          "flex flex-wrap items-center justify-between gap-2 bg-muted/50 px-4 py-3 sm:px-5 dark:bg-zinc-800/70",
          (mobileOpen ? "border-b" : "border-b-0 md:border-b"),
          "border-border/70 dark:border-zinc-700/70",
        )}
      >
        <div
          id="dashboard-filter-card-div-2"
          data-testid="dashboard-filter-card-div-2"
          className="min-w-0 space-y-0.5"
        >
          <div
            id="dashboard-filter-card-div-3"
            data-testid="dashboard-filter-card-div-3"
            className="flex flex-wrap items-center gap-2"
          >
            <span
              id="dashboard-filter-card-span-1"
              data-testid="dashboard-filter-card-span-1"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border/80 bg-background text-foreground shadow-xs dark:border-zinc-600 dark:bg-zinc-900"
            >
              <RiFilter3Line
                id="dashboard-filter-card-RiFilter3Line-1"
                data-testid="dashboard-filter-card-RiFilter3Line-1"
                className="h-3.5 w-3.5"
              />
            </span>
            <h2
              id="dashboard-filter-card-h2-1"
              data-testid="dashboard-filter-card-h2-1"
              className="text-sm font-semibold tracking-tight text-foreground"
            >
              {title}
            </h2>
            {countLabel && (
              <Badge
                id="dashboard-filter-card-Badge-1"
                data-testid="dashboard-filter-card-Badge-1"
                variant="secondary"
                className="border border-border/70 bg-background/80 font-medium tabular-nums dark:border-zinc-600 dark:bg-zinc-900/90"
              >
                {countLabel}
              </Badge>
            )}
            {activeCount > 0 && (
              <Badge
                id="dashboard-filter-card-Badge-2"
                data-testid="dashboard-filter-card-Badge-2"
                variant="outline"
                className="border-emerald-600/50 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/50 dark:bg-emerald-500/15 dark:text-emerald-200"
              >
                กำลังกรอง {activeCount} เงื่อนไข
              </Badge>
            )}
          </div>
          {description && (
            <p
              id="dashboard-filter-card-p-1"
              data-testid="dashboard-filter-card-p-1"
              className="text-xs text-muted-foreground"
            >
              {description}
            </p>
          )}
        </div>

        <div id="dashboard-filter-card-actions" data-testid="dashboard-filter-card-actions" className="flex items-center gap-2">
          {activeCount > 0 && onReset && (
            <Button
              id="dashboard-filter-card-Button-1"
              data-testid="dashboard-filter-card-Button-1"
              type="button"
              variant="outline"
              size="sm"
              onClick={onReset}
              className="h-8 gap-1 border-border/80 bg-background text-xs hover:bg-destructive/10 hover:text-destructive dark:border-zinc-600 dark:bg-zinc-900 dark:hover:border-destructive/50"
            >
              <RiCloseLine
                id="dashboard-filter-card-RiCloseLine-1"
                data-testid="dashboard-filter-card-RiCloseLine-1"
                className="h-3.5 w-3.5"
              />
              ล้างตัวกรอง
            </Button>
          )}
          <Button
            id="dashboard-filter-card-toggle"
            data-testid="dashboard-filter-card-toggle"
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="h-8 gap-1 border-border/80 bg-background text-xs md:hidden dark:border-zinc-600 dark:bg-zinc-900"
          >
            {mobileOpen ? "ซ่อนตัวกรอง" : "เปิดตัวกรอง"}
            <RiArrowDownSLine
              id="dashboard-filter-card-toggle-icon"
              data-testid="dashboard-filter-card-toggle-icon"
              className={cn(
                "h-4 w-4 transition-transform duration-200",
                mobileOpen && "rotate-180",
              )}
              aria-hidden="true"
            />
          </Button>
        </div>
      </div>

      <div
        id="dashboard-filter-card-div-4"
        data-testid="dashboard-filter-card-div-4"
        className={cn(
          "space-y-3 p-4 sm:p-5",
          mobileOpen ? "block" : "hidden md:block",
        )}
      >
        {children}
      </div>
    </section>
  );
}
