"use client";

import { useMemo } from "react";
import {
  CartesianGrid,
  Scatter,
  ScatterChart,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";

import { ChartCard, type ChartTable } from "@/components/charts/chart-card";
import {
  CHART_HEIGHTS,
  type ChartHeight,
  type ValueKind,
  a11yProps,
  formatAxis,
  formatValue,
  kindFor,
  seriesColor,
  toDisplay,
} from "@/components/charts/theme";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

export type ScatterDatum = {
  x: number;
  y: number;
  label: string;
  /** Optional third value that controls the dot size. */
  size?: number;
};

export type ScatterPlotProps = {
  title: string;
  description?: string;
  caveat?: string;
  rows: ScatterDatum[];
  xLabel: string;
  yLabel: string;
  xKind?: ValueKind;
  yKind?: ValueKind;
  sizeLabel?: string;
  height?: ChartHeight;
  emptyMessage?: string;
};

/**
 * Form #9 — scatter. Two measures against each other. A dot cloud shows
 * association only, so the card always says so out loud.
 */
export function ScatterPlot({
  title,
  description,
  caveat,
  rows,
  xLabel,
  yLabel,
  xKind = "count",
  yKind = "count",
  sizeLabel,
  height = "lg",
  emptyMessage = "ยังไม่มีข้อมูลในช่วงนี้",
}: ScatterPlotProps) {
  const data = useMemo(
    () =>
      rows.map((row) => ({
        ...row,
        x: toDisplay(xKind, row.x),
        y: toDisplay(yKind, row.y),
        size: row.size ?? 1,
      })),
    [rows, xKind, yKind],
  );

  const kinds = useMemo(
    () => ({ x: xKind, y: yKind }) as Record<string, ValueKind>,
    [xKind, yKind],
  );

  const table = useMemo<ChartTable>(
    () => ({
      columns: ["รายการ", xLabel, yLabel],
      rows: data.map((row) => [
        row.label,
        formatValue(xKind, row.x),
        formatValue(yKind, row.y),
      ]),
    }),
    [data, xKind, xLabel, yKind, yLabel],
  );

  const ariaLabel =
    data.length === 0
      ? `${title}: ยังไม่มีข้อมูล`
      : `${title}: ${data.length} จุด เปรียบเทียบ ${xLabel} กับ ${yLabel} · ความสัมพันธ์ไม่ใช่เหตุผล`;

  const hasData = data.length > 0;
  const sizeCaveat = sizeLabel
    ? `ขนาดจุดแสดง ${sizeLabel}`
    : undefined;

  return (
    <ChartCard
      title={title}
      description={description}
      caveat={
        [caveat, sizeCaveat, "ความสัมพันธ์ไม่ใช่เหตุผล"].filter(Boolean).join(" · ") ||
        undefined
      }
      empty={hasData ? undefined : emptyMessage}
      table={hasData ? table : undefined}
    >
      {hasData ? (
        <ChartContainer
          config={{ y: { label: yLabel, color: seriesColor(0) } }}
          className={`${CHART_HEIGHTS[height]} w-full`}
          {...a11yProps(ariaLabel)}
        >
          <ScatterChart margin={{ left: 4, right: 16, top: 12, bottom: 16 }}>
            <CartesianGrid />
            <XAxis
              type="number"
              dataKey="x"
              name="x"
              tickLine={false}
              axisLine={false}
              tickFormatter={(value: number) => formatAxis(xKind, value)}
            />
            <YAxis
              type="number"
              dataKey="y"
              name="y"
              tickLine={false}
              axisLine={false}
              width={64}
              tickFormatter={(value: number) => formatAxis(yKind, value)}
            />
            <ZAxis type="number" dataKey="size" range={[30, 200]} />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelFormatter={(_value, payload) => {
                    const point = payload?.[0]?.payload as
                      | { label?: string }
                      | undefined;
                    return point?.label ?? "";
                  }}
                  formatter={(value, _name, item) =>
                    formatValue(kindFor(kinds, item?.dataKey), Number(value))
                  }
                />
              }
            />
            <Scatter
              data={data}
              fill="var(--color-y)"
              fillOpacity={0.55}
            />
          </ScatterChart>
        </ChartContainer>
      ) : null}
    </ChartCard>
  );
}