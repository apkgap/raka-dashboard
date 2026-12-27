"use client";

import { useEffect, useRef } from "react";
import type { ECharts, EChartsOption } from "echarts";

import {
  formatCount,
  formatMargin,
  formatMonth,
  formatSatangForAxis,
  formatTHB,
} from "@/lib/format";
import type { MonthlyReportRow } from "@/types/api";
import type { ReportSummaryWithCosts } from "@/types/analytics";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function buildOption(rows: MonthlyReportRow[]): EChartsOption {
  const isDark =
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("dark");

  const axisColor = isDark ? "#a1a1aa" : "#5B615A";
  const gridColor = isDark ? "#27272a" : "#DDD8CC";
  const tooltipBg = isDark ? "#18181b" : "#FCFBF8";
  const tooltipText = isDark ? "#fafafa" : "#18241B";

  const revColor = isDark ? "#3b82f6" : "#35526B";
  const costColor = isDark ? "#f59e0b" : "#9B6E29";
  const profitPos = isDark ? "#22c55e" : "#284231";
  const profitNeg = isDark ? "#ef4444" : "#8B3A35";

  return {
    animationDuration: 250,
    legend: {
      top: 0,
      textStyle: { color: axisColor, fontSize: 12 },
      itemWidth: 10,
      itemHeight: 10,
    },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      confine: true,
      backgroundColor: tooltipBg,
      borderColor: gridColor,
      textStyle: { color: tooltipText, fontSize: 12 },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [params];
        const first = list[0] as { dataIndex?: number } | undefined;
        const row = rows[first?.dataIndex ?? -1];
        if (!row) return "";
        const profitColor = (row.profit_satang ?? 0) >= 0 ? profitPos : profitNeg;
        return [
          `<div style="min-width:190px;font-size:12px;line-height:1.55;">`,
          `<div style="font-weight:600;margin-bottom:4px;">${formatMonth(row.month)}</div>`,
          `<div style="display:flex;justify-content:space-between;gap:12px;">`,
          `<span style="opacity:0.8;">จำนวนชิ้นที่ขาย</span>`,
          `<span style="font-weight:600;">${formatCount(row.qty_total)} ชิ้น</span>`,
          `</div>`,
          `<div style="display:flex;justify-content:space-between;gap:12px;">`,
          `<span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:2px;background:${revColor};display:inline-block;"></span>รายรับ</span>`,
          `<span style="font-weight:600;">${formatTHB(row.revenue_satang)}</span>`,
          `</div>`,
          `<div style="display:flex;justify-content:space-between;gap:12px;">`,
          `<span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:2px;background:${costColor};display:inline-block;"></span>ต้นทุน</span>`,
          `<span style="font-weight:600;">${formatTHB(row.cost_satang ?? 0)}</span>`,
          `</div>`,
          `<div style="display:flex;justify-content:space-between;gap:12px;">`,
          `<span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:8px;height:8px;border-radius:2px;background:${profitColor};display:inline-block;"></span>กำไร</span>`,
          `<span style="font-weight:600;color:${profitColor};">${formatTHB(row.profit_satang ?? 0)}</span>`,
          `</div>`,
          `<div style="display:flex;justify-content:space-between;gap:12px;margin-top:2px;border-top:1px solid ${gridColor};padding-top:2px;">`,
          `<span style="opacity:0.8;">Margin</span>`,
          `<span>${formatMargin(row.margin_bp ?? 0)}</span>`,
          `</div>`,
          `</div>`,
        ].join("");
      },
    },
    grid: {
      left: 8,
      right: 20,
      top: 34,
      bottom: 8,
      containLabel: true,
    },
    xAxis: {
      type: "value",
      splitLine: { lineStyle: { color: gridColor, type: "dashed" } },
      axisLabel: {
        color: axisColor,
        formatter: (value) => formatSatangForAxis(Number(value) * 100),
      },
    },
    yAxis: {
      type: "category",
      data: rows.map((row) => formatMonth(row.month)),
      axisLine: { lineStyle: { color: gridColor } },
      axisTick: { show: false },
      axisLabel: { color: axisColor, fontSize: 12 },
    },
    series: [
      {
        name: "รายรับ",
        type: "bar",
        barMaxWidth: 16,
        itemStyle: { color: revColor, borderRadius: [0, 4, 4, 0] },
        data: rows.map((row) => row.revenue_satang / 100),
      },
      {
        name: "ต้นทุน",
        type: "bar",
        barMaxWidth: 16,
        itemStyle: { color: costColor, borderRadius: [0, 4, 4, 0] },
        data: rows.map((row) => (row.cost_satang ?? 0) / 100),
      },
      {
        name: "กำไร",
        type: "bar",
        barMaxWidth: 16,
        // Series-level color ensures the legend swatch is green (not ECharts default blue).
        itemStyle: { color: profitPos, borderRadius: [0, 4, 4, 0] },
        data: rows.map((row) => ({
          value: (row.profit_satang ?? 0) / 100,
          itemStyle: {
            color: (row.profit_satang ?? 0) >= 0 ? profitPos : profitNeg,
            borderRadius: (row.profit_satang ?? 0) >= 0 ? [0, 4, 4, 0] : [4, 0, 0, 4],
          },
        })),
      },
    ],
  };
}

