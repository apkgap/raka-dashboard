"use client";

import { useEffect, useRef } from "react";
import type { ECharts, EChartsOption } from "echarts";

import { formatSatangForAxis, formatShortDate, formatTHB } from "@/lib/format";
import type { SalesPoint } from "@/types/api";
import { Skeleton } from "@/components/ui/skeleton";

export type SalesChartMode = "line" | "heatmap" | "bar";

function formatTooltipHTML(point: SalesPoint, seriesColor: string): string {
  const units = point.units_sold ?? 0;
  return [
    `<div style="min-width:150px;font-size:12px;line-height:1.5;">`,
    `<div style="font-weight:600;margin-bottom:4px;">${formatShortDate(point.date)}</div>`,
    `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">`,
    `<span style="display:inline-flex;align-items:center;gap:6px;">`,
    `<span style="width:8px;height:8px;border-radius:2px;background:${seriesColor};display:inline-block;"></span>`,
    `ยอดขาย`,
    `</span>`,
    `<span style="font-weight:600;">${formatTHB(point.revenue_satang)}</span>`,
    `</div>`,
    `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:2px;">`,
    `<span style="opacity:0.8;">จำนวนชิ้นที่ขาย</span>`,
    `<span style="font-weight:600;">${units.toLocaleString("th-TH")} ชิ้น</span>`,
    `</div>`,
    `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:2px;">`,
    `<span style="opacity:0.8;">ออเดอร์</span>`,
    `<span>${point.orders_count.toLocaleString("th-TH")} ออเดอร์</span>`,
    `</div>`,
    `</div>`,
  ].join("");
}

function buildOption(data: SalesPoint[], mode: SalesChartMode): EChartsOption {
  const isDark =
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("dark");

  const lineColor = isDark ? "#EDE0C4" : "#1F3123";
  const areaColor = isDark ? "rgba(237,224,196,0.10)" : "rgba(31,49,35,0.10)";
  const barColor = isDark ? "#6D8C76" : "#284231";
  const axisColor = isDark ? "#9B968A" : "#5B615A";
  const gridColor = isDark ? "#2A2926" : "#DDD8CC";
  const tooltipBackground = isDark ? "#191917" : "#FCFBF8";
  const tooltipText = isDark ? "#EFECE4" : "#18241B";
  const heatEmpty = isDark ? "#1E1D1A" : "#E8E4DA";
  const heatMax = isDark ? "#EDE0C4" : "#1F3123";
  const maxRevenue = Math.max(
    1,
    ...data.map((point) => point.revenue_satang / 100),
  );

  if (mode === "heatmap") {
    const heatData = data.map((point, index) => [
      index,
      0,
      point.revenue_satang / 100,
    ]);
    return {
      animationDuration: 250,
      tooltip: {
        trigger: "item",
        confine: true,
        backgroundColor: tooltipBackground,
        borderColor: gridColor,
        textStyle: { color: tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const idx =
            (params as { dataIndex?: number }).dataIndex ?? -1;
          const point = data[idx];
          return point ? formatTooltipHTML(point, heatMax) : "";
        },
      },
      grid: {
        left: 12,
        right: 12,
        top: 28,
        bottom: 52,
      },
      xAxis: {
        type: "category",
        data: data.map((point) => point.date),
        splitArea: { show: false },
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: axisColor,
          fontSize: 11,
          formatter: (value) => formatShortDate(String(value)),
        },
      },
      yAxis: {
        type: "category",
        data: ["ยอดขาย"],
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { show: false },
      },
      visualMap: {
        min: 0,
        max: maxRevenue,
        calculable: false,
        orient: "horizontal",
        left: "center",
        bottom: 4,
        itemWidth: 12,
        itemHeight: 120,
        text: [formatTHB(Math.round(maxRevenue * 100)), "0 ฿"],
        textStyle: { color: axisColor, fontSize: 11 },
        inRange: {
          color: isDark
            ? [heatEmpty, "#2F3A32", "#425447", "#59725F", "#76937C", heatMax]
            : [heatEmpty, "#B8CAB9", "#6F8E75", "#38574A", heatMax],
        },
      },
      series: [
        {
          name: "ยอดขาย",
          type: "heatmap",
          data: heatData,
          itemStyle: {
            borderColor: isDark ? "#121211" : "#FCFBF8",
            borderWidth: 3,
            borderRadius: 6,
          },
          label: {
            show: data.length <= 14,
            fontSize: 11,
            fontWeight: 500,
            rich: {
              light: { color: "#F0E3C2", fontSize: 11, fontWeight: 500 },
              dark: { color: isDark ? "#121211" : "#18241B", fontSize: 11, fontWeight: 500 },
            },
            formatter: (params: unknown) => {
              const idx =
                (params as { dataIndex?: number }).dataIndex ?? -1;
              const point = data[idx];
              if (!point || point.revenue_satang <= 0) {
                return "";
              }
              const value = point.revenue_satang / 100;
              const text = value.toLocaleString("th-TH");
              const ratio = maxRevenue > 0 ? value / maxRevenue : 0;
              if (isDark) {
                return ratio >= 0.72 ? `{dark|${text}}` : `{light|${text}}`;
              }
              return ratio >= 0.45 ? `{light|${text}}` : `{dark|${text}}`;
            },
          },
          emphasis: {
            itemStyle: {
              borderColor: isDark ? "#A67C3B" : "#A67C3B",
              borderWidth: 2,
            },
          },
        },
      ],
    };
  }

  const seriesColor = mode === "bar" ? barColor : lineColor;

  return {
    animationDuration: 250,
    tooltip: {
      trigger: "axis",
      confine: true,
      backgroundColor: tooltipBackground,
      borderColor: gridColor,
      textStyle: { color: tooltipText, fontSize: 12 },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [params];
        const first = list[0] as { dataIndex?: number } | undefined;
        const idx = first?.dataIndex ?? -1;
        const point = data[idx];
        return point ? formatTooltipHTML(point, seriesColor) : "";
      },
    },
    grid: {
      left: 8,
      right: 28,
      top: 16,
      bottom: 8,
      containLabel: true,
    },
    xAxis: {
      type: "category",
      boundaryGap: mode === "bar",
      data: data.map((point) => point.date),
      axisLine: { lineStyle: { color: gridColor } },
      axisTick: { show: false },
      axisLabel: {
        color: axisColor,
        formatter: (value) => formatShortDate(String(value)),
      },
    },
    yAxis: {
      type: "value",
      splitLine: { lineStyle: { color: gridColor, type: "dashed" } },
      axisLabel: {
        color: axisColor,
        formatter: (value) => formatSatangForAxis(Number(value) * 100),
      },
    },
    series: [
      mode === "bar"
        ? {
            name: "ยอดขาย",
            type: "bar",
            barMaxWidth: 36,
            data: data.map((point) => point.revenue_satang / 100),
            itemStyle: { color: barColor, borderRadius: [6, 6, 0, 0] },
          }
        : {
            name: "ยอดขาย",
            type: "line",
            smooth: true,
            showSymbol: data.length <= 14,
            symbolSize: 6,
            data: data.map((point) => point.revenue_satang / 100),
            lineStyle: { width: 2, color: lineColor },
            itemStyle: { color: lineColor },
            areaStyle: { color: areaColor },
          },
    ],
  };
}

