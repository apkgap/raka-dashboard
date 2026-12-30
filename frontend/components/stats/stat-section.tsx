"use client";

import { useState, type ReactNode } from "react";
import { RiErrorWarningLine, RiRefreshLine } from "@remixicon/react";

import { ChartPicker, type ChartPickerOption } from "@/components/charts/chart-picker";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * One question of a stats panel. The block owns the heading, the single metric
 * line and the picker that swaps between the forms the chart kit allows for
 * that question (docs/chart-kit.md), so a screen never shows a wall of charts.
 *
 * Every form carries its own load state: the categories come from a different
 * endpoint than the sales matrix, and one of them failing must not blank the
 * rest of the block.
 */
export type StatSectionState = "loading" | "ready" | "error";

export type StatOption = {
  /** Stable id of this form, used by the picker. */
  value: string;
  /** Picker label, short enough to sit in one row. */
  label: string;
  /** The one metric line shown under the heading for this form. */
  summary?: ReactNode;
  /** The chart kit component for this form; it owns its own empty state. */
  chart?: ReactNode;
  state?: StatSectionState;
  /** Inline message when state is "error". */
  error?: string;
};

export type StatSectionProps = {
  title: string;
  description?: ReactNode;
  options: StatOption[];
  onRetry?: () => void;
  className?: string;
};

export function StatSection({
  title,
  description,
  options,
  onRetry,
  className,
}: StatSectionProps) {
  const [selected, setSelected] = useState(options[0]?.value ?? "");
  const active = options.find((option) => option.value === selected) ?? options[0];
  const state = active?.state ?? "ready";
  const pickerOptions: ChartPickerOption[] = options.map((option) => ({
    id: option.value,
    label: option.label,
  }));
  const multiple = pickerOptions.length > 1;

  return (
    <section id="stats-stat-section-section-1" data-testid="stats-stat-section-section-1" className={cn("min-w-0 max-w-full space-y-2 overflow-hidden", className)}>
      <div id="stats-stat-section-div-1" data-testid="stats-stat-section-div-1" className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div id="stats-stat-section-div-2" data-testid="stats-stat-section-div-2" className="min-w-0 space-y-0.5">
          <h3 id="stats-stat-section-h3-1" data-testid="stats-stat-section-h3-1" className="text-sm font-semibold">
            {title}
          </h3>
          {state === "ready" && active?.summary ? (
            <p id="stats-stat-section-p-1" data-testid="stats-stat-section-p-1" className="text-xs text-muted-foreground">
              {active.summary}
            </p>
          ) : description ? (
            <p id="stats-stat-section-p-2" data-testid="stats-stat-section-p-2" className="text-xs text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>

        {multiple ? (
          <ChartPicker
            options={pickerOptions}
            value={active?.value ?? ""}
            onChange={setSelected}
            label={`รูปแบบกราฟ: ${title}`}
          />
        ) : null}
      </div>

      {state === "loading" ? (
        <Skeleton data-testid="stats-stat-section-Skeleton-1" id="stats-stat-section-Skeleton-1" className="h-[248px] w-full rounded-lg" />
      ) : null}

      {state === "error" ? (
        <div id="stats-stat-section-div-4" data-testid="stats-stat-section-div-4"
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground"
        >
          <span id="stats-stat-section-span-1" data-testid="stats-stat-section-span-1" className="flex items-center gap-2">
            <RiErrorWarningLine data-testid="stats-stat-section-RiErrorWarningLine-1" id="stats-stat-section-RiErrorWarningLine-1" className="h-4 w-4 shrink-0 text-destructive" />
            {active?.error ?? "โหลดข้อมูลไม่สำเร็จ"}
          </span>
          {onRetry ? (
            <Button data-testid="stats-stat-section-Button-1" id="stats-stat-section-Button-1" className="stats-stat-section-Button-1" variant="outline" size="sm" onClick={onRetry}>
              <RiRefreshLine data-testid="stats-stat-section-RiRefreshLine-1" id="stats-stat-section-RiRefreshLine-1" className="h-3.5 w-3.5" />
              ลองใหม่
            </Button>
          ) : null}
        </div>
      ) : null}

      {state === "ready" ? active?.chart ?? null : null}
    </section>
  );
}