export function MonthlyFinancialBars({
  rows,
  summary,
  showTable,
}: {
  rows: MonthlyReportRow[];
  summary: ReportSummaryWithCosts | null;
  showTable: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ECharts | null>(null);

  const chartHeight = Math.max(220, rows.length * 76 + 64);

  useEffect(() => {
    let disposed = false;
    let resizeObserver: ResizeObserver | null = null;

    void import("echarts").then((echarts) => {
      if (disposed || !containerRef.current) return;
      const chart = echarts.init(containerRef.current);
      chartRef.current = chart;
      chart.setOption(buildOption(rows));
      resizeObserver = new ResizeObserver(() => chart.resize());
      resizeObserver.observe(containerRef.current);
    });

    const themeObserver = new MutationObserver(() => {
      chartRef.current?.setOption(buildOption(rows), { notMerge: true });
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(buildOption(rows), { notMerge: true });
    chartRef.current?.resize();
  }, [rows, chartHeight]);

  if (rows.length === 0) {
    return (
      <p data-testid="stats-monthly-financial-bars-p-1" id="monthly-fin-empty" className="py-8 text-center text-xs text-muted-foreground">
        ยังไม่มีข้อมูลยอดขายรายเดือนในช่วงนี้
      </p>
    );
  }

  const summaryItems = summary
    ? [
        { label: "ยอดขายสินค้า (รายรับ)", value: summary.revenue_satang, tone: "normal" as const },
        { label: "ต้นทุนสินค้า", value: summary.cost_satang ?? 0, tone: "muted" as const },
        { label: "ค่าส่งที่ลูกค้าจ่าย", value: summary.shipping_paid_satang ?? 0, tone: "muted" as const },
        { label: "ค่าส่งที่ร้านจ่ายจริง", value: summary.shipping_actual_satang ?? 0, tone: "muted" as const },
        { label: "ค่าธรรมเนียม", value: summary.fees_satang ?? 0, tone: "muted" as const },
        {
          label: `กำไรสุทธิ${summary.margin_bp !== undefined ? ` (${formatMargin(summary.margin_bp)})` : ""}`,
          value: summary.profit_satang ?? 0,
          tone: (summary.profit_satang ?? 0) >= 0 ? ("profit" as const) : ("loss" as const),
        },
      ]
    : [];

  return (
    <div data-testid="stats-monthly-financial-bars-div-1" id="monthly-fin-wrap" className="space-y-5">
      <div data-testid="stats-monthly-financial-bars-div-2"
        id="monthly-fin-chart"
        ref={containerRef}
        style={{ height: `${chartHeight}px` }}
        className="w-full overflow-hidden"
        role="img"
        aria-label="กราฟแท่งแนวนอนเปรียบเทียบรายรับ ต้นทุน และกำไรรายเดือน"
      />

      {showTable && (
        <div data-testid="stats-monthly-financial-bars-div-3" id="monthly-fin-tables" className="space-y-4">
          {summaryItems.length > 0 && (
            <div data-testid="stats-monthly-financial-bars-div-4" id="monthly-fin-summary-wrap" className="space-y-2">
              <p data-testid="stats-monthly-financial-bars-p-2" id="stats-monthly-financial-bars-p-2" className="text-xs font-medium text-muted-foreground">
                สรุปยอดเงินรวมในช่วงที่เลือก
              </p>
              <div data-testid="stats-monthly-financial-bars-div-5" id="stats-monthly-financial-bars-div-5" className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {summaryItems.map((item) => (
                  <div data-testid="stats-monthly-financial-bars-div-6" id={`stats-monthly-financial-bars-div-6-${item.label}`}
                    key={item.label}
                    className="flex items-center justify-between gap-2 rounded-md border bg-muted/20 px-3 py-2 text-xs"
                  >
                    <span data-testid="stats-monthly-financial-bars-span-1" id={`stats-monthly-financial-bars-span-1-${item.label}`} className="text-muted-foreground">{item.label}</span>
                    <span data-testid="stats-monthly-financial-bars-span-2" id={`stats-monthly-financial-bars-span-2-${item.label}`}
                      className={
                        item.tone === "profit"
                          ? "font-semibold tabular-nums text-emerald-600 dark:text-emerald-400"
                          : item.tone === "loss"
                            ? "font-semibold tabular-nums text-destructive"
                            : item.tone === "muted"
                              ? "tabular-nums text-foreground"
                              : "font-semibold tabular-nums text-foreground"
                      }
                    >
                      {formatTHB(item.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div data-testid="stats-monthly-financial-bars-div-7" id="monthly-fin-table-wrap" className="space-y-2">
            <p data-testid="stats-monthly-financial-bars-p-3" id="stats-monthly-financial-bars-p-3" className="text-xs font-medium text-muted-foreground">
              รายละเอียดแยกตามเดือน
            </p>
            {/* Desktop table */}
            <div data-testid="stats-monthly-financial-bars-div-8" id="monthly-fin-table-desktop" className="hidden overflow-x-auto rounded-md border md:block">
              <Table data-testid="stats-monthly-financial-bars-Table-1" id="stats-monthly-financial-bars-Table-1" className="stats-monthly-financial-bars-Table-1">
                <TableHeader data-testid="stats-monthly-financial-bars-TableHeader-1" id="stats-monthly-financial-bars-TableHeader-1" className="stats-monthly-financial-bars-TableHeader-1">
                  <TableRow data-testid="stats-monthly-financial-bars-TableRow-1" id="stats-monthly-financial-bars-TableRow-1" className="stats-monthly-financial-bars-TableRow-1">
                    <TableHead data-testid="stats-monthly-financial-bars-TableHead-1" id="stats-monthly-financial-bars-TableHead-1" className="stats-monthly-financial-bars-TableHead-1">เดือน</TableHead>
                    <TableHead data-testid="stats-monthly-financial-bars-TableHead-2" id="stats-monthly-financial-bars-TableHead-2" className="text-right">ขายได้ (ชิ้น)</TableHead>
                    <TableHead data-testid="stats-monthly-financial-bars-TableHead-3" id="stats-monthly-financial-bars-TableHead-3" className="text-right">รายรับ</TableHead>
                    <TableHead data-testid="stats-monthly-financial-bars-TableHead-4" id="stats-monthly-financial-bars-TableHead-4" className="text-right">ต้นทุน</TableHead>
                    <TableHead data-testid="stats-monthly-financial-bars-TableHead-5" id="stats-monthly-financial-bars-TableHead-5" className="text-right">กำไร</TableHead>
                    <TableHead data-testid="stats-monthly-financial-bars-TableHead-6" id="stats-monthly-financial-bars-TableHead-6" className="text-right">Margin</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody data-testid="stats-monthly-financial-bars-TableBody-1" id="stats-monthly-financial-bars-TableBody-1" className="stats-monthly-financial-bars-TableBody-1">
                  {rows.map((row) => (
                    <TableRow data-testid="stats-monthly-financial-bars-TableRow-2" id={`stats-monthly-financial-bars-TableRow-2-${row.month}`} className="stats-monthly-financial-bars-TableRow-2" key={row.month}>
                      <TableCell data-testid="stats-monthly-financial-bars-TableCell-1" id={`stats-monthly-financial-bars-TableCell-1-${row.month}`} className="font-medium">{formatMonth(row.month)}</TableCell>
                      <TableCell data-testid="stats-monthly-financial-bars-TableCell-2" id={`stats-monthly-financial-bars-TableCell-2-${row.month}`} className="text-right tabular-nums">
                        {formatCount(row.qty_total)}
                      </TableCell>
                      <TableCell data-testid="stats-monthly-financial-bars-TableCell-3" id={`stats-monthly-financial-bars-TableCell-3-${row.month}`} className="text-right tabular-nums">
                        {formatTHB(row.revenue_satang)}
                      </TableCell>
                      <TableCell data-testid="stats-monthly-financial-bars-TableCell-4" id={`stats-monthly-financial-bars-TableCell-4-${row.month}`} className="text-right tabular-nums text-muted-foreground">
                        {formatTHB(row.cost_satang ?? 0)}
                      </TableCell>
                      <TableCell data-testid="stats-monthly-financial-bars-TableCell-5" id={`stats-monthly-financial-bars-TableCell-5-${row.month}`}
                        className={`text-right font-medium tabular-nums ${
                          (row.profit_satang ?? 0) >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-destructive"
                        }`}
                      >
                        {formatTHB(row.profit_satang ?? 0)}
                      </TableCell>
                      <TableCell data-testid="stats-monthly-financial-bars-TableCell-6" id={`stats-monthly-financial-bars-TableCell-6-${row.month}`} className="text-right tabular-nums">
                        <Badge data-testid="stats-monthly-financial-bars-Badge-1" id={`stats-monthly-financial-bars-Badge-1-${row.month}`} className="stats-monthly-financial-bars-Badge-1" variant="outline">{formatMargin(row.margin_bp ?? 0)}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile & tablet cards */}
            <div data-testid="stats-monthly-financial-bars-div-9"
              id="monthly-fin-table-mobile"
              className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:hidden"
            >
              {rows.map((row) => (
                <div data-testid="stats-monthly-financial-bars-div-10"
                  id={`monthly-fin-card-${row.month}`}
                  key={row.month}
                  className="rounded-md border bg-muted/20 p-3 text-xs"
                >
                  <div data-testid="stats-monthly-financial-bars-div-11" id={`stats-monthly-financial-bars-div-11-${row.month}`} className="flex items-center justify-between gap-2">
                    <span data-testid="stats-monthly-financial-bars-span-3" id={`stats-monthly-financial-bars-span-3-${row.month}`} className="font-medium text-foreground">
                      {formatMonth(row.month)}
                    </span>
                    <Badge data-testid="stats-monthly-financial-bars-Badge-2" id={`stats-monthly-financial-bars-Badge-2-${row.month}`} variant="outline" className="text-[11px]">
                      {formatCount(row.qty_total)} ชิ้น
                    </Badge>
                  </div>
                  <dl data-testid="stats-monthly-financial-bars-dl-1" id={`stats-monthly-financial-bars-dl-1-${row.month}`} className="mt-2 space-y-1 border-t pt-2">
                    <div data-testid="stats-monthly-financial-bars-div-12" id={`stats-monthly-financial-bars-div-12-${row.month}`} className="flex justify-between gap-2">
                      <dt data-testid="stats-monthly-financial-bars-dt-1" id={`stats-monthly-financial-bars-dt-1-${row.month}`} className="text-muted-foreground">รายรับ</dt>
                      <dd data-testid="stats-monthly-financial-bars-dd-1" id={`stats-monthly-financial-bars-dd-1-${row.month}`} className="font-medium tabular-nums">
                        {formatTHB(row.revenue_satang)}
                      </dd>
                    </div>
                    <div data-testid="stats-monthly-financial-bars-div-13" id={`stats-monthly-financial-bars-div-13-${row.month}`} className="flex justify-between gap-2">
                      <dt data-testid="stats-monthly-financial-bars-dt-2" id={`stats-monthly-financial-bars-dt-2-${row.month}`} className="text-muted-foreground">ต้นทุน</dt>
                      <dd data-testid="stats-monthly-financial-bars-dd-2" id={`stats-monthly-financial-bars-dd-2-${row.month}`} className="tabular-nums text-muted-foreground">
                        {formatTHB(row.cost_satang ?? 0)}
                      </dd>
                    </div>
                    <div data-testid="stats-monthly-financial-bars-div-14" id={`stats-monthly-financial-bars-div-14-${row.month}`} className="flex justify-between gap-2">
                      <dt data-testid="stats-monthly-financial-bars-dt-3" id={`stats-monthly-financial-bars-dt-3-${row.month}`} className="text-muted-foreground">กำไร</dt>
                      <dd data-testid="stats-monthly-financial-bars-dd-3" id={`stats-monthly-financial-bars-dd-3-${row.month}`}
                        className={`font-medium tabular-nums ${
                          (row.profit_satang ?? 0) >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-destructive"
                        }`}
                      >
                        {formatTHB(row.profit_satang ?? 0)}
                      </dd>
                    </div>
                  </dl>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
