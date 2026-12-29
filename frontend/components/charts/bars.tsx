"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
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

export type BarSeries = {
  label: string;
  valueKind?: ValueKind;
};

export type BarRow = {
  label: string;
  values: number[];
};

export type BarsChartProps = {
  title: string;
  description?: string;
  caveat?: string;
  rows: BarRow[];
  series: BarSeries[];
  orientation?: "vertical" | "horizontal";
  /** "desc" is the default: a comparison is read largest first. */
  sort?: "desc" | "none";
  height?: ChartHeight;
  labelWidth?: number;
  emptyMessage?: string;
  onRowClick?: (label: string, index: number) => void;
};

function total(row: BarRow): number {
  return row.values.reduce((sum, value) => sum + value, 0);
}

/**
 * Form #2 — bar. Compares categories, so it sorts largest first unless the
 * caller says the order carries meaning (grades A–F).
 */
export function BarsChart({
  title,
  description,
  caveat,
  rows,
  series,
  orientation = "vertical",
  sort = "desc",
  height = "md",
  labelWidth = 96,
  emptyMessage = "ยังไม่มีข้อมูลในช่วงนี้",
  onRowClick,
}: BarsChartProps) {
  const kinds = useMemo(() => {
    const map: Record<string, ValueKind> = {};
    series.forEach((entry, index) => {
      map[`v${index}`] = entry.valueKind ?? "count";
    });
    return map;
  }, [series]);

  const primaryKind = series[0]?.valueKind ?? "count";

  const data = useMemo(() => {
    const ordered = rows.map((row) => ({ ...row }));
    if (sort === "desc") {
      ordered.sort((left, right) => total(right) - total(left));
    }
    return ordered.map((row) => {
      const entry: Record<string, string | number> = { label: row.label };
      for (let index = 0; index < series.length; index += 1) {
        entry[`v${index}`] = toDisplay(
          kinds[`v${index}`] ?? "count",
          row.values[index] ?? 0,
        );
      }
      return entry;
    });
  }, [kinds, rows, series, sort]);

  const config = useMemo(
    () =>
      seriesConfig(
        series.map((entry, index) => ({
          key: `v${index}`,
          label: entry.label,
        })),
      ),
    [series],
  );

  const table = useMemo<ChartTable>(() => {
    const columns = ["หมวด", ...series.map((entry) => entry.label)];
    return {
      columns,
      rows: data.map((row) => [
        String(row.label),
        ...series.map((entry, index) =>
          formatValue(
            entry.valueKind ?? "count",
            Number(row[`v${index}`] ?? 0),
          ),
        ),
      ]),
    };
  }, [data, series]);

  const top = data.length > 0 ? data[0] : null;
  const ariaLabel =
    top === null
      ? `${title}: ยังไม่มีข้อมูล`
      : `${title}: ${data.length} หมวด มากที่สุด ${top.label} ${formatValue(
          primaryKind,
          Number(top.v0 ?? 0),
        )}`;

  const isEmpty = data.length === 0;
  const horizontal = orientation === "horizontal";

  return (
    <ChartCard
      title={title}
      description={description}
      caveat={caveat}
      empty={isEmpty ? emptyMessage : undefined}
      table={isEmpty ? undefined : table}
    >
      {!isEmpty ? (
        <ChartContainer data-testid="charts-bars-ChartContainer-1" id="charts-bars-ChartContainer-1"
          config={config}
          className={`${CHART_HEIGHTS[height]} w-full`}
          {...a11yProps(ariaLabel)}
        >
          {horizontal ? (
            <BarChart
              data={data}
              layout="vertical"
              margin={{ left: 4, right: 24, top: 8, bottom: 4 }}
            >
              <CartesianGrid horizontal={false} />
              <XAxis
                type="number"
                tickLine={false}
                axisLine={false}
                allowDecimals={primaryKind !== "count"}
                tickFormatter={(value: number) => formatAxis(primaryKind, value)}
              />
              <YAxis
                type="category"
                dataKey="label"
                tickLine={false}
                axisLine={false}
                width={labelWidth}
                tick={{ fontSize: 11 }}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value, _name, item) =>
                      formatValue(
                        kindFor(kinds, item?.dataKey),
                        Number(value),
                      )
                    }
                  />
                }
              />
              {series.length > 1 ? (
                <ChartLegend data-testid="charts-bars-ChartLegend-1" id="charts-bars-ChartLegend-1" className="charts-bars-ChartLegend-1" content={<ChartLegendContent />} />
              ) : null}
              {series.map((entry, index) => (
                <Bar
                  key={entry.label}
                  dataKey={`v${index}`}
                  fill={seriesColor(index)}
                  radius={[0, 4, 4, 0]}
                  className={onRowClick ? "cursor-pointer" : undefined}
                  onClick={(datum, barIndex) => {
                    if (!onRowClick) {
                      return;
                    }
                    const payload = (datum as { payload?: { label?: unknown } })
                      ?.payload;
                    const label =
                      typeof payload?.label === "string"
                        ? payload.label
                        : String(data[barIndex]?.label ?? "");
                    if (label) {
                      onRowClick(label, barIndex);
                    }
                  }}
                />
              ))}
            </BarChart>
          ) : (
            <BarChart data={data} margin={{ left: 4, right: 8, top: 12 }}>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
                minTickGap={20}
                tick={{ fontSize: 11 }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={64}
                allowDecimals={primaryKind !== "count"}
                tickFormatter={(value: number) => formatAxis(primaryKind, value)}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value, _name, item) =>
                      formatValue(
                        kindFor(kinds, item?.dataKey),
                        Number(value),
                      )
                    }
                  />
                }
              />
              {series.length > 1 ? (
                <ChartLegend data-testid="charts-bars-ChartLegend-2" id="charts-bars-ChartLegend-2" className="charts-bars-ChartLegend-2" content={<ChartLegendContent />} />
              ) : null}
              {series.map((entry, index) => (
                <Bar
                  key={entry.label}
                  dataKey={`v${index}`}
                  fill={seriesColor(index)}
                  radius={[3, 3, 0, 0]}
                  className={onRowClick ? "cursor-pointer" : undefined}
                  onClick={(datum, barIndex) => {
                    if (!onRowClick) {
                      return;
                    }
                    const payload = (datum as { payload?: { label?: unknown } })
                      ?.payload;
                    const label =
                      typeof payload?.label === "string"
                        ? payload.label
                        : String(data[barIndex]?.label ?? "");
                    if (label) {
                      onRowClick(label, barIndex);
                    }
                  }}
                />
              ))}
            </BarChart>
          )}
        </ChartContainer>
      ) : null}
    </ChartCard>
  );
}