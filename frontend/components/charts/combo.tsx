"use client";

import { useMemo } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from "recharts";

import { ChartCard, type ChartTable } from "@/components/charts/chart-card";
import {
  CHART_AXIS,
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

export type ComboRow = {
  x: string;
  bar: number;
  line: number;
};

export type ComboChartProps = {
  title: string;
  description?: string;
  caveat?: string;
  rows: ComboRow[];
  barLabel: string;
  lineLabel: string;
  barKind?: ValueKind;
  lineKind?: ValueKind;
  height?: ChartHeight;
  emptyMessage?: string;
  onSelect?: (label: string) => void;
};

const AXIS_LABEL_STYLE = { fontSize: 10, fill: CHART_AXIS };

/**
 * Form #10 — combo. A quantity as bars and a rate as a line, on separate axes
 * with the unit written next to each axis so the two scales are never confused.
 */
export function ComboChart({
  title,
  description,
  caveat,
  rows,
  barLabel,
  lineLabel,
  barKind = "baht",
  lineKind = "percent",
  height = "md",
  emptyMessage = "ยังไม่มีข้อมูลในช่วงนี้",
  onSelect,
}: ComboChartProps) {
  const data = useMemo(
    () =>
      rows.map((row) => ({
        x: row.x,
        bar: toDisplay(barKind, row.bar),
        line: toDisplay(lineKind, row.line),
      })),
    [barKind, lineKind, rows],
  );

  const config = useMemo(
    () => ({
      bar: { label: barLabel, color: seriesColor(0) },
      line: { label: lineLabel, color: seriesColor(2) },
    }),
    [barLabel, lineLabel],
  );

  const table = useMemo<ChartTable>(
    () => ({
      columns: ["ช่วง", barLabel, lineLabel],
      rows: data.map((row) => [
        row.x,
        formatValue(barKind, row.bar),
        formatValue(lineKind, row.line),
      ]),
    }),
    [barKind, barLabel, data, lineKind, lineLabel],
  );

  const peak = data.reduce<{ x: string; bar: number } | null>(
    (best, row) => (best === null || row.bar > best.bar ? { x: row.x, bar: row.bar } : best),
    null,
  );

  const ariaLabel =
    peak === null
      ? `${title}: ยังไม่มีข้อมูล`
      : `${title}: ${data.length} ช่วง ${barLabel} สูงสุด ${peak.x} ${formatValue(
          barKind,
          peak.bar,
        )} พร้อม ${lineLabel} ในแกนขวา`;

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
        <ChartContainer data-testid="charts-combo-ChartContainer-1" id="charts-combo-ChartContainer-1"
          config={config}
          className={`${CHART_HEIGHTS[height]} w-full`}
          {...a11yProps(ariaLabel)}
        >
          <ComposedChart
            data={data}
            margin={{ left: 8, right: 8, top: 12, bottom: 4 }}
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
              interval="preserveStartEnd"
              minTickGap={24}
              tick={{ fontSize: 11 }}
            />
            <YAxis
              yAxisId="left"
              tickLine={false}
              axisLine={false}
              width={72}
              tickFormatter={(value: number) => formatAxis(barKind, value)}
              label={{
                value: barLabel,
                angle: -90,
                position: "insideLeft",
                style: AXIS_LABEL_STYLE,
              }}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              tickLine={false}
              axisLine={false}
              width={56}
              tickFormatter={(value: number) => formatAxis(lineKind, value)}
              label={{
                value: lineLabel,
                angle: 90,
                position: "insideRight",
                style: AXIS_LABEL_STYLE,
              }}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  formatter={(value, _name, item) =>
                    formatValue(
                      String(item?.dataKey) === "line" ? lineKind : barKind,
                      Number(value),
                    )
                  }
                />
              }
            />
            <ChartLegend data-testid="charts-combo-ChartLegend-1" id="charts-combo-ChartLegend-1" className="charts-combo-ChartLegend-1" content={<ChartLegendContent />} />
            <Bar
              yAxisId="left"
              dataKey="bar"
              fill="var(--color-bar)"
              radius={[3, 3, 0, 0]}
            />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="line"
              stroke="var(--color-line)"
              strokeWidth={2}
              dot={{ r: 2 }}
            />
          </ComposedChart>
        </ChartContainer>
      ) : null}
    </ChartCard>
  );
}