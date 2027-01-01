"use client";

import { useEffect, useRef, useState } from "react";

import type { AssistantChartData } from "@/lib/api/assistant";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function formatNumber(val: number): string {
  return val.toLocaleString("th-TH", { maximumFractionDigits: 2 });
}

export function AssistantChart({ chart }: { chart: AssistantChartData }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const sync = () => setIsDark(document.documentElement.classList.contains("dark"));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let disposed = false;
    let instance: import("echarts").ECharts | null = null;
    let resizeObserver: ResizeObserver | null = null;

    if (!containerRef.current || !chart.labels?.length) return;

    void import("echarts").then((echarts) => {
      if (disposed || !containerRef.current) return;

      const styles = getComputedStyle(document.documentElement);
      const fg = styles.getPropertyValue("--foreground").trim() || (isDark ? "#E7E2D9" : "#223127");
      const muted = styles.getPropertyValue("--muted-foreground").trim() || (isDark ? "#A9A196" : "#5D6B62");
      const border = styles.getPropertyValue("--border").trim() || (isDark ? "#3A3733" : "#DDD6C8");
      const primary = isDark ? "#C6A15B" : "#284B37";
      const secondary = isDark ? "#6D9C7E" : "#B08942";
      const palette = isDark
        ? ["#C6A15B", "#6D9C7E", "#8A9AB0", "#C07D5F", "#9E8FB2", "#7FA6A0"]
        : ["#284B37", "#B08942", "#4F6D7A", "#9E5A4B", "#6E7F5B", "#7A6C5D"];

      instance = echarts.init(containerRef.current);

      const unit = chart.unit ? ` ${chart.unit}` : "";

      if (chart.type === "pie") {
        const values = chart.series[0]?.values ?? [];
        const data = chart.labels.map((name, i) => ({
          name,
          value: values[i] ?? 0,
        }));
        instance.setOption({
          color: palette,
          tooltip: {
            trigger: "item",
            formatter: (p: { name: string; value: number; percent: number }) =>
              `${p.name}<br/>${formatNumber(Number(p.value))}${unit} (${p.percent}%)`,
          },
          legend: {
            bottom: 0,
            textStyle: { color: muted, fontSize: 11 },
          },
          series: [
            {
              type: "pie",
              radius: ["42%", "68%"],
              center: ["50%", "44%"],
              label: { show: false },
              itemStyle: { borderColor: isDark ? "#23211E" : "#FAF8F3", borderWidth: 2 },
              data,
            },
          ],
        });
      } else {
        const series = chart.series.map((s, idx) => ({
          name: s.name,
          type: chart.type === "line" ? "line" : "bar",
          smooth: chart.type === "line",
          barMaxWidth: 28,
          itemStyle: {
            color: idx === 0 ? primary : secondary,
            borderRadius: chart.type === "bar" ? [4, 4, 0, 0] : 0,
          },
          lineStyle: { width: 2.2 },
          data: s.values,
        }));

        instance.setOption({
          tooltip: {
            trigger: "axis",
            axisPointer: { type: chart.type === "bar" ? "shadow" : "line" },
            valueFormatter: (v: unknown) => `${formatNumber(Number(v))}${unit}`,
          },
          legend:
            series.length > 1
              ? { top: 0, textStyle: { color: muted, fontSize: 11 } }
              : undefined,
          grid: {
            left: 8,
            right: 12,
            top: series.length > 1 ? 30 : 12,
            bottom: 24,
            containLabel: true,
          },
          xAxis: {
            type: "category",
            data: chart.labels,
            axisLine: { lineStyle: { color: border } },
            axisLabel: { color: muted, fontSize: 10, hideOverlap: true },
          },
          yAxis: {
            type: "value",
            splitLine: { lineStyle: { color: border, type: "dashed" } },
            axisLabel: {
              color: muted,
              fontSize: 10,
              formatter: (v: number) =>
                v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`,
            },
          },
          textStyle: { color: fg },
          series,
        });
      }

      resizeObserver = new ResizeObserver(() => {
        instance?.resize();
      });
      resizeObserver.observe(containerRef.current);
    });

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      instance?.dispose();
    };
  }, [chart, isDark]);

  return (
    <Card id="assistant-chart-card" className="mt-2 overflow-hidden border-primary/25 bg-card">
      <CardHeader className="space-y-0.5 px-3.5 pb-1 pt-3">
        <CardTitle className="text-sm font-medium text-foreground">{chart.title}</CardTitle>
        {chart.subtitle && (
          <p className="text-[11px] text-muted-foreground">{chart.subtitle}</p>
        )}
      </CardHeader>
      <CardContent className="px-2 pb-3 pt-1">
        {!chart.labels?.length ? (
          <p className="py-8 text-center text-xs text-muted-foreground">
            ไม่มีข้อมูลในช่วงเวลาที่เลือก
          </p>
        ) : (
          <div ref={containerRef} className="h-[240px] w-full min-w-[220px]" />
        )}
      </CardContent>
    </Card>
  );
}
