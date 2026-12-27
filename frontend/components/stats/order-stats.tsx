"use client";

import { useEffect, useMemo, useState } from "react";

import { AreaTrend } from "@/components/charts/area-trend";
import { BarsChart } from "@/components/charts/bars";
import { ComboChart } from "@/components/charts/combo";
import { GridHeatmap, type HeatCell, type HeatKey } from "@/components/charts/heatmap";
import { LineChartTrend } from "@/components/charts/line-trend";
import { MonthlyFinancialBars } from "@/components/stats/monthly-financial-bars";
import { reasonText } from "@/components/stats/errors";
import { useAuthStore } from "@/stores/auth";
import { HeatmapCard, type HeatmapPeriod } from "@/components/charts/heatmap-card";
import { getSalesHeatmap } from "@/lib/api/analytics";
import { StatSection, type StatOption } from "@/components/stats/stat-section";
import { getActivityReport, getMonthlyReport, getReportSummary } from "@/lib/api/reports";
import { formatCount, formatMargin, formatMonth, formatTHB } from "@/lib/format";
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
import type { ActivityReport, MonthlyReportRow } from "@/types/api";
import type { ReportSummaryWithCosts } from "@/types/analytics";

const WEEKDAYS = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];

const WEEKDAY_ROWS: HeatKey[] = WEEKDAYS.map((label, index) => ({
  key: String(index),
  label,
}));

const HOUR_COLS: HeatKey[] = Array.from({ length: 24 }, (_, hour) => ({
  key: String(hour),
  label: hour % 3 === 0 ? String(hour) : "",
}));

/** Only one hour carries data when the import had no clock time. */
const UNKNOWN_HOUR_COL: HeatKey = { key: "0", label: "ไม่ทราบเวลา" };

type OrderStats = {
  monthly: MonthlyReportRow[];
  monthlyError: string | null;
  summary: ReportSummaryWithCosts | null;
  summaryError: string | null;
  activity: ActivityReport | null;
  activityError: string | null;
  heatmap: HeatmapPeriod[] | null;
  heatmapError: string | null;
};

const EMPTY_STATS: OrderStats = {
  monthly: [],
  monthlyError: null,
  summary: null,
  summaryError: null,
  activity: null,
  activityError: null,
  heatmap: null,
  heatmapError: null,
};

function averageOrderSatang(row: MonthlyReportRow): number {
  return row.orders_count > 0
    ? Math.round(row.revenue_satang / row.orders_count)
    : 0;
}

/**
 * The "สถิติออเดอร์" panel body. Mounted only when the panel is opened, so the
 * monthly series, the summary and the activity matrix load lazily.
 */