export function SalesChart({
  data,
  loading,
  mode = "line",
}: {
  data: SalesPoint[];
  loading: boolean;
  mode?: SalesChartMode;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ECharts | null>(null);

  useEffect(() => {
    let disposed = false;
    let resizeObserver: ResizeObserver | null = null;

    void import("echarts").then((echarts) => {
      if (disposed || !containerRef.current) {
        return;
      }

      const chart = echarts.init(containerRef.current);
      chartRef.current = chart;
      chart.setOption(buildOption(data, mode));

      resizeObserver = new ResizeObserver(() => chart.resize());
      resizeObserver.observe(containerRef.current);
    });

    const themeObserver = new MutationObserver(() => {
      chartRef.current?.setOption(buildOption(data, mode), { notMerge: true });
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => {
      disposed = true;
      themeObserver.disconnect();
      resizeObserver?.disconnect();
      chartRef.current?.dispose();
      chartRef.current = null;
    };
    // The chart is initialized once; data/mode updates are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(buildOption(data, mode), { notMerge: true });
  }, [data, mode]);

  const hasRevenue = data.some((point) => point.revenue_satang > 0);
  const heightClass = mode === "heatmap" ? "h-[180px]" : "h-[280px]";

  return (
    <div
      id="dashboard-sales-chart-div-1"
      data-testid="dashboard-sales-chart-div-1"
      className={`relative w-full overflow-hidden ${heightClass}`}
    >
      {loading && !hasRevenue && (
        <Skeleton
          data-testid="dashboard-sales-chart-Skeleton-1"
          id="dashboard-sales-chart-Skeleton-1"
          className="absolute inset-0 z-10 h-full w-full"
        />
      )}
      <div
        id="dashboard-sales-chart-div-2"
        data-testid="dashboard-sales-chart-div-2"
        ref={containerRef}
        className="h-full w-full"
        role="img"
        aria-label="กราฟยอดขายตามช่วงวันที่"
      />
      {!loading && !hasRevenue && (
        <div
          id="dashboard-sales-chart-div-3"
          data-testid="dashboard-sales-chart-div-3"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <p
            id="dashboard-sales-chart-p-1"
            data-testid="dashboard-sales-chart-p-1"
            className="rounded-md bg-background/90 px-3 py-2 text-sm text-muted-foreground shadow-sm"
          >
            ยังไม่มียอดขายในช่วงนี้
          </p>
        </div>
      )}
    </div>
  );
}
