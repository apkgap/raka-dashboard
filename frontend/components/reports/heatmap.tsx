"use client";

import { useMemo } from "react";

import { GridHeatmap, type HeatCell, type HeatKey } from "@/components/charts/heatmap";
import { formatCount, formatShortDate } from "@/lib/format";
import type { ActivityDayPoint, WeekdayHourPoint } from "@/types/api";

const WEEKDAY_LABELS = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];

/**
 * Calendar layout on top of the kit's matrix heatmap: rows are weekdays, the
 * columns are ISO weeks, and each cell carries the real date plus the numbers.
 */
export function ActivityCalendarHeatmap({ days }: { days: ActivityDayPoint[] }) {
  const { rows, cols, cells, total, busiest } = useMemo(() => {
    const weekdayRows: HeatKey[] = WEEKDAY_LABELS.map((label, index) => ({
      key: String(index),
      label,
    }));

    if (days.length === 0) {
      return {
        rows: weekdayRows,
        cols: [] as HeatKey[],
        cells: [] as HeatCell[],
        total: 0,
        busiest: null as ActivityDayPoint | null,
      };
    }

    const byDay = new Map(days.map((day) => [day.day, day]));
    const sorted = [...days].sort((left, right) => left.day.localeCompare(right.day));
    const first = new Date(`${sorted[0].day}T00:00:00`);
    const last = new Date(`${sorted[sorted.length - 1].day}T00:00:00`);
    const startOffset = (first.getDay() + 6) % 7;
    const cursor = new Date(first);
    cursor.setDate(cursor.getDate() - startOffset);

    const weekKeys: HeatKey[] = [];
    const grid: HeatCell[] = [];
    let revenueTotal = 0;
    let busiestDay: ActivityDayPoint | null = null;
    let weekIndex = 0;

    while (cursor <= last) {
      const weekday = (cursor.getDay() + 6) % 7;
      if (weekday === 0) {
        weekKeys.push({ key: `w${weekIndex}`, label: "" });
      }
      const key = cursor.toISOString().slice(0, 10);
      const day = byDay.get(key) ?? null;
      if (day) {
        revenueTotal += day.revenue_satang;
        if (!busiestDay || day.orders_count > busiestDay.orders_count) {
          busiestDay = day;
        }
        grid.push({
          row: String(weekday),
          col: `w${weekIndex}`,
          value: day.revenue_satang,
          note: `${formatShortDate(day.day)} · ${formatCount(day.orders_count)} ออเดอร์`,
        });
      }
      if (cursor.getDay() === 0) {
        weekIndex += 1;
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    return {
      rows: weekdayRows,
      cols: weekKeys,
      cells: grid,
      total: revenueTotal,
      busiest: busiestDay,
    };
  }, [days]);

  return (
    <GridHeatmap
      title="ปฏิทินยอดขาย"
      description={
        total > 0
          ? `แต่ละช่องคือหนึ่งวัน สีเข้มคือรายได้มาก · รวมทั้งช่วง ${formatCount(
              days.length,
            )} วัน`
          : "แต่ละช่องคือหนึ่งวัน สีเข้มคือรายได้มาก"
      }
      rows={rows}
      cols={cols}
      cells={cells}
      valueKind="baht"
      rowWidth={24}
      showColLabels={false}
      cellClassName="h-3"
      caveat={
        busiest
          ? `วันที่ขายดีที่สุด ${formatShortDate(busiest.day)} · ${formatCount(
              busiest.orders_count,
            )} ออเดอร์`
          : undefined
      }
      emptyMessage="ยังไม่มีข้อมูลรายวันในช่วงนี้"
    />
  );
}

const HOUR_COLS: HeatKey[] = Array.from({ length: 24 }, (_, hour) => ({
  key: String(hour),
  label: hour % 3 === 0 ? String(hour) : "",
}));

const HOUR_ROWS: HeatKey[] = WEEKDAY_LABELS.map((label, index) => ({
  key: String(index),
  label,
}));

export function WeekdayHourHeatmap({ buckets }: { buckets: WeekdayHourPoint[] }) {
  const cells = useMemo(
    () =>
      buckets
        .filter((bucket) => bucket.weekday >= 0 && bucket.weekday <= 6)
        .filter((bucket) => bucket.hour >= 0 && bucket.hour <= 23)
        .map((bucket) => ({
          row: String(bucket.weekday),
          col: String(bucket.hour),
          value: bucket.orders_count,
          note: `${WEEKDAY_LABELS[bucket.weekday]} ${bucket.hour}:00 · ${formatCount(
            bucket.orders_count,
          )} ออเดอร์`,
        })),
    [buckets],
  );

  return (
    <GridHeatmap
      title="ช่วงเวลาที่ปิดการขาย"
      description="วันในสัปดาห์ × ชั่วโมง (เวลาไทย) จากจำนวนออเดอร์"
      rows={HOUR_ROWS}
      cols={HOUR_COLS}
      cells={cells}
      valueKind="count"
      rowWidth={24}
      cellClassName="h-4"
      emptyMessage="ยังไม่มีข้อมูลเพียงพอสำหรับ heatmap"
    />
  );
}