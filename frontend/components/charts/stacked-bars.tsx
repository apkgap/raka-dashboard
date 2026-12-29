"use client";

import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { ChartCard, type ChartTable } from "@/components/charts/chart-card";
import {
  CHART_HEIGHTS,
  CHART_NEUTRAL,
  type ChartHeight,
  MAX_STACK_SERIES,
  OTHER_PREFIX,
  type ValueKind,
  a11yProps,
  formatAxis,
  formatValue,
  kindFor,
  seriesColor,
  seriesConfig,
  toDisplay,
} from "@/components/charts/theme";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

export type StackedSeries = {
  label: string;
  valueKind?: ValueKind;
};

export type StackedRow = {
  label: string;
  values: number[];
};

export type StackedBarsProps = {
  title: string;
  description?: string;
  caveat?: string;
  rows: StackedRow[];
  series: StackedSeries[];
  height?: ChartHeight;
  emptyMessage?: string;
  labelWidth?: number;
  onSelect?: (label: string) => void;
};

/**
 * Form #3 — stacked bar. Shows what a total is made of. A stack beyond four
 * layers cannot be read, so the smallest layers collapse into "อื่น ๆ (n)".
 */
export function StackedBars({
  title,
  description,
  caveat,
  rows,
  series,
  height = "md",
  emptyMessage = "ยังไม่มีข้อมูลในช่วงนี้",
  labelWidth = 64,
  onSelect,
}: StackedBarsProps) {
  const { effectiveSeries, effectiveRows, mergedCount } = useMemo(() => {
    if (series.length <= MAX_STACK_SERIES) {
      return { effectiveSeries: series, effectiveRows: rows, mergedCount: 0 };
    }

    const totals = series.map((_, index) =>
      rows.reduce((sum, row) => sum + (row.values[index] ?? 0), 0),
    );
    const ranked = totals
      .map((total, index) => ({ total, index }))
      .sort((left, right) => right.total - left.total);
    const keep = ranked.slice(0, MAX_STACK_SERIES).map((entry) => entry.index);
    const merged = ranked.slice(MAX_STACK_SERIES).map((entry) => entry.index);

    // Keep the existing colour of each surviving layer instead of recolouring,
    // so the same category reads the same way in every chart.
    const nextSeries = keep.map((index) => series[index]);
    nextSeries.push({
      label: `${OTHER_PREFIX} (${merged.length})`,
      valueKind: series[0]?.valueKind,
    });

    const nextRows = rows.map((row) => ({
      label: row.label,
      values: [
        ...keep.map((index) => row.values[index] ?? 0),
        merged.reduce((sum, index) => sum + (row.values[index] ?? 0), 0),
      ],
    }));

    return {
      effectiveSeries: nextSeries,
      effectiveRows: nextRows,
      mergedCount: merged.length,
    };
  }, [rows, series]);

  const kinds = useMemo(() => {
    const map: Record<string, ValueKind> = {};
    effectiveSeries.forEach((entry, index) => {
      map[`v${index}`] = entry.valueKind ?? "count";
    });
    return map;
  }, [effectiveSeries]);

  const config = useMemo(
    () =>
      seriesConfig(
        effectiveSeries.map((entry, index) => ({
          key: `v${index}`,
          label: entry.label,
          // The merged layer is always the neutral, never a sixth colour.
          color:
            mergedCount > 0 && index === effectiveSeries.length - 1
              ? CHART_NEUTRAL
              : seriesColor(index),
        })),
      ),
    [effectiveSeries, mergedCount],
  );

  const data = useMemo(
    () =>
      effectiveRows.map((row) => {
        const entry: Record<string, string | number> = { label: row.label };
        effectiveSeries.forEach((seriesEntry, index) => {
          entry[`v${index}`] = toDisplay(
            kinds[`v${index}`] ?? "count",
            row.values[index] ?? 0,
          );
        });
        return entry;
      }),
    [effectiveRows, effectiveSeries, kinds],
  );

  const total = useMemo(
    () =>
      data.reduce(
        (sum, row) =>
          sum +
          effectiveSeries.reduce(
            (inner, _entry, index) => inner + Number(row[`v${index}`] ?? 0),
            0,
          ),
        0,
      ),
    [data, effectiveSeries],
  );

  const table = useMemo<ChartTable>(() => {
    const columns = ["ช่วง", ...effectiveSeries.map((entry) => entry.label), "รวม"];
    return {
      columns,
      rows: data.map((row) => [
        String(row.label),
        ...effectiveSeries.map((entry, index) =>
          formatValue(entry.valueKind ?? "count", Number(row[`v${index}`] ?? 0)),
        ),
        formatValue(
          effectiveSeries[0]?.valueKind ?? "count",
          effectiveSeries.reduce(
            (sum, _entry, index) => sum + Number(row[`v${index}`] ?? 0),
            0,
          ),
        ),
      ]),
    };
  }, [data, effectiveSeries]);

  const ariaLabel =
    data.length === 0
      ? `${title}: ยังไม่มีข้อมูล`
      : `${title}: ${data.length} ช่วง รวมทั้งหมด ${formatValue(
          effectiveSeries[0]?.valueKind ?? "count",
          total,
        )} จาก ${effectiveSeries.length} ชั้น`;

  const isEmpty = data.length === 0;
  const mergedCaveat =
    mergedCount > 0
      ? `ชั้นข้อมูลเล็ก ${mergedCount} ชั้นถูกรวมเป็น "${OTHER_PREFIX} (${mergedCount})" เพื่อไม่ให้กราฟมีเกิน ${MAX_STACK_SERIES} ชั้น`
      : undefined;

  return (
    <ChartCard
      title={title}
      description={description}
      caveat={[caveat, mergedCaveat].filter(Boolean).join(" · ") || undefined}
      empty={isEmpty ? emptyMessage : undefined}
      table={isEmpty ? undefined : table}
    >
      {!isEmpty ? (
        <ChartContainer data-testid="charts-stacked-bars-ChartContainer-1" id="charts-stacked-bars-ChartContainer-1"
          config={config}
          className={`${CHART_HEIGHTS[height]} w-full`}
          {...a11yProps(ariaLabel)}
        >
          <BarChart
            data={data}
            margin={{ left: 4, right: 8, top: 8, bottom: 4 }}
            className={onSelect ? "cursor-pointer" : undefined}
            onClick={(state) => {
              if (onSelect && typeof state?.activeLabel === "string") {
                onSelect(state.activeLabel);
              }
            }}
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={24}
              tick={{ fontSize: 11 }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={labelWidth}
              allowDecimals={false}
              tickFormatter={(value: number) =>
                formatAxis(effectiveSeries[0]?.valueKind ?? "count", value)
              }
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  formatter={(value, _name, item) =>
                    formatValue(kindFor(kinds, item?.dataKey), Number(value))
                  }
                />
              }
            />
            <ChartLegend data-testid="charts-stacked-bars-ChartLegend-1" id="charts-stacked-bars-ChartLegend-1" className="charts-stacked-bars-ChartLegend-1" content={<ChartLegendContent />} />
            {effectiveSeries.map((entry, index) => (
              <Bar
                key={entry.label}
                dataKey={`v${index}`}
                stackId="stack"
                fill={`var(--color-v${index})`}
                radius={
                  index === effectiveSeries.length - 1 ? [3, 3, 0, 0] : undefined
                }
              />
            ))}
          </BarChart>
        </ChartContainer>
      ) : null}
    </ChartCard>
  );
}