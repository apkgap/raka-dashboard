"use client";

import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";

import { ChartCard, type ChartTable } from "@/components/charts/chart-card";
import {
  CHART_HEIGHTS,
  CHART_NEGATIVE,
  CHART_POSITIVE,
  CHART_TOTAL,
  CHART_TRANSPARENT,
  type ChartHeight,
  type ValueKind,
  a11yProps,
  formatAxis,
  formatValue,
  toDisplay,
} from "@/components/charts/theme";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

export type WaterfallStep = {
  label: string;
  /** Signed change against the previous step, in satang for money. */
  delta: number;
  /** Closing balance. The step that carries this is drawn as a total bar. */
  total?: number;
};

export type WaterfallChartProps = {
  title: string;
  description?: string;
  caveat?: string;
  steps: WaterfallStep[];
  valueKind?: ValueKind;
  height?: ChartHeight;
  emptyMessage?: string;
};

type Row = {
  label: string;
  base: number;
  value: number;
  fill: string;
  balance: number;
  delta: number;
};

const TOLERANCE_BAHT = 0.01;

/**
 * Form #11 — waterfall. Walks from revenue down to profit and asserts that the
 * steps really add up to the reported total. When they do not, the difference
 * is printed as a caveat instead of a bridge that silently lies.
 */
export function WaterfallChart({
  title,
  description,
  caveat,
  steps,
  valueKind = "baht",
  height = "md",
  emptyMessage = "ยังไม่มีข้อมูลในช่วงนี้",
}: WaterfallChartProps) {
  const { rows, bridge, reported, difference } = useMemo(() => {
    const built: Row[] = [];
    const scale = (value: number) => toDisplay(valueKind, value);
    let running = 0;
    let totalStep: number | null = null;

    for (const step of steps) {
      if (typeof step.total === "number") {
        const total = scale(step.total);
        totalStep = total;
        built.push({
          label: step.label,
          base: 0,
          value: Math.abs(total),
          fill: CHART_TOTAL,
          balance: total,
          delta: scale(step.delta),
        });
        continue;
      }
      const delta = scale(step.delta);
      const start = running;
      running += delta;
      built.push({
        label: step.label,
        base: Math.min(start, running),
        value: Math.abs(delta),
        fill: delta < 0 ? CHART_NEGATIVE : CHART_POSITIVE,
        balance: running,
        delta,
      });
    }

    const declared = totalStep ?? running;
    const diff = running - declared;
    const tolerance = valueKind === "baht" ? TOLERANCE_BAHT : 0;
    return {
      rows: built,
      bridge: running,
      reported: declared,
      difference: Math.abs(diff) <= tolerance ? 0 : diff,
    };
  }, [steps, valueKind]);

  const data = useMemo(
    () =>
      rows.map((row) => ({
        label: row.label,
        base: row.base,
        value: row.value,
        fill: row.fill,
        delta: row.delta,
        balance: row.balance,
      })),
    [rows],
  );

  const table = useMemo<ChartTable>(
    () => ({
      columns: ["ขั้น", "เปลี่ยนแปลง", "ยอดคงเหลือ"],
      rows: data.map((row) => [
        row.label,
        formatValue(valueKind, row.delta),
        formatValue(valueKind, row.balance),
      ]),
    }),
    [data, valueKind],
  );

  const mismatchCaveat =
    difference !== 0
      ? `ผลรวมของทุกขั้นได้ ${formatValue(
          valueKind,
          bridge,
        )} แต่ยอดรวมที่รายงานคือ ${formatValue(
          valueKind,
          reported,
        )} ต่างกัน ${formatValue(valueKind, difference)} — ตัวเลขที่ API แยกมาไม่ครบ จึงแสดงส่วนต่างไว้แทนการวาดสะพานที่ผิด`
      : undefined;

  const ariaLabel =
    data.length === 0
      ? `${title}: ยังไม่มีข้อมูล`
      : `${title}: ${data.length} ขั้น เริ่มจาก ${formatValue(
          valueKind,
          data[0].balance,
        )} เหลือ ${formatValue(valueKind, reported)}${
          difference !== 0 ? " (มียอดไม่ตรง)" : ""
        }`;

  const isEmpty = data.length === 0;

  return (
    <ChartCard
      title={title}
      description={description}
      caveat={
        [caveat, mismatchCaveat].filter(Boolean).join(" · ") || undefined
      }
      empty={isEmpty ? emptyMessage : undefined}
      table={isEmpty ? undefined : table}
    >
      {!isEmpty ? (
        <ChartContainer data-testid="charts-waterfall-ChartContainer-1" id="charts-waterfall-ChartContainer-1"
          config={{}}
          className={`${CHART_HEIGHTS[height]} w-full`}
          {...a11yProps(ariaLabel)}
        >
          <BarChart data={data} margin={{ left: 4, right: 8, top: 12, bottom: 4 }}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              interval={0}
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
            <Bar
              dataKey="base"
              stackId="waterfall"
              fill={CHART_TRANSPARENT}
              tooltipType="none"
            />
            <Bar dataKey="value" stackId="waterfall" radius={[3, 3, 0, 0]}>
              {data.map((row) => (
                <Cell key={row.label} fill={row.fill} />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
      ) : null}
    </ChartCard>
  );
}