export function OrderStatsPanel({
  range = {},
  showFinancialBars = false,
}: {
  range?: { from?: string; to?: string };
  showFinancialBars?: boolean;
} = {}) {
  const canSeeMargin = useCanSeeMargin();
  const role = useAuthStore((state) => state.user?.role);
  const canSeeCostProfitTable =
    role === "owner" || role === "admin" || role === "manager";
  const [stats, setStats] = useState<OrderStats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    setLoading(true);

    Promise.allSettled([
      getMonthlyReport(range, signal),
      getReportSummary(range, signal),
      getActivityReport(range, signal),
      getSalesHeatmap("day", range, signal),
    ]).then(([monthly, summary, activity, heatmap]) => {
      if (signal.aborted) {
        return;
      }
      setStats({
        monthly: monthly.status === "fulfilled" ? monthly.value.items : [],
        monthlyError:
          monthly.status === "rejected" ? reasonText(monthly.reason) : null,
        summary: summary.status === "fulfilled" ? summary.value : null,
        summaryError:
          summary.status === "rejected" ? reasonText(summary.reason) : null,
        activity: activity.status === "fulfilled" ? activity.value : null,
        activityError:
          activity.status === "rejected" ? reasonText(activity.reason) : null,
        heatmap:
          heatmap.status === "fulfilled"
            ? heatmap.value.cells
                .filter((cell) => cell.day)
                .map((cell) => ({
                  key: cell.day as string,
                  orders_count: cell.orders_count,
                  revenue_satang: cell.revenue_satang,
                  customers: cell.customers,
                }))
            : null,
        heatmapError:
          heatmap.status === "rejected" ? reasonText(heatmap.reason) : null,
      });
      setLoading(false);
    });

    return () => controller.abort();
  }, [range, reloadKey]);

  const retry = () => setReloadKey((value) => value + 1);

  const monthlyOptions = useMemo<StatOption[]>(() => {
    const rows = stats.monthly;
    const labels = rows.map((row) => formatMonth(row.month));
    const orderPoints = rows.map((row, index) => ({
      x: labels[index],
      y: row.orders_count,
    }));
    const revenuePoints = rows.map((row, index) => ({
      x: labels[index],
      y: row.revenue_satang,
    }));
    const comboRows = rows.map((row, index) => ({
      x: labels[index],
      bar: row.orders_count,
      line: averageOrderSatang(row),
    }));
    const ordersTotal = rows.reduce((sum, row) => sum + row.orders_count, 0);
    const revenueTotal = rows.reduce((sum, row) => sum + row.revenue_satang, 0);
    const best = rows.reduce<MonthlyReportRow | null>(
      (top, row) => (top === null || row.orders_count > top.orders_count ? row : top),
      null,
    );
    const state = loading ? "loading" : stats.monthlyError ? "error" : "ready";
    const error = stats.monthlyError ?? undefined;

    return [
      {
        value: "line",
        label: "Orders trend",
        summary: best
          ? `${formatCount(rows.length)} เดือน · ${formatCount(
              ordersTotal,
            )} ออเดอร์ · สูงสุด ${formatMonth(best.month)} ${formatCount(
              best.orders_count,
            )} ออเดอร์`
          : undefined,
        state,
        error,
        chart: (
          <LineChartTrend
            title="ออเดอร์ต่อเดือน"
            description="จำนวนออเดอร์ที่ปิดการขายได้ในแต่ละเดือน (ไม่นับที่ยกเลิกหรือคืนเงิน)"
            points={orderPoints}
            label="ออเดอร์"
            valueKind="count"
            height="sm"
            emptyMessage="ยังไม่มีข้อมูลออเดอร์รายเดือน"
          />
        ),
      },
      {
        value: "area",
        label: "Revenue trend",
        summary: `${formatCount(rows.length)} เดือน · รายได้รวม ${formatTHB(
          revenueTotal,
        )}`,
        state,
        error,
        chart: (
          <AreaTrend
            title="รายได้ต่อเดือน"
            description="ยอดขายหลังต่อรองในแต่ละเดือน — พื้นที่คือยอดที่ไหลต่อเนื่องตามเวลา"
            points={revenuePoints}
            label="รายได้"
            valueKind="baht"
            height="sm"
            emptyMessage="ยังไม่มีข้อมูลรายได้รายเดือน"
          />
        ),
      },
      {
        value: "combo",
        label: "Orders + Avg",
        summary: best
          ? `${formatCount(ordersTotal)} ออเดอร์ · ยอดเฉลี่ยต่อออเดอร์ ${formatTHB(
              Math.round(revenueTotal / Math.max(ordersTotal, 1)),
            )}`
          : undefined,
        state,
        error,
        chart: (
          <ComboChart
            title="ออเดอร์กับยอดเฉลี่ยต่อออเดอร์"
            description="แท่งคือจำนวนออเดอร์ (แกนซ้าย) เส้นคือยอดเฉลี่ยต่อออเดอร์ (แกนขวา)"
            rows={comboRows}
            barLabel="ออเดอร์"
            lineLabel="ยอดเฉลี่ย"
            barKind="count"
            lineKind="baht"
            height="sm"
            emptyMessage="ยังไม่มีข้อมูลพอสำหรับกราฟคู่"
          />
        ),
      },
    ];
  }, [loading, stats.monthly, stats.monthlyError]);

  const activityOptions = useMemo<StatOption[]>(() => {
    const activity = stats.activity;
    const buckets = activity?.by_weekday_hour ?? [];
    const hasTimeData = activity?.has_time_data === true;
    const totalOrders = buckets.reduce((sum, bucket) => sum + bucket.orders_count, 0);
    const byWeekday = WEEKDAYS.map((label, index) => ({
      label,
      value: buckets
        .filter((bucket) => bucket.weekday === index)
        .reduce((sum, bucket) => sum + bucket.orders_count, 0),
    }));
    const bestDay = byWeekday.reduce<{ label: string; value: number } | null>(
      (best, row) => (best === null || row.value > best.value ? row : best),
      null,
    );
    const cells: HeatCell[] = buckets
      .filter((bucket) => bucket.weekday >= 0 && bucket.weekday <= 6)
      .filter((bucket) => bucket.hour >= 0 && bucket.hour <= 23)
      .filter((bucket) => hasTimeData || bucket.hour === 0)
      .map((bucket) => ({
        row: String(bucket.weekday),
        col: hasTimeData ? String(bucket.hour) : "0",
        value: bucket.orders_count,
        note: hasTimeData
          ? `${WEEKDAYS[bucket.weekday]} ${bucket.hour}:00 · ${formatCount(
              bucket.orders_count,
            )} ออเดอร์`
          : `${WEEKDAYS[bucket.weekday]} · ${formatCount(bucket.orders_count)} ออเดอร์`,
        text: bucket.orders_count > 0 ? String(bucket.orders_count) : undefined,
      }));
    const state = loading ? "loading" : stats.activityError ? "error" : "ready";
    const error = stats.activityError ?? undefined;

    return [
      {
        value: "heatmap",
        label: "Day × Hour",
        summary: bestDay
          ? `${formatCount(totalOrders)} ออเดอร์ · ขายดีที่สุดวัน${bestDay.label} ${formatCount(
              bestDay.value,
            )} ออเดอร์`
          : undefined,
        state,
        error,
        chart: (
          <GridHeatmap
            title="วันในสัปดาห์ × ชั่วโมงที่ปิดการขาย"
            description={
              hasTimeData
                ? "แถว = วันในสัปดาห์ (จ.–อา.) · คอลัมน์ = ชั่วโมง (0–23 เวลาไทย) · ตัวเลขในช่องคือจำนวนออเดอร์"
                : "แถว = วันในสัปดาห์ (จ.–อา.) · คอลัมน์ = เวลาที่ปิดการขาย (ไม่ทราบเวลา) · ตัวเลขในช่องคือจำนวนออเดอร์"
            }
            caveat={
              hasTimeData
                ? undefined
                : "งานที่นำเข้ามาไม่มีเวลาขาย (ทุกออเดอร์อยู่ที่ 00:00) จึงเหลือแกนวันในสัปดาห์อย่างเดียว ไม่ได้วาดชั่วโมงที่ไม่มีข้อมูล"
            }
            rows={WEEKDAY_ROWS}
            cols={hasTimeData ? HOUR_COLS : [UNKNOWN_HOUR_COL]}
            cells={cells}
            valueKind="count"
            rowWidth={40}
            cellClassName="h-5"
            emptyMessage="ยังไม่มีข้อมูลช่วงเวลาที่ขาย"
          />
        ),
      },
      {
        value: "weekday",
        label: "By weekday",
        summary: bestDay
          ? `วัน${bestDay.label} มีออเดอร์มากที่สุด ${formatCount(bestDay.value)} ออเดอร์`
          : undefined,
        state,
        error,
        chart: (
          <BarsChart
            title="ออเดอร์ตามวันในสัปดาห์"
            description="รวมทุกชั่วโมงของแต่ละวัน · เรียงตามวัน จ. ถึง อา. ไม่ใช่ตามจำนวน"
            rows={byWeekday.map((row) => ({ label: row.label, values: [row.value] }))}
            series={[{ label: "ออเดอร์", valueKind: "count" }]}
            sort="none"
            height="sm"
            emptyMessage="ยังไม่มีข้อมูลวันในสัปดาห์"
          />
        ),
      },
    ];
  }, [loading, stats.activity, stats.activityError]);

  const waterfallOptions = useMemo<StatOption[]>(() => {
    const summary = stats.summary;
    const rows = summary
      ? [
          { label: "รายได้รวม", values: [summary.revenue_satang] },
          { label: "ต้นทุนสินค้า", values: [summary.cost_satang] },
          { label: "ค่าส่งที่ลูกค้าจ่าย", values: [summary.shipping_paid_satang ?? 0] },
          { label: "ค่าส่งจริง", values: [summary.shipping_actual_satang ?? 0] },
          { label: "ค่าธรรมเนียม", values: [summary.fees_satang ?? 0] },
          { label: "กำไรจริง", values: [summary.profit_satang] },
        ].filter((row) => row.values[0] !== 0 || row.label === "กำไรจริง")
      : [];

    return [
      {
        value: "profit",
        label: "สรุปเงิน",
        summary: summary
          ? `กำไร ${formatTHB(summary.profit_satang)} · กำไร ${formatMargin(
              summary.margin_bp,
            )} · รายได้ ${formatTHB(summary.revenue_satang)}`
          : undefined,
        state: loading ? "loading" : stats.summaryError ? "error" : "ready",
        error: stats.summaryError ?? undefined,
        chart: (
          <BarsChart
            title="สรุปรายได้ ต้นทุน และกำไร"
            description="แต่ละแท่งแสดงยอดเงินจริง (บาท) เทียบกันตรง ๆ"
            rows={rows}
            series={[{ label: "จำนวนเงิน", valueKind: "baht" }]}
            orientation="horizontal"
            sort="none"
            labelWidth={112}
            height="sm"
            emptyMessage="ยังไม่มีข้อมูลกำไร"
          />
        ),
      },
    ];
  }, [loading, stats.summary, stats.summaryError]);

  return (
    <div id="stats-order-stats-div-1" data-testid="stats-order-stats-div-1" className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-2">
      <div id="stats-order-stats-div-2" data-testid="stats-order-stats-div-2" className="min-w-0 xl:col-span-2">
        {stats.heatmap ? (
          <HeatmapCard
            title="ออเดอร์รายวัน"
            description="หนึ่งช่องต่อหนึ่งวัน สีเข้มคือวันที่ขายได้มาก"
            periods={stats.heatmap}
            periodGrain="day"
            range={{ from: range.from, to: range.to }}
            emptyMessage="ยังไม่มีออเดอร์ในช่วงนี้"
          />
        ) : (
          <StatSection
            className="xl:col-span-2"
            title="ออเดอร์รายวัน"
            options={[
              {
                value: "heatmap",
                label: "Calendar",
                chart: (
                  <p data-testid="stats-order-stats-p-1" className="text-xs text-muted-foreground">
                    {stats.heatmapError ?? "ยังไม่มีข้อมูลรายวัน"}
                  </p>
                ),
              },
            ]}
            onRetry={retry}
          />
        )}
      </div>
      {showFinancialBars && canSeeCostProfitTable ? (
        <StatSection
          className="min-w-0 xl:col-span-2"
          title="สรุปรายรับ ต้นทุน กำไร รายเดือน"
          options={[
            {
              value: "financial-bars",
              label: "รายรับ / ต้นทุน / กำไร",
              summary:
                stats.monthly.length > 0
                  ? `${formatCount(stats.monthly.length)} เดือน · ขายได้ ${formatCount(
                      stats.monthly.reduce((sum, row) => sum + row.qty_total, 0),
                    )} ชิ้น · รายรับ ${formatTHB(
                      stats.monthly.reduce((sum, row) => sum + row.revenue_satang, 0),
                    )} · ต้นทุน ${formatTHB(
                      stats.monthly.reduce((sum, row) => sum + (row.cost_satang ?? 0), 0),
                    )} · กำไร ${formatTHB(
                      stats.monthly.reduce((sum, row) => sum + (row.profit_satang ?? 0), 0),
                    )}`
                  : undefined,
              state: loading ? "loading" : stats.monthlyError ? "error" : "ready",
              error: stats.monthlyError ?? undefined,
              chart: (
                <MonthlyFinancialBars
                  rows={stats.monthly}
                  showTable={canSeeCostProfitTable}
                />
              ),
            },
          ]}
          onRetry={retry}
        />
      ) : (
        <StatSection
          className="min-w-0 xl:col-span-2"
          title="ยอดขายรายเดือน"
          options={monthlyOptions}
          onRetry={retry}
        />
      )}
      <StatSection
        className="min-w-0"
        title="ช่วงเวลาที่ขายดี"
        options={activityOptions}
        onRetry={retry}
      />
      {canSeeMargin ? (
        <StatSection
          className="min-w-0"
          title="สรุปรายได้ ต้นทุน และกำไร"
          options={waterfallOptions}
          onRetry={retry}
        />
      ) : null}
    </div>
  );
}