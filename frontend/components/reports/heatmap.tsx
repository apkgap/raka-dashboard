"use client";

import { useMemo } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCount, formatShortDate, formatTHB } from "@/lib/format";
import type { ActivityDayPoint, WeekdayHourPoint } from "@/types/api";

const WEEKDAY_LABELS = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];
const STEPS = [0, 0.15, 0.3, 0.5, 0.75, 1];

function stepFor(value: number, max: number): number {
  if (value <= 0 || max <= 0) {
    return 0;
  }
  return Math.min(STEPS.length - 1, Math.ceil((value / max) * (STEPS.length - 1)));
}

function cellStyle(step: number) {
  if (step === 0) {
    return { backgroundColor: "hsl(var(--muted))" };
  }
  return {
    backgroundColor: `hsl(var(--primary) / ${STEPS[step]})`,
  };
}

function Legend() {
  return (
    <div data-testid="reports-heatmap-div-1" className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span data-testid="reports-heatmap-span-1">น้อย</span>
      {STEPS.map((step, index) => (
        <span data-testid="reports-heatmap-span-2"
          key={step}
          className="h-3 w-3 rounded-[3px]"
          style={cellStyle(index)}
          aria-hidden
        />
      ))}
      <span data-testid="reports-heatmap-span-3">มาก</span>
    </div>
  );
}

