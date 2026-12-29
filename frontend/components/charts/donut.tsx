"use client";

import { useMemo } from "react";
import { Cell, Pie, PieChart } from "recharts";

import { ChartCard, type ChartTable } from "@/components/charts/chart-card";
import {
  CHART_NEUTRAL,
  MAX_DONUT_SLICES,
  OTHER_PREFIX,
  type ValueKind,
  a11yProps,
  formatValue,
  seriesColor,
  toDisplay,
} from "@/components/charts/theme";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

export type DonutDatum = {
  label: string;
  value: number;
};

export type DonutShareProps = {
  title: string;
  description?: string;
  caveat?: string;
  rows: DonutDatum[];
  valueKind?: ValueKind;
  height?: "sm" | "md" | "lg";
  emptyMessage?: string;
  onSelect?: (label: string) => void;
};

const DONUT_HEIGHTS = {
  sm: "h-[200px] w-[200px]",
  md: "h-[240px] w-[240px]",
  lg: "h-[280px] w-[280px]",
} as const;

/**
 * Form #4 — donut. Only when the parts are a share of one whole and there are
 * at most five of them: the top four stay, everything else becomes
 * "อื่น ๆ (n)" and the label says how many were merged.
 */
export function DonutShare({
  title,
  description,
  caveat,
  rows,
  valueKind = "count",
  height = "sm",
  emptyMessage = "ยังไม่มีข้อมูลในช่วงนี้",
  onSelect,
}: DonutShareProps) {
  const { data, total, mergedCount } = useMemo(() => {
    const positive = rows
      .filter((row) => row.value > 0)
      .sort((left, right) => right.value - left.value);
    const kept = positive.slice(0, MAX_DONUT_SLICES - 1);
    const rest = positive.slice(MAX_DONUT_SLICES - 1);
    const mergedTotal = rest.reduce((sum, row) => sum + row.value, 0);
    const slices =
      rest.length > 0
        ? [
            ...kept,
            { label: `${OTHER_PREFIX} (${rest.length})`, value: mergedTotal },
          ]
        : kept;
    // Money arrives as satang: convert once here, before anything is drawn.
    const display = slices.map((slice) => ({
      ...slice,
      value: toDisplay(valueKind, slice.value),
    }));
    return {
      data: display,
      total: display.reduce((sum, row) => sum + row.value, 0),
      mergedCount: rest.length,
    };
  }, [rows, valueKind]);

  const table = useMemo<ChartTable>(
    () => ({
      columns: ["หมวด", "ค่า", "สัดส่วน"],
      rows: data.map((row) => [
        row.label,
        formatValue(valueKind, row.value),
        total > 0 ? `${((row.value / total) * 100).toFixed(1)}%` : "-",
      ]),
    }),
    [data, total, valueKind],
  );

  const top = data[0];
  const topShare = top && total > 0 ? Math.round((top.value / total) * 100) : 0;
  const ariaLabel =
    top === undefined
      ? `${title}: ยังไม่มีข้อมูล`
      : `${title}: ${data.length} หมวด รวม ${formatValue(
          valueKind,
          total,
        )} มากที่สุด ${top.label} ${topShare}%`;

  const isEmpty = data.length === 0;
  const mergedCaveat =
    mergedCount > 0
      ? `แสดง ${MAX_DONUT_SLICES - 1} อันดับแรก และรวมอีก ${mergedCount} หมวดที่เหลือเป็น "${OTHER_PREFIX} (${mergedCount})"`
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
        <div id="charts-donut-div-1" data-testid="charts-donut-div-1" className="flex min-w-0 flex-col items-center gap-5 lg:flex-row">
          <div className="relative flex w-full max-w-[240px] shrink-0 items-center justify-center">
            <ChartContainer data-testid="charts-donut-ChartContainer-1" id="charts-donut-ChartContainer-1"
              config={{}}
              className={`${DONUT_HEIGHTS[height]} aspect-square w-full max-w-[240px] shrink-0`}
              {...a11yProps(ariaLabel)}
            >
            <PieChart>
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value) => formatValue(valueKind, Number(value))}
                  />
                }
              />
              <Pie
                data={data}
                dataKey="value"
                nameKey="label"
                innerRadius="55%"
                outerRadius="88%"
                strokeWidth={2}
                className={onSelect ? "cursor-pointer" : undefined}
                onClick={(entry: { label?: string }) => {
                  if (onSelect && typeof entry?.label === "string") {
                    onSelect(entry.label);
                  }
                }}
              >
                {data.map((entry, index) => (
                  <Cell
                    key={entry.label}
                    fill={
                      mergedCount > 0 && index === data.length - 1
                        ? CHART_NEUTRAL
                        : seriesColor(index)
                    }
                  />
                ))}
              </Pie>
            </PieChart>
          </ChartContainer>
          </div>
          <ul id="charts-donut-ul-1" data-testid="charts-donut-ul-1" className="flex w-full min-w-0 flex-1 flex-col gap-1.5 text-sm">
            {data.map((row, index) => (
              <li id={`charts-donut-li-1-${row.label}`} data-testid="charts-donut-li-1" key={row.label} className="flex min-w-0 items-center gap-2">
                <span id={`charts-donut-span-1-${row.label}`} data-testid="charts-donut-span-1"
                  aria-hidden
                  className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                  style={{
                    backgroundColor:
                      mergedCount > 0 && index === data.length - 1
                        ? CHART_NEUTRAL
                        : seriesColor(index),
                  }}
                />
                {onSelect ? (
                  <button data-testid="charts-donut-button-1" id={`charts-donut-button-1-${row.label}`}
                    type="button"
                    onClick={() => onSelect(row.label)}
                    className="min-w-0 flex-1 truncate text-left text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    {row.label}
                  </button>
                ) : (
                  <span id={`charts-donut-span-2-${row.label}`} data-testid="charts-donut-span-2" className="min-w-0 flex-1 truncate text-muted-foreground">
                    {row.label}
                  </span>
                )}
                <span id={`charts-donut-span-3-${row.label}`} data-testid="charts-donut-span-3" className="shrink-0 whitespace-nowrap text-xs tabular-nums sm:text-sm">
                  {formatValue(valueKind, row.value)}
                </span>
                <span id={`charts-donut-span-4-${row.label}`} data-testid="charts-donut-span-4" className="w-11 shrink-0 text-right text-xs tabular-nums text-muted-foreground sm:w-14">
                  {total > 0 ? `${((row.value / total) * 100).toFixed(1)}%` : "-"}
                </span>
              </li>
            ))}
            <li className="mt-1 flex min-w-0 items-center gap-2 border-t border-border/70 pt-2 font-semibold text-foreground">
              <span aria-hidden className="h-2.5 w-2.5 shrink-0" />
              <span className="min-w-0 flex-1 truncate">รวมทั้งหมด</span>
              <span className="shrink-0 whitespace-nowrap text-xs tabular-nums sm:text-sm">
                {formatValue(valueKind, total)}
              </span>
              <span className="w-11 shrink-0 text-right text-xs tabular-nums text-muted-foreground sm:w-14">
                {total > 0 ? "100.0%" : "-"}
              </span>
            </li>
          </ul>
        </div>
      ) : null}
    </ChartCard>
  );
}