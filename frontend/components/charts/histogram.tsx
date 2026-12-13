"use client";

import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { ChartCard, type ChartTable } from "@/components/charts/chart-card";
import {
  CHART_HEIGHTS,
  type ChartHeight,
  a11yProps,
  formatAxis,
  formatValue,
  niceStep,
  seriesColor,
  toBaht,
} from "@/components/charts/theme";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

/** The shape `/reports/histogram` returns: bin edges and counts in satang. */
export type HistogramBin = {
  from_satang: number;
  to_satang: number;
  count: number;
};

export type HistogramProps = {
  title: string;
  description?: string;
  caveat?: string;
  /** Precomputed bins — the backend owns the edges so every screen agrees. */
  bins?: HistogramBin[];
  /** Raw values (satang when `valueKind` is "baht"); binned here if no bins. */
  values?: number[];
  binCount?: number;
  valueKind?: "baht" | "count";
  height?: ChartHeight;
  emptyMessage?: string;
};

type ComputedBin = {
  label: string;
  count: number;
  from: number;
  to: number;
};

function binLabel(kind: "baht" | "count", from: number, to: number): string {
  const format = (satang: number) =>
    formatAxis(kind, kind === "baht" ? toBaht(satang) : satang);
  return `${format(from)}–${format(to)}`;
}

/**
 * Form #8 — histogram. Shows where continuous values cluster. Either the API
 * hands over bins (preferred) or the kit builds nice-step bins itself; the
 * card always states the bin width so two screens can be compared.
 */
export function Histogram({
  title,
  description,
  caveat,
  bins,
  values,
  binCount = 12,
  valueKind = "baht",
  height = "md",
  emptyMessage = "ยังไม่มีข้อมูลในช่วงนี้",
}: HistogramProps) {
  const { data, binWidth, fromApi } = useMemo(() => {
    const provided = (bins ?? []).filter((bin) => bin.to_satang > bin.from_satang);
    if (provided.length > 0) {
      return {
        data: provided.map<ComputedBin>((bin) => ({
          label: binLabel(valueKind, bin.from_satang, bin.to_satang),
          count: bin.count,
          from: bin.from_satang,
          to: bin.to_satang,
        })),
        binWidth: provided[0].to_satang - provided[0].from_satang,
        fromApi: true,
      };
    }

    const raw = (values ?? []).filter((value) => Number.isFinite(value));
    if (raw.length === 0) {
      return { data: [] as ComputedBin[], binWidth: 0, fromApi: false };
    }

    const min = Math.min(...raw);
    const max = Math.max(...raw);
    const step = Math.max(1, niceStep(max - min, binCount));
    const start = Math.floor(min / step) * step;
    const end = Math.max(max, start + step);
    const edges: number[] = [];
    for (let edge = start; edge < end; edge += step) {
      edges.push(edge);
    }
    edges.push(start + Math.ceil((end - start) / step) * step);

    const counts = new Array<number>(edges.length - 1).fill(0);
    for (const value of raw) {
      const index = Math.min(
        counts.length - 1,
        Math.max(0, Math.floor((value - start) / step)),
      );
      counts[index] += 1;
    }

    return {
      data: counts.map<ComputedBin>((count, index) => ({
        label: binLabel(valueKind, edges[index], edges[index + 1]),
        count,
        from: edges[index],
        to: edges[index + 1],
      })),
      binWidth: step,
      fromApi: false,
    };
  }, [binCount, bins, valueKind, values]);

  const table = useMemo<ChartTable>(
    () => ({
      columns: ["ช่วง", "จำนวน"],
      rows: data.map((bin) => [bin.label, formatValue("count", bin.count)]),
    }),
    [data],
  );

  const totalCount = data.reduce((sum, bin) => sum + bin.count, 0);
  const peak = data.reduce<ComputedBin | null>(
    (best, bin) => (best === null || bin.count > best.count ? bin : best),
    null,
  );

  const widthText = `${formatValue(
    valueKind,
    valueKind === "baht" ? toBaht(binWidth) : binWidth,
  )}`;
  const sourceText = fromApi
    ? "ขอบ bin มาจาก API เพื่อให้ทุกหน้าจอใช้ bin เดียวกัน"
    : "ขอบ bin คำนวณในเบราว์เซอร์ด้วยขั้น 1/2/5";

  const ariaLabel =
    peak === null
      ? `${title}: ยังไม่มีข้อมูล`
      : `${title}: ${data.length} ช่วง กว้างช่วงละ ${widthText} รวม ${formatValue(
          "count",
          totalCount,
        )} ออเดอร์ สูงสุด ${peak.label} ${formatValue("count", peak.count)} ออเดอร์`;

  const isEmpty = data.length === 0;
  const detail = [
    description,
    binWidth > 0 ? `ความกว้าง bin ละ ${widthText} · ${sourceText}` : undefined,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <ChartCard
      title={title}
      description={detail}
      caveat={caveat}
      empty={isEmpty ? emptyMessage : undefined}
      table={isEmpty ? undefined : table}
    >
      {!isEmpty ? (
        <ChartContainer data-testid="charts-histogram-ChartContainer-1" id="charts-histogram-ChartContainer-1"
          config={{ count: { label: "จำนวน", color: seriesColor(0) } }}
          className={`${CHART_HEIGHTS[height]} w-full`}
          {...a11yProps(ariaLabel)}
        >
          <BarChart data={data} margin={{ left: 4, right: 8, top: 12, bottom: 8 }}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              interval={0}
              angle={-25}
              textAnchor="end"
              height={56}
              tick={{ fontSize: 10 }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={48}
              allowDecimals={false}
              tickFormatter={(value: number) => formatAxis("count", value)}
            />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  formatter={(value) =>
                    `${formatValue("count", Number(value))} ออเดอร์`
                  }
                  labelFormatter={(_value, payload) => {
                    const bin = payload?.[0]?.payload as
                      | { from?: number; to?: number }
                      | undefined;
                    if (bin?.from === undefined || bin.to === undefined) {
                      return "";
                    }
                    return `ช่วง ${binLabel(valueKind, bin.from, bin.to)}`;
                  }}
                />
              }
            />
            <Bar
              dataKey="count"
              fill="var(--color-count)"
              radius={[3, 3, 0, 0]}
              minPointSize={1}
            />
          </BarChart>
        </ChartContainer>
      ) : null}
    </ChartCard>
  );
}