export function ActivityCalendarHeatmap({ days }: { days: ActivityDayPoint[] }) {
  const { weeks, max, total, busiest } = useMemo(() => {
    const byDay = new Map(days.map((row) => [row.day, row]));
    if (days.length === 0) {
      return { weeks: [] as (ActivityDayPoint | null)[][], max: 0, total: 0, busiest: null };
    }

    const sorted = [...days].sort((left, right) => left.day.localeCompare(right.day));
    const first = new Date(`${sorted[0].day}T00:00:00`);
    const last = new Date(`${sorted[sorted.length - 1].day}T00:00:00`);

    const startOffset = (first.getDay() + 6) % 7;
    const cursor = new Date(first);
    cursor.setDate(cursor.getDate() - startOffset);

    const built: (ActivityDayPoint | null)[][] = [];
    let column: (ActivityDayPoint | null)[] = [];
    let maxRevenue = 0;
    let revenueTotal = 0;
    let busiestDay: ActivityDayPoint | null = null;

    while (cursor <= last) {
      const key = cursor.toISOString().slice(0, 10);
      const row = byDay.get(key) ?? null;
      if (row) {
        maxRevenue = Math.max(maxRevenue, row.revenue_satang);
        revenueTotal += row.revenue_satang;
        if (!busiestDay || row.orders_count > busiestDay.orders_count) {
          busiestDay = row;
        }
      }
      column.push(row);
      if (column.length === 7) {
        built.push(column);
        column = [];
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    if (column.length > 0) {
      built.push(column);
    }

    return { weeks: built, max: maxRevenue, total: revenueTotal, busiest: busiestDay };
  }, [days]);

  return (
    <Card>
      <CardHeader>
        <div data-testid="reports-heatmap-div-2" className="flex flex-wrap items-center justify-between gap-2">
          <div data-testid="reports-heatmap-div-3">
            <CardTitle>ปฏิทินยอดขาย</CardTitle>
            <CardDescription>
              แต่ละช่องคือหนึ่งวัน สีเข้มคือรายได้มาก
              {total > 0 ? ` · รวม ${formatTHB(total)}` : ""}
            </CardDescription>
          </div>
          <Legend />
        </div>
      </CardHeader>
      <CardContent>
        {weeks.length === 0 ? (
          <p data-testid="reports-heatmap-p-1" className="py-10 text-center text-sm text-muted-foreground">
            ยังไม่มีข้อมูลรายวันในช่วงนี้
          </p>
        ) : (
          <div data-testid="reports-heatmap-div-4" className="flex gap-3 overflow-x-auto pb-2">
            <div data-testid="reports-heatmap-div-5" className="grid grid-rows-7 gap-1 pt-5 text-[10px] text-muted-foreground">
              {WEEKDAY_LABELS.map((label) => (
                <span data-testid="reports-heatmap-span-4" key={label} className="h-3 leading-3">
                  {label}
                </span>
              ))}
            </div>
            <div data-testid="reports-heatmap-div-6" className="flex gap-1">
              {weeks.map((week, weekIndex) => (
                <div data-testid="reports-heatmap-div-7" key={weekIndex} className="grid grid-rows-7 gap-1">
                  {week.map((day, dayIndex) => (
                    <div data-testid="reports-heatmap-div-8"
                      key={`${weekIndex}-${dayIndex}`}
                      className="h-3 w-3 rounded-[3px] border border-black/5"
                      style={cellStyle(day ? stepFor(day.revenue_satang, max) : 0)}
                      title={
                        day
                          ? `${formatShortDate(day.day)} · ${formatCount(day.orders_count)} ออเดอร์ · ${formatTHB(day.revenue_satang)}`
                          : undefined
                      }
                      aria-label={
                        day
                          ? `${day.day}: ${day.orders_count} ออเดอร์`
                          : undefined
                      }
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
        {busiest ? (
          <p data-testid="reports-heatmap-p-2" className="mt-3 text-xs text-muted-foreground">
            วันที่ขายดีที่สุด {formatShortDate(busiest.day)} ·{" "}
            {formatCount(busiest.orders_count)} ออเดอร์
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function WeekdayHourHeatmap({ buckets }: { buckets: WeekdayHourPoint[] }) {
  const { grid, max } = useMemo(() => {
    const grid: number[][] = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
    let peak = 0;
    for (const bucket of buckets) {
      if (bucket.weekday < 0 || bucket.weekday > 6) continue;
      if (bucket.hour < 0 || bucket.hour > 23) continue;
      grid[bucket.weekday][bucket.hour] = bucket.orders_count;
      peak = Math.max(peak, bucket.orders_count);
    }
    return { grid, max: peak };
  }, [buckets]);

  const hours = useMemo(() => Array.from({ length: 24 }, (_, hour) => hour), []);
  const hasData = max > 0;

  return (
    <Card>
      <CardHeader>
        <div data-testid="reports-heatmap-div-9" className="flex flex-wrap items-center justify-between gap-2">
          <div data-testid="reports-heatmap-div-10">
            <CardTitle>ช่วงเวลาที่ปิดการขาย</CardTitle>
            <CardDescription>
              วันในสัปดาห์ × ชั่วโมง (เวลาไทย) จากจำนวนออเดอร์
            </CardDescription>
          </div>
          <Legend />
        </div>
      </CardHeader>
      <CardContent>
        {!hasData ? (
          <p data-testid="reports-heatmap-p-3" className="py-10 text-center text-sm text-muted-foreground">
            ยังไม่มีข้อมูลเพียงพอสำหรับ heatmap
          </p>
        ) : (
          <div data-testid="reports-heatmap-div-11" className="overflow-x-auto">
            <div data-testid="reports-heatmap-div-12" className="min-w-[640px]">
              <div data-testid="reports-heatmap-div-13" className="mb-1 grid grid-cols-[28px_repeat(24,minmax(0,1fr))] gap-0.5 text-[10px] text-muted-foreground">
                <span data-testid="reports-heatmap-span-5" />
                {hours.map((hour) => (
                  <span data-testid="reports-heatmap-span-6" key={hour} className="text-center">
                    {hour % 3 === 0 ? hour : ""}
                  </span>
                ))}
              </div>
              {grid.map((row, weekday) => (
                <div data-testid="reports-heatmap-div-14"
                  key={weekday}
                  className="mb-0.5 grid grid-cols-[28px_repeat(24,minmax(0,1fr))] items-center gap-0.5"
                >
                  <span data-testid="reports-heatmap-span-7" className="text-[10px] text-muted-foreground">
                    {WEEKDAY_LABELS[weekday]}
                  </span>
                  {row.map((count, hour) => (
                    <div data-testid="reports-heatmap-div-15"
                      key={hour}
                      className="h-4 rounded-[2px] border border-black/5"
                      style={cellStyle(stepFor(count, max))}
                      title={`${WEEKDAY_LABELS[weekday]} ${hour}:00 · ${formatCount(count)} ออเดอร์`}
                      aria-label={`${WEEKDAY_LABELS[weekday]} ${hour} นาฬิกา ${count} ออเดอร์`}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}