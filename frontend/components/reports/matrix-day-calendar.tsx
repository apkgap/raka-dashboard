"use client";

import { useMemo, useState } from "react";
import { RiArrowLeftSLine, RiArrowRightSLine, RiCalendarLine } from "@remixicon/react";

import {
  ChartPicker,
  type ChartPickerOption,
} from "@/components/charts/chart-picker";
import type { HeatmapCellSelection } from "@/components/charts/heatmap-card";
import { formatCount, formatMonth, formatTHB } from "@/lib/format";
import { cn } from "@/lib/utils";

const WEEKDAY_HEADERS = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];

// Muted-luxury palette (zero neon) for Light (Forest Heritage) & Dark (Smoked Charcoal & Brass).
const GROUP_PALETTE = [
  {
    swatch: "bg-[#1F3123] dark:bg-[#59725F]",
    chip: "bg-[#1F3123] text-[#F0E3C2] dark:bg-[#2F3F34] dark:text-[#DCE8DF] dark:border dark:border-[#4B6653]",
    ring: "ring-[#1F3123]/40 dark:ring-[#76937C]/50",
  },
  {
    swatch: "bg-[#9A6F32] dark:bg-[#A67C3B]",
    chip: "bg-[#9A6F32] text-[#FBF8F1] dark:bg-[#3A2E1B] dark:text-[#F0E1BE] dark:border dark:border-[#7A5E2E]",
    ring: "ring-[#9A6F32]/40 dark:ring-[#A67C3B]/50",
  },
  {
    swatch: "bg-[#445E72] dark:bg-[#6B839B]",
    chip: "bg-[#445E72] text-[#F4F7F9] dark:bg-[#232D36] dark:text-[#D7E2EC] dark:border dark:border-[#3C4E5E]",
    ring: "ring-[#445E72]/40 dark:ring-[#6B839B]/50",
  },
  {
    swatch: "bg-[#8C4F47] dark:bg-[#A85E58]",
    chip: "bg-[#8C4F47] text-[#FBF5F4] dark:bg-[#35201B] dark:text-[#EED3CD] dark:border dark:border-[#7D4438]",
    ring: "ring-[#8C4F47]/40 dark:ring-[#A85E58]/50",
  },
  {
    swatch: "bg-[#5A6B4A] dark:bg-[#6D8C76]",
    chip: "bg-[#5A6B4A] text-[#F5F7F2] dark:bg-[#273124] dark:text-[#E0E7DA] dark:border dark:border-[#4A593E]",
    ring: "ring-[#5A6B4A]/40 dark:ring-[#6D8C76]/50",
  },
  {
    swatch: "bg-[#6E6659] dark:bg-[#8E8677]",
    chip: "bg-[#6E6659] text-[#F7F5F0] dark:bg-[#2B2822] dark:text-[#DFDBD2] dark:border dark:border-[#524C43]",
    ring: "ring-[#6E6659]/40 dark:ring-[#8E8677]/50",
  },
  {
    swatch: "bg-[#6A4C5E] dark:bg-[#8D6C80]",
    chip: "bg-[#6A4C5E] text-[#F8F3F6] dark:bg-[#2D2129] dark:text-[#E8DCE3] dark:border dark:border-[#583E4E]",
    ring: "ring-[#6A4C5E]/40 dark:ring-[#8D6C80]/50",
  },
  {
    swatch: "bg-[#4F5450] dark:bg-[#7A766C]",
    chip: "bg-[#4F5450] text-[#F2F4F2] dark:bg-[#23221F] dark:text-[#D0CBC0] dark:border dark:border-[#434039]",
    ring: "ring-[#4F5450]/40 dark:ring-[#7A766C]/50",
  },
] as const;

export type MatrixDayRow = {
  key: string;
  label: string;
};

export type MatrixDayCell = {
  row: string;
  col: string; // YYYY-MM-DD
  orders_count: number;
  revenue_satang: number;
};

export type MatrixDayCalendarProps = {
  title: string;
  description?: string;
  rows: MatrixDayRow[];
  cells: MatrixDayCell[];
  availableMonths: string[]; // sorted YYYY-MM
  activeMonth: string; // YYYY-MM
  onMonthChange: (ym: string) => void;
  grainOptions: ChartPickerOption[];
  grain: string;
  onGrainChange: (id: string) => void;
  onDayClick?: (selection: HeatmapCellSelection) => void;
  emptyMessage?: string;
  idPrefix?: string;
};

