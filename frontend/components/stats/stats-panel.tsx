"use client";

import { useId, useState, type ReactNode } from "react";
import { RiBarChart2Line, RiArrowDownSLine, RiArrowUpSLine } from "@remixicon/react";

import { Button } from "@/components/ui/button";

/**
 * The collapsible stats block that sits above a list page. It is closed on
 * first paint so the table stays the first thing a reader sees, and its content
 * is unmounted while closed — that is what keeps the panel lazy: the charts
 * inside mount (and fetch) only once the reader asks for them.
 */
export function StatsPanel({
  title,
  description,
  openLabel = "แสดงสถิติ",
  closeLabel = "ซ่อนสถิติ",
  children,
}: {
  title: string;
  description?: ReactNode;
  openLabel?: string;
  closeLabel?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const contentId = useId();

  return (
    <section id="stats-stats-panel-section-1" data-testid="stats-stats-panel-section-1" className="w-full min-w-0 overflow-hidden rounded-xl border bg-card shadow-sm">
      <div id="stats-stats-panel-div-1" data-testid="stats-stats-panel-div-1" className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div id="stats-stats-panel-div-2" data-testid="stats-stats-panel-div-2" className="min-w-0 space-y-0.5">
          <h2 id="stats-stats-panel-h2-1" data-testid="stats-stats-panel-h2-1" className="flex items-center gap-2 text-base font-semibold">
            <RiBarChart2Line data-testid="stats-stats-panel-RiBarChart2Line-1" id="stats-stats-panel-RiBarChart2Line-1" className="h-4 w-4 text-muted-foreground" />
            {title}
          </h2>
          {description ? (
            <p id="stats-stats-panel-p-1" data-testid="stats-stats-panel-p-1" className="text-xs text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        <Button data-testid="stats-stats-panel-Button-1" id="stats-stats-panel-Button-1" className="stats-stats-panel-Button-1"
          variant="outline"
          size="sm"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? (
            <RiArrowUpSLine data-testid="stats-stats-panel-RiArrowUpSLine-1" id="stats-stats-panel-RiArrowUpSLine-1" className="h-4 w-4" />
          ) : (
            <RiArrowDownSLine data-testid="stats-stats-panel-RiArrowDownSLine-1" id="stats-stats-panel-RiArrowDownSLine-1" className="h-4 w-4" />
          )}
          {open ? closeLabel : openLabel}
        </Button>
      </div>

      {open ? (
        <div data-testid="stats-stats-panel-div-3" id={contentId} className="min-w-0 overflow-hidden border-t px-3 py-3 sm:px-4 sm:py-4">
          {children}
        </div>
      ) : null}
    </section>
  );
}