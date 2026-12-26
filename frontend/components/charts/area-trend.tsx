"use client";

import { useMemo } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { ChartCard, type ChartTable } from "@/components/charts/chart-card";
import {
  CHART_HEIGHTS,
  type ChartHeight,
  type ValueKind,
  a11yProps,
  formatAxis,
  formatValue,
  seriesColor,
  toDisplay,
} from "@/components/charts/theme";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

export type AreaPoint = {
  x: string;
  y: number;
};

export type AreaTrendProps = {
  title: string;
  description?: string;
  caveat?: string;
  points: AreaPoint[];
  label: string;
  valueKind?: ValueKind;
  compare?: {
    label: string;
    points: AreaPoint[];
  };
  height?: ChartHeight;
  emptyMessage?: string;
  /** Area needs a real time axis and enough points to read as a shape. */
  minPoints?: number;
  onSelect?: (label: string) => void;
};

/**
 * Form #5 — area. Only for a running total over time: the filled shape is a
 * claim that the space under the line means something.
 */
export function AreaTrend({
  title,
  description,
  caveat,
  points,
  label,
  valueKind = "count",
  compare,
  height = "md",
  emptyMessage = "ยังไม่มีข้อมูลในช่วงนี้",
  /** Area needs a real time axis and enough points to read as a shape. */
  minPoints = 6,
  onSelect,
}: AreaTrendProps) {
  const data = useMemo<{ x: string; y: number; compare?: number }[]>(() => {
    if (!compare) {
      return points.map((point) => ({ x: point.x, y: toDisplay(valueKind, point.y) }));
    }
    const byX = new Map<string, { x: string; y: number; compare?: number }>();
    for (const point of points) {
      byX.set(point.x, { x: point.x, y: toDisplay(valueKind, point.y) });
    }
    for (const point of compare.points) {
      const existing = byX.get(point.x);
      byX.set(point.x, {
        x: point.x,
        y: existing?.y ?? 0,
        compare: toDisplay(valueKind, point.y),
      });
    }
    return [...byX.values()];
  }, [compare, points, valueKind]);

  const chartConfig = useMemo(
    () => ({
      y: { label, color: seriesColor(0) },
      ...(compare
        ? { compare: { label: compare.label, color: seriesColor(1) } }
        : {}),
    }),
    [compare, label],
  );

  const table = useMemo<ChartTable>(() => {
    const columns = compare ? ["ช่วง", label, compare.label] : ["ช่วง", label];
    return {
      columns,
      rows: data.map((row) => [
        row.x,
        formatValue(valueKind, Number(row.y ?? 0)),
        ...(compare ? [formatValue(valueKind, Number(row.compare ?? 0))] : []),
      ]),
    };
  }, [compare, data, label, valueKind]);

  const highest = data.reduce<{ x: string; y: number } | null>(
    (best, row) =>
      best === null || Number(row.y) > best.y
        ? { x: row.x, y: Number(row.y) }
        : best,
    null,
  );

  const ariaLabel =
    highest === null
      ? `${title}: ยังไม่มีข้อมูล`
      : `${title}: ${data.length} ช่วง สูงสุด ${highest.x} ${formatValue(
          valueKind,
          highest.y,
        )}`;

  const thinCaveat =
    data.length > 0 && data.length < minPoints
      ? `มีข้อมูล ${data.length} ช่วง (แนะนำอย่างน้อย ${minPoints} ช่วงสำหรับกราฟพื้นที่) — พิจารณาอ่านเป็นตัวเลขในตาราง`
      : undefined;
  const isEmpty = data.length === 0;

  return (
    <ChartCard
      title={title}
      description={description}
      caveat={[caveat, thinCaveat].filter(Boolean).join(" · ") || undefined}
      empty={isEmpty ? emptyMessage : undefined}
      table={isEmpty ? undefined : table}
    >
      {!isEmpty ? (
        <ChartContainer data-testid="charts-area-trend-ChartContainer-1" id="charts-area-trend-ChartContainer-1"
          config={chartConfig}
          className={`${CHART_HEIGHTS[height]} w-full`}
          {...a11yProps(ariaLabel)}
        >
          <AreaChart
            data={data}
            margin={{ left: 4, right: 12, top: 12, bottom: 4 }}
            className={onSelect ? "cursor-pointer" : undefined}
            onClick={(state) => {
              if (onSelect && typeof state?.activeLabel === "string") {
                onSelect(state.activeLabel);
              }
            }}
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="x"
              tickLine={false}
              axisLine={false}
              minTickGap={16}
              tick={{ fontSize: 11 }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={64}
              tickFormatter={(value: number) => formatAxis(valueKind, value)}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  formatter={(value) => formatValue(valueKind, Number(value))}
                />
              }
            />
            {compare ? <ChartLegend data-testid="charts-area-trend-ChartLegend-1" id="charts-area-trend-ChartLegend-1" className="charts-area-trend-ChartLegend-1" content={<ChartLegendContent />} /> : null}
            <Area
              type="monotone"
              dataKey="y"
              fill="var(--color-y)"
              fillOpacity={0.18}
              stroke="var(--color-y)"
              strokeWidth={2}
            />
            {compare ? (
              <Area
                type="monotone"
                dataKey="compare"
                fill="var(--color-compare)"
                fillOpacity={0.14}
                stroke="var(--color-compare)"
                strokeWidth={2}
              />
            ) : null}
          </AreaChart>
        </ChartContainer>
      ) : null}
    </ChartCard>
  );
}