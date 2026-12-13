"use client";

import { useEffect, useRef } from "react";
import type { ECharts, EChartsOption } from "echarts";

import { formatSatangForAxis, formatShortDate, formatTHB } from "@/lib/format";
import type { SalesPoint } from "@/types/api";
import { Skeleton } from "@/components/ui/skeleton";

function buildOption(data: SalesPoint[]): EChartsOption {
  const isDark =
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("dark");

  const lineColor = isDark ? "#e4e4e7" : "#18181b";
  const areaColor = isDark ? "rgba(228,228,231,0.10)" : "rgba(24,24,27,0.08)";
  const axisColor = isDark ? "#71717a" : "#a1a1aa";
  const gridColor = isDark ? "#27272a" : "#e4e4e7";
  const tooltipBackground = isDark ? "#18181b" : "#ffffff";
  const tooltipText = isDark ? "#fafafa" : "#18181b";

  return {
    animationDuration: 250,
    tooltip: {
      trigger: "axis",
      backgroundColor: tooltipBackground,
      borderColor: gridColor,
      textStyle: { color: tooltipText, fontSize: 12 },
      valueFormatter: (value) => formatTHB(Number(value) * 100),
    },
    grid: {
      left: 8,
      right: 12,
      top: 16,
      bottom: 8,
      containLabel: true,
    },
    xAxis: {
      type: "category",
      boundaryGap: false,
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
      {
        name: "ยอดขาย",
        type: "line",
        smooth: true,
        showSymbol: false,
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
}: {
  data: SalesPoint[];
  loading: boolean;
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
      chart.setOption(buildOption(data));

      resizeObserver = new ResizeObserver(() => chart.resize());
      resizeObserver.observe(containerRef.current);
    });

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      chartRef.current?.dispose();
      chartRef.current = null;
    };
    // The chart is initialized once; data updates are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(buildOption(data), { notMerge: true });
  }, [data]);

  const hasRevenue = data.some((point) => point.revenue_satang > 0);

  return (
    <div id="dashboard-sales-chart-div-1" data-testid="dashboard-sales-chart-div-1" className="relative h-[280px] w-full overflow-hidden">
      {loading && !hasRevenue && (
        <Skeleton data-testid="dashboard-sales-chart-Skeleton-1" id="dashboard-sales-chart-Skeleton-1" className="absolute inset-0 z-10 h-full w-full" />
      )}
      <div id="dashboard-sales-chart-div-2" data-testid="dashboard-sales-chart-div-2"
        ref={containerRef}
        className="h-full w-full"
        role="img"
        aria-label="กราฟยอดขายตามช่วงวันที่"
      />
      {!loading && !hasRevenue && (
        <div id="dashboard-sales-chart-div-3" data-testid="dashboard-sales-chart-div-3" className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <p id="dashboard-sales-chart-p-1" data-testid="dashboard-sales-chart-p-1" className="rounded-md bg-background/90 px-3 py-2 text-sm text-muted-foreground shadow-sm">
            ยังไม่มียอดขายในช่วงนี้
          </p>
        </div>
      )}
    </div>
  );
}