function shortLabel(label: string): string {
  const cleaned = label.replace(/\s*\(.*?\)\s*/g, "").trim();
  return cleaned.length > 10 ? `${cleaned.slice(0, 9)}…` : cleaned;
}

function compactValue(metric: "orders" | "revenue", val: number): string {
  if (metric === "orders") return formatCount(val);
  const baht = val / 100;
  if (baht >= 1000) return `${(baht / 1000).toFixed(baht >= 10000 ? 0 : 1)}k`;
  return formatCount(Math.round(baht));
}

export function MatrixDayCalendar({
  title,
  description,
  rows,
  cells,
  availableMonths,
  activeMonth,
  onMonthChange,
  grainOptions,
  grain,
  onGrainChange,
  onDayClick,
  emptyMessage = "ยังไม่มีข้อมูลในเดือนนี้",
  idPrefix = "reports-matrix-day-calendar",
}: MatrixDayCalendarProps) {
  const [metric, setMetric] = useState<"orders" | "revenue">("orders");
  const [focusRow, setFocusRow] = useState<string | null>(null);

  const rowColorMap = useMemo(() => {
    const map = new Map<string, (typeof GROUP_PALETTE)[number]>();
    rows.forEach((row, index) => {
      map.set(row.key, GROUP_PALETTE[index % GROUP_PALETTE.length]);
    });
    return map;
  }, [rows]);

  const monthIdx = availableMonths.indexOf(activeMonth);

  // Build Monday-first calendar slots for activeMonth (YYYY-MM)
  const calendarDays = useMemo(() => {
    const [y, m] = activeMonth.split("-").map(Number);
    if (!y || !m) return [];
    const firstOfMonth = new Date(y, m - 1, 1);
    const daysInMonth = new Date(y, m, 0).getDate();
    const leadingBlanks = (firstOfMonth.getDay() + 6) % 7; // Mon=0..Sun=6
    const slots: { dateKey: string | null; dayNum: number | null }[] = [];
    for (let i = 0; i < leadingBlanks; i += 1) {
      slots.push({ dateKey: null, dayNum: null });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      slots.push({
        dateKey: `${activeMonth}-${String(day).padStart(2, "0")}`,
        dayNum: day,
      });
    }
    while (slots.length % 7 !== 0) {
      slots.push({ dateKey: null, dayNum: null });
    }
    return slots;
  }, [activeMonth]);

  // Index cells by dateKey -> list of non-zero group entries
  const dayGroups = useMemo(() => {
    const rowLabelByKey = new Map(rows.map((r) => [r.key, r.label]));
    const byDate = new Map<
      string,
      {
        rowKey: string;
        rowLabel: string;
        orders: number;
        revenue: number;
      }[]
    >();
    for (const cell of cells) {
      if (!cell.col.startsWith(`${activeMonth}-`)) continue;
      if (focusRow && cell.row !== focusRow) continue;
      const val = metric === "revenue" ? cell.revenue_satang : cell.orders_count;
      if (val <= 0) continue;
      const list = byDate.get(cell.col) ?? [];
      list.push({
        rowKey: cell.row,
        rowLabel: rowLabelByKey.get(cell.row) ?? cell.row,
        orders: cell.orders_count,
        revenue: cell.revenue_satang,
      });
      byDate.set(cell.col, list);
    }
    for (const list of byDate.values()) {
      list.sort((a, b) =>
        metric === "revenue" ? b.revenue - a.revenue : b.orders - a.orders,
      );
    }
    return byDate;
  }, [activeMonth, cells, focusRow, metric, rows]);

  const monthSummary = useMemo(() => {
    let totalOrders = 0;
    let totalRevenue = 0;
    let activeDays = 0;
    let peakDay = "";
    let peakValue = 0;
    for (const [dateKey, list] of dayGroups.entries()) {
      const dayOrders = list.reduce((s, item) => s + item.orders, 0);
      const dayRev = list.reduce((s, item) => s + item.revenue, 0);
      totalOrders += dayOrders;
      totalRevenue += dayRev;
      const dayVal = metric === "revenue" ? dayRev : dayOrders;
      if (dayVal > 0) {
        activeDays += 1;
        if (dayVal > peakValue) {
          peakValue = dayVal;
          peakDay = dateKey;
        }
      }
    }
    return { totalOrders, totalRevenue, activeDays, peakDay, peakValue };
  }, [dayGroups, metric]);

  return (
    <div
      id={`${idPrefix}-card`}
      data-testid={idPrefix}
      className="space-y-3 rounded-xl border border-border bg-card p-3 sm:p-4"
    >
      {/* Header + metric & grain pickers */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-muted/60 text-muted-foreground">
            <RiCalendarLine className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-foreground">
              {title}
            </h3>
            {description ? (
              <p className="text-xs text-muted-foreground">{description}</p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
          <ChartPicker
            label="ตัวชี้วัด"
            value={metric}
            onChange={(id) => setMetric(id === "revenue" ? "revenue" : "orders")}
            options={[
              { id: "orders", label: "ออเดอร์" },
              { id: "revenue", label: "รายได้" },
            ]}
          />
          <ChartPicker
            label="ช่วงเวลา"
            value={grain}
            onChange={onGrainChange}
            options={grainOptions}
          />
        </div>
      </div>

      {/* Month pager + summary */}
      <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center justify-between gap-2 sm:justify-start">
          <button
            id={`${idPrefix}-prev`}
            type="button"
            disabled={monthIdx <= 0}
            onClick={() => {
              if (monthIdx > 0) onMonthChange(availableMonths[monthIdx - 1]);
            }}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RiArrowLeftSLine className="h-4 w-4" aria-hidden />
            เดือนก่อน
          </button>
          <span className="min-w-[110px] text-center text-sm font-semibold text-foreground">
            {activeMonth ? formatMonth(activeMonth) : "-"}
          </span>
          <button
            id={`${idPrefix}-next`}
            type="button"
            disabled={monthIdx < 0 || monthIdx >= availableMonths.length - 1}
            onClick={() => {
              if (monthIdx >= 0 && monthIdx < availableMonths.length - 1) {
                onMonthChange(availableMonths[monthIdx + 1]);
              }
            }}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            เดือนถัดไป
            <RiArrowRightSLine className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <p className="text-center text-xs text-muted-foreground tabular-nums sm:text-right">
          รวมเดือนนี้{" "}
          <strong className="text-foreground">
            {formatCount(monthSummary.totalOrders)}
          </strong>{" "}
          ออเดอร์ ·{" "}
          <strong className="text-foreground">
            {formatTHB(monthSummary.totalRevenue)}
          </strong>{" "}
          ({monthSummary.activeDays} วันที่มีรายการ)
        </p>
      </div>

      {/* Clickable color Legend to filter/highlight any group */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          id={`${idPrefix}-legend-all`}
          type="button"
          onClick={() => setFocusRow(null)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition",
            focusRow === null
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
        >
          ทุกกลุ่ม ({rows.length})
        </button>
        {rows.map((row) => {
          const palette = rowColorMap.get(row.key) ?? GROUP_PALETTE[0];
          const active = focusRow === row.key;
          return (
            <button
              id={`${idPrefix}-legend-${row.key}`}
              key={row.key}
              type="button"
              aria-pressed={active}
              onClick={() => setFocusRow(active ? null : row.key)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition",
                active
                  ? `border-primary bg-accent font-semibold text-foreground ring-2 ${palette.ring}`
                  : "border-border bg-background text-foreground/85 hover:bg-accent",
              )}
            >
              <span
                className={cn("h-2.5 w-2.5 shrink-0 rounded-full", palette.swatch)}
                aria-hidden
              />
              <span className="truncate">{row.label}</span>
            </button>
          );
        })}
      </div>

      {/* Calendar grid (Mon-Sun, 7 columns) */}
      <div className="space-y-1">
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground sm:gap-1.5 sm:text-xs">
          {WEEKDAY_HEADERS.map((wd) => (
            <div key={wd} className="py-1">
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {calendarDays.map((slot, idx) => {
            if (!slot.dateKey || slot.dayNum === null) {
              return (
                <div
                  key={`blank-${idx}`}
                  className="min-h-[56px] rounded-lg bg-muted/20 sm:min-h-[82px]"
                  aria-hidden
                />
              );
            }
            const entries = dayGroups.get(slot.dateKey) ?? [];
            const dayOrders = entries.reduce((s, item) => s + item.orders, 0);
            const dayRev = entries.reduce((s, item) => s + item.revenue, 0);
            const hasData = entries.length > 0;
            const titleText = hasData
              ? `${slot.dateKey} · ${entries
                  .map(
                    (e) =>
                      `${e.rowLabel}: ${formatCount(e.orders)} ออเดอร์ (${formatTHB(e.revenue)})`,
                  )
                  .join(" | ")}`
              : `${slot.dateKey} · ไม่มีออเดอร์`;

            const content = (
              <>
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={cn(
                      "text-[11px] tabular-nums leading-none sm:text-xs",
                      hasData
                        ? "font-semibold text-foreground"
                        : "text-muted-foreground/60",
                    )}
                  >
                    {slot.dayNum}
                  </span>
                  {hasData ? (
                    <span className="hidden text-[10px] font-medium tabular-nums text-muted-foreground sm:inline">
                      {metric === "revenue"
                        ? compactValue("revenue", dayRev)
                        : formatCount(dayOrders)}
                    </span>
                  ) : null}
                </div>

                {hasData ? (
                  <>
                    {/* Mobile: compact colored bars/pills so 7 columns never overflow */}
                    <div className="mt-1 flex flex-wrap gap-0.5 sm:hidden">
                      {entries.map((entry) => {
                        const palette =
                          rowColorMap.get(entry.rowKey) ?? GROUP_PALETTE[0];
                        return (
                          <span
                            key={entry.rowKey}
                            className={cn(
                              "inline-flex h-4 min-w-[16px] items-center justify-center rounded px-1 text-[9px] font-semibold tabular-nums leading-none",
                              palette.chip,
                            )}
                          >
                            {compactValue(
                              metric,
                              metric === "revenue" ? entry.revenue : entry.orders,
                            )}
                          </span>
                        );
                      })}
                    </div>

                    {/* Desktop/Tablet: labeled multi-color pills per group */}
                    <div className="mt-1.5 hidden flex-col gap-0.5 sm:flex">
                      {entries.slice(0, 4).map((entry) => {
                        const palette =
                          rowColorMap.get(entry.rowKey) ?? GROUP_PALETTE[0];
                        return (
                          <div
                            key={entry.rowKey}
                            className={cn(
                              "flex items-center justify-between gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium leading-tight",
                              palette.chip,
                            )}
                          >
                            <span className="truncate">
                              {shortLabel(entry.rowLabel)}
                            </span>
                            <span className="shrink-0 tabular-nums">
                              {compactValue(
                                metric,
                                metric === "revenue"
                                  ? entry.revenue
                                  : entry.orders,
                              )}
                            </span>
                          </div>
                        );
                      })}
                      {entries.length > 4 ? (
                        <span className="px-1 text-[10px] text-muted-foreground">
                          +{entries.length - 4} กลุ่ม
                        </span>
                      ) : null}
                    </div>
                  </>
                ) : null}
              </>
            );

            const baseCell = cn(
              "flex min-h-[56px] w-full flex-col rounded-lg border p-1 text-left transition sm:min-h-[82px] sm:p-1.5",
              hasData
                ? "border-border bg-background hover:border-ring/70 hover:bg-accent/35"
                : "border-border/50 bg-muted/15",
            );

            if (hasData && onDayClick) {
              return (
                <button
                  id={`${idPrefix}-day-${slot.dateKey}`}
                  key={slot.dateKey}
                  type="button"
                  title={titleText}
                  aria-label={titleText}
                  onClick={() =>
                    onDayClick({
                      key: slot.dateKey as string,
                      label: slot.dateKey as string,
                      from: slot.dateKey as string,
                      to: slot.dateKey as string,
                      orders: dayOrders,
                      revenue: dayRev,
                    })
                  }
                  className={cn(
                    baseCell,
                    "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  )}
                >
                  {content}
                </button>
              );
            }

            return (
              <div
                key={slot.dateKey}
                title={titleText}
                className={baseCell}
              >
                {content}
              </div>
            );
          })}
        </div>
      </div>

      {monthSummary.activeDays === 0 ? (
        <p className="py-1 text-center text-xs text-muted-foreground">
          {emptyMessage}
        </p>
      ) : null}
    </div>
  );
}
