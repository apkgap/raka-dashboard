"use client";

import { useMemo } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

import { BarsChart } from "@/components/charts/bars";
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

export type LinePoint = {
  x: string;
  y: number;
};

export type LineChartTrendProps = {
  title: string;
  description?: string;
  caveat?: string;
  points: LinePoint[];
  label: string;
  valueKind?: ValueKind;
  compare?: {
    label: string;
    points: LinePoint[];
  };
  height?: ChartHeight;
  emptyMessage?: string;
  /** Minimum points for a line; below it the chart falls back to bars. */
  minPoints?: number;
  onSelect?: (label: string) => void;
};

/**
 * Form #1 — line. For a series the eye should not read as an area (margin %,
 * growth rate). Under three points a line invents a shape, so it drops to bars.
 */
export function LineChartTrend({
  title,
  description,
  caveat,
  points,
  label,
  valueKind = "count",
  compare,
  height = "md",
  emptyMessage = "ยังไม่มีข้อมูลในช่วงนี้",
  minPoints = 3,
  onSelect,
}: LineChartTrendProps) {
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
    const columns = compare
      ? ["ช่วง", label, compare.label]
      : ["ช่วง", label];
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
    (best, row) => (best === null || Number(row.y) > best.y ? { x: row.x, y: Number(row.y) } : best),
    null,
  );

  const ariaLabel =
    highest === null
      ? `${title}: ยังไม่มีข้อมูล`
      : `${title}: ${data.length} ช่วง สูงสุด ${highest.x} ${formatValue(valueKind, highest.y)}`;

  if (data.length > 0 && data.length < minPoints) {
    return (
      <BarsChart
        title={title}
        description={description}
        caveat={`จุดข้อมูลมี ${data.length} จุด (น้อยกว่า ${minPoints}) จึงแสดงเป็นแท่งแทนเส้น เพื่อไม่ให้อ่านแนวโน้มเกินจริง`}
        rows={points.map((point) => ({ label: point.x, values: [point.y] }))}
        series={[{ label, valueKind }]}
        height={height}
        emptyMessage={emptyMessage}
        onRowClick={onSelect ? (rowLabel) => onSelect(rowLabel) : undefined}
      />
    );
  }

  const isEmpty = data.length === 0;

  return (
    <ChartCard
      title={title}
      description={description}
      caveat={caveat}
      empty={isEmpty ? emptyMessage : undefined}
      table={isEmpty ? undefined : table}
    >
      {!isEmpty ? (
        <ChartContainer data-testid="charts-line-trend-ChartContainer-1" id="charts-line-trend-ChartContainer-1"
          config={chartConfig}
          className={`${CHART_HEIGHTS[height]} w-full`}
          {...a11yProps(ariaLabel)}
        >
          <LineChart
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
            {compare ? <ChartLegend data-testid="charts-line-trend-ChartLegend-1" id="charts-line-trend-ChartLegend-1" className="charts-line-trend-ChartLegend-1" content={<ChartLegendContent />} /> : null}
            <Line
              type="monotone"
              dataKey="y"
              stroke="var(--color-y)"
              strokeWidth={2}
              dot={{ r: 2 }}
              activeDot={{ r: 4 }}
            />
            {compare ? (
              <Line
                type="monotone"
                dataKey="compare"
                stroke="var(--color-compare)"
                strokeWidth={2}
                dot={{ r: 2 }}
                activeDot={{ r: 4 }}
              />
            ) : null}
          </LineChart>
        </ChartContainer>
      ) : null}
    </ChartCard>
  );
}