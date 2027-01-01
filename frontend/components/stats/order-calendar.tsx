"use client";

import { useMemo, useState } from "react";
import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";

import { heatCellStyle, heatLevel } from "@/components/charts/theme";
import type {
  HeatmapBuyer,
  HeatmapCellSelection,
  HeatmapPeriod,
} from "@/components/charts/heatmap-card";
import { Button } from "@/components/ui/button";
import { formatCount, formatMonth, formatShortDate, formatTHB } from "@/lib/format";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];

function isoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function OrderCalendar({
  periods,
  range,
  defaultMetric = "orders",
  hideMetricSwitch = false,
  onDayClick,
}: {
  periods: HeatmapPeriod[];
  range?: { from?: string; to?: string };
  defaultMetric?: "orders" | "revenue";
  hideMetricSwitch?: boolean;
  onDayClick?: (selection: HeatmapCellSelection) => void;
}) {
  const [metric, setMetric] = useState<"orders" | "revenue">(defaultMetric);
  const [hovered, setHovered] = useState<{
    date: string;
    orders: number;
    revenue: number;
    units?: number;
    buyers: HeatmapBuyer[];
    x: number;
    y: number;
  } | null>(null);

  const byDate = useMemo(
    () => new Map(periods.map((p) => [p.key, p])),
    [periods],
  );

  // Build ordered list of YYYY-MM months covering the selected range or data.
  const months = useMemo(() => {
    const keys = periods.map((p) => p.key).sort();
    const startKey = range?.from ?? keys[0];
    const endKey = range?.to ?? keys[keys.length - 1];
    if (!startKey || !endKey) return [];
    const list: string[] = [];
    const [sy, sm] = startKey.slice(0, 7).split("-").map(Number);
    const [ey, em] = endKey.slice(0, 7).split("-").map(Number);
    let y = sy;
    let m = sm;
    while (y < ey || (y === ey && m <= em)) {
      list.push(`${y}-${String(m).padStart(2, "0")}`);
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
      if (list.length > 24) break;
    }
    return list;
  }, [periods, range?.from, range?.to]);

  const [monthIdx, setMonthIdx] = useState(() => Math.max(0, months.length - 1));
  const safeIdx = Math.min(monthIdx, Math.max(0, months.length - 1));
  const activeMonth = months[safeIdx] ?? "";

  const stats = useMemo(() => {
    const filled = periods.filter((p) =>
      metric === "revenue" ? p.revenue_satang > 0 : p.orders_count > 0,
    );
    const total = filled.reduce(
      (sum, p) => sum + (metric === "revenue" ? p.revenue_satang : p.orders_count),
      0,
    );
    const peak = filled.reduce<HeatmapPeriod | null>((best, p) => {
      const val = metric === "revenue" ? p.revenue_satang : p.orders_count;
      const bestVal = best
        ? metric === "revenue"
          ? best.revenue_satang
          : best.orders_count
        : -1;
      return val > bestVal ? p : best;
    }, null);
    return {
      total,
      filled: filled.length,
      average: filled.length > 0 ? total / filled.length : 0,
      peak,
    };
  }, [metric, periods]);

  const maxValue = useMemo(
    () =>
      periods.reduce(
        (top, p) =>
          Math.max(top, metric === "revenue" ? p.revenue_satang : p.orders_count),
        0,
      ),
    [metric, periods],
  );

  const cells = useMemo(() => {
    if (!activeMonth) return [];
    const [year, month] = activeMonth.split("-").map(Number);
    const monthIndex = month - 1;
    const firstDay = new Date(year, monthIndex, 1);
    const leadBlanks = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const list: Array<{ day: number | null; key: string; period?: HeatmapPeriod }> = [];
    for (let i = 0; i < leadBlanks; i += 1) {
      list.push({ day: null, key: `blank-lead-${i}` });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const key = isoDate(year, monthIndex, d);
      list.push({ day: d, key, period: byDate.get(key) });
    }
    const trailing = (7 - (list.length % 7)) % 7;
    for (let i = 0; i < trailing; i += 1) {
      list.push({ day: null, key: `blank-trail-${i}` });
    }
    return list;
  }, [activeMonth, byDate]);

  const fmtMetric = (value: number) =>
    metric === "revenue" ? formatTHB(value) : formatCount(Math.round(value * 10) / 10);

  return (
    <div data-testid="stats-order-calendar-div-1" id="order-calendar-wrap" className="space-y-3">
      {/* Header + Metric switch + Month switcher */}
      <div data-testid="stats-order-calendar-div-2" id="stats-order-calendar-div-2" className="flex flex-wrap items-center justify-between gap-2">
        <div data-testid="stats-order-calendar-div-3" id="stats-order-calendar-div-3" className="flex items-center gap-1.5">
          <Button data-testid="stats-order-calendar-Button-1"
            id="order-calendar-prev"
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={safeIdx <= 0}
            aria-label="เดือนก่อนหน้า"
            onClick={() => setMonthIdx(Math.max(0, safeIdx - 1))}
          >
            <RiArrowLeftSLine data-testid="stats-order-calendar-RiArrowLeftSLine-1" id="stats-order-calendar-RiArrowLeftSLine-1" className="h-4 w-4" />
          </Button>
          <span data-testid="stats-order-calendar-span-1"
            id="order-calendar-month-label"
            className="min-w-[120px] text-center text-sm font-semibold"
          >
            {activeMonth ? formatMonth(activeMonth) : "—"}
          </span>
          <Button data-testid="stats-order-calendar-Button-2"
            id="order-calendar-next"
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={safeIdx >= months.length - 1}
            aria-label="เดือนถัดไป"
            onClick={() => setMonthIdx(Math.min(months.length - 1, safeIdx + 1))}
          >
            <RiArrowRightSLine data-testid="stats-order-calendar-RiArrowRightSLine-1" id="stats-order-calendar-RiArrowRightSLine-1" className="h-4 w-4" />
          </Button>
        </div>

        {!hideMetricSwitch && (
          <div data-testid="stats-order-calendar-div-4"
            id="order-calendar-metric"
            role="tablist"
            aria-label="หน่วยวัดปฏิทิน"
            className="inline-flex shrink-0 items-center rounded-md border bg-muted/40 p-0.5 text-xs"
          >
            {(
              [
                { id: "orders", label: "ออเดอร์" },
                { id: "revenue", label: "รายได้" },
              ] as const
            ).map((opt) => (
              <button data-testid="stats-order-calendar-button-1"
                id={`order-calendar-metric-${opt.id}`}
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={metric === opt.id}
                onClick={() => setMetric(opt.id)}
                className={cn(
                  "rounded-sm px-2.5 py-1 transition-colors",
                  metric === opt.id
                    ? "bg-primary font-semibold text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* KPI strip */}
      <div data-testid="stats-order-calendar-div-5" id="stats-order-calendar-div-5" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div data-testid="stats-order-calendar-div-6" id="stats-order-calendar-div-6" className="rounded-md border bg-muted/20 px-3 py-2">
          <p data-testid="stats-order-calendar-p-1" id="stats-order-calendar-p-1" className="text-[11px] text-muted-foreground">ยอดรวม</p>
          <p data-testid="stats-order-calendar-p-2" id="stats-order-calendar-p-2" className="text-sm font-semibold tabular-nums">{fmtMetric(stats.total)}</p>
        </div>
        <div data-testid="stats-order-calendar-div-7" id="stats-order-calendar-div-7" className="rounded-md border bg-muted/20 px-3 py-2">
          <p data-testid="stats-order-calendar-p-3" id="stats-order-calendar-p-3" className="text-[11px] text-muted-foreground">เฉลี่ย/วันที่มีข้อมูล</p>
          <p data-testid="stats-order-calendar-p-4" id="stats-order-calendar-p-4" className="text-sm font-semibold tabular-nums">{fmtMetric(stats.average)}</p>
        </div>
        <div data-testid="stats-order-calendar-div-8" id="stats-order-calendar-div-8" className="rounded-md border bg-muted/20 px-3 py-2">
          <p data-testid="stats-order-calendar-p-5" id="stats-order-calendar-p-5" className="text-[11px] text-muted-foreground">วันที่สูงสุด</p>
          <p data-testid="stats-order-calendar-p-6" id="stats-order-calendar-p-6" className="truncate text-sm font-semibold tabular-nums">
            {stats.peak
              ? `${fmtMetric(metric === "revenue" ? stats.peak.revenue_satang : stats.peak.orders_count)} · ${formatShortDate(stats.peak.key)}`
              : "—"}
          </p>
        </div>
        <div data-testid="stats-order-calendar-div-9" id="stats-order-calendar-div-9" className="rounded-md border bg-muted/20 px-3 py-2">
          <p data-testid="stats-order-calendar-p-7" id="stats-order-calendar-p-7" className="text-[11px] text-muted-foreground">วันที่มีออเดอร์</p>
          <p data-testid="stats-order-calendar-p-8" id="stats-order-calendar-p-8" className="text-sm font-semibold tabular-nums">{formatCount(stats.filled)}</p>
        </div>
      </div>

      {/* Weekday headers */}
      <div data-testid="stats-order-calendar-div-10" id="stats-order-calendar-div-10" className="grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-muted-foreground">
        {WEEKDAYS.map((wd) => (
          <div data-testid="stats-order-calendar-div-11" id={`stats-order-calendar-div-11-${wd}`} key={wd} className="py-1">
            {wd}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div data-testid="stats-order-calendar-div-12" id="order-calendar-grid" className="grid grid-cols-7 gap-1.5">
        {cells.map((cell) => {
          if (cell.day === null) {
            return (
              <div data-testid="stats-order-calendar-div-13" id={`stats-order-calendar-div-13-${cell.key}`}
                key={cell.key}
                className="min-h-[52px] rounded-md border border-transparent sm:min-h-[68px]"
              />
            );
          }
          const orders = cell.period?.orders_count ?? 0;
          const revenue = cell.period?.revenue_satang ?? 0;
          const value = metric === "revenue" ? revenue : orders;
          const hasData = orders > 0;
          const level = hasData ? heatLevel(value, maxValue) : 0;
          const darkCell = hasData && level >= 3;
          const brightTopCell = hasData && level >= 4;

          return (
            <button data-testid="stats-order-calendar-button-2"
              id={`order-cal-day-${cell.key}`}
              key={cell.key}
              type="button"
              onMouseEnter={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = Math.max(
                  120,
                  Math.min(window.innerWidth - 120, rect.left + rect.width / 2),
                );
                setHovered({
                  date: cell.key,
                  orders,
                  revenue,
                  units: cell.period?.units_sold,
                  buyers: cell.period?.customers ?? [],
                  x,
                  y: rect.top,
                });
              }}
              onMouseLeave={() => setHovered(null)}
              onFocus={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = Math.max(
                  120,
                  Math.min(window.innerWidth - 120, rect.left + rect.width / 2),
                );
                setHovered({
                  date: cell.key,
                  orders,
                  revenue,
                  units: cell.period?.units_sold,
                  buyers: cell.period?.customers ?? [],
                  x,
                  y: rect.top,
                });
              }}
              onBlur={() => setHovered(null)}
              onClick={() => {
                if (hasData && onDayClick) {
                  onDayClick({
                    key: cell.key,
                    label: formatShortDate(cell.key),
                    from: cell.key,
                    to: cell.key,
                    orders,
                    revenue,
                  });
                }
              }}
              style={hasData ? heatCellStyle(level) : undefined}
              className={cn(
                "flex min-h-[52px] flex-col items-start justify-between rounded-md border p-1.5 text-left transition hover:ring-2 hover:ring-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-[68px] sm:p-2",
                hasData
                  ? "cursor-pointer border-[#38574A]/35 dark:border-[#3A5243]/70"
                  : "border-border/60 bg-muted/20",
              )}
            >
              <span data-testid="stats-order-calendar-span-2" id={`stats-order-calendar-span-2-${cell.key}`}
                className={cn(
                  "text-[11px] font-medium leading-none tabular-nums",
                  darkCell
                    ? brightTopCell
                      ? "text-[#F0E3C2] dark:text-[#121211]"
                      : "text-[#F0E3C2]"
                    : hasData
                      ? "text-foreground"
                      : "text-muted-foreground",
                )}
              >
                {cell.day}
              </span>

              {hasData && (
                <div data-testid="stats-order-calendar-div-14" id={`stats-order-calendar-div-14-${cell.key}`} className="mt-auto w-full space-y-0.5 text-right">
                  <p data-testid="stats-order-calendar-p-9" id={`stats-order-calendar-p-9-${cell.key}`} className={cn("text-[11px] font-medium leading-none tabular-nums", darkCell ? (brightTopCell ? "text-[#F0E3C2] dark:text-[#121211]" : "text-[#F0E3C2]") : "text-foreground")}>
                    {formatCount(orders)}
                    <span data-testid="stats-order-calendar-span-3" id={`stats-order-calendar-span-3-${cell.key}`} className={cn("hidden text-[10px] font-light sm:inline", darkCell ? (brightTopCell ? "text-[#F0E3C2]/85 dark:text-[#121211]/80" : "text-[#F0E3C2]/85") : "text-foreground/80")}>
                      {" "}
                      ออเดอร์
                    </span>
                  </p>
                  <p data-testid="stats-order-calendar-p-10" id={`stats-order-calendar-p-10-${cell.key}`} className={cn("hidden truncate text-[10px] font-light leading-none tabular-nums sm:block", darkCell ? (brightTopCell ? "text-[#F0E3C2]/90 dark:text-[#121211]/90" : "text-[#F0E3C2]/90") : "text-foreground/85")}>
                    {formatTHB(revenue)}
                  </p>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Instant floating tooltip */}
      {hovered && (
        <div data-testid="stats-order-calendar-div-15"
          id="order-calendar-tooltip"
          role="tooltip"
          className="pointer-events-none fixed z-50 w-56 max-w-[calc(100vw-1rem)] -translate-x-1/2 -translate-y-full rounded-lg border border-border bg-popover p-2.5 text-xs text-popover-foreground shadow-lg"
          style={{ left: hovered.x, top: Math.max(12, hovered.y - 8) }}
        >
          <div data-testid="stats-order-calendar-div-16" id="stats-order-calendar-div-16" className="mb-1 flex items-center justify-between border-b border-border/60 pb-1 font-semibold">
            <span data-testid="stats-order-calendar-span-4" id="stats-order-calendar-span-4" className="stats-order-calendar-span-4">{formatShortDate(hovered.date)}</span>
            <span data-testid="stats-order-calendar-span-5" id="stats-order-calendar-span-5" className="tabular-nums text-muted-foreground">
              {formatCount(hovered.orders)} ออเดอร์
            </span>
          </div>
          <div data-testid="stats-order-calendar-div-17" id="stats-order-calendar-div-17" className="flex items-center justify-between">
            <span data-testid="stats-order-calendar-span-6" id="stats-order-calendar-span-6" className="text-muted-foreground">ยอดขาย</span>
            <span data-testid="stats-order-calendar-span-7" id="stats-order-calendar-span-7" className="font-medium tabular-nums">
              {formatTHB(hovered.revenue)}
            </span>
          </div>
          {hovered.units !== undefined && (
            <div data-testid="stats-order-calendar-div-units" id="stats-order-calendar-div-units" className="flex items-center justify-between">
              <span data-testid="stats-order-calendar-span-units-lbl" id="stats-order-calendar-span-units-lbl" className="text-muted-foreground">จำนวนชิ้นที่ขาย</span>
              <span data-testid="stats-order-calendar-span-units-val" id="stats-order-calendar-span-units-val" className="font-medium tabular-nums">
                {formatCount(hovered.units)} ชิ้น
              </span>
            </div>
          )}
          {hovered.buyers.length > 0 && (
            <p data-testid="stats-order-calendar-p-11" id="stats-order-calendar-p-11" className="mt-1 border-t border-border/60 pt-1 text-[11px] text-muted-foreground">
              ผู้ซื้อ:{" "}
              {hovered.buyers
                .slice(0, 4)
                .map((b) => b.name)
                .join(", ")}
              {hovered.buyers.length > 4 ? " …" : ""}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
