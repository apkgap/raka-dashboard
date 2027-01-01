"use client";

import { useEffect, useMemo, useState } from "react";
import { RiArrowDownSLine } from "@remixicon/react";

import { AreaTrend } from "@/components/charts/area-trend";
import { BarsChart } from "@/components/charts/bars";
import { ComboChart } from "@/components/charts/combo";
import {
  HeatmapCard,
  type HeatmapCellSelection,
  type HeatmapPeriod,
} from "@/components/charts/heatmap-card";
import { HeatmapOrdersSheet } from "@/components/reports/heatmap-orders-sheet";
import { LineChartTrend } from "@/components/charts/line-trend";
import { reasonText } from "@/components/stats/errors";
import { MonthlyFinancialBars } from "@/components/stats/monthly-financial-bars";
import { OrderCalendar } from "@/components/stats/order-calendar";
import {
  RangeSummaryBanner,
  formatThaiShortDate,
  getDailyVisualMode,
} from "@/components/reports/range-summary";
import { StatSection, type StatOption } from "@/components/stats/stat-section";
import { getSalesHeatmap } from "@/lib/api/analytics";
import { getActivityReport, getMonthlyReport, getReportSummary } from "@/lib/api/reports";
import { formatCount, formatMonth, formatTHB } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth";
import type { ActivityReport, MonthlyReportRow } from "@/types/api";
import type { ReportSummaryWithCosts } from "@/types/analytics";

const WEEKDAYS = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];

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
 * The "สถิติออเดอร์" panel body — 2 clean responsive accordions:
 * 1) ออเดอร์รายวัน (tabs: Day heatmap / Week weekday bars)
 * 2) สรุปรายรับ ต้นทุน กำไร รายเดือน (horizontal bars + merged summary & monthly tables)
 */
export function OrderStatsPanel({
  range = {},
  showFinancialBars = false,
}: {
  range?: { from?: string; to?: string };
  showFinancialBars?: boolean;
} = {}) {
  const role = useAuthStore((state) => state.user?.role);
  const canSeeCostProfitTable =
    role === "owner" || role === "admin" || role === "manager";

  const [stats, setStats] = useState<OrderStats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [dailyTab, setDailyTab] = useState<"day" | "week" | "month">("day");
  const [openDaily, setOpenDaily] = useState(true);
  const [openMonthly, setOpenMonthly] = useState(false);
  const [selectedCell, setSelectedCell] = useState<HeatmapCellSelection | null>(null);

  const isAllOrders = !showFinancialBars;
  const secondTab = isAllOrders
    ? ({ id: "month", label: "รายเดือน" } as const)
    : ({ id: "week", label: "วันในสัปดาห์" } as const);
  const activeDailyTab = dailyTab === "day" ? "day" : secondTab.id;
  const dailyVisualMode = getDailyVisualMode(range);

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

  const byWeekday = useMemo(() => {
    const buckets = stats.activity?.by_weekday_hour ?? [];
    return WEEKDAYS.map((label, index) => ({
      label,
      value: buckets
        .filter((bucket) => bucket.weekday === index)
        .reduce((sum, bucket) => sum + bucket.orders_count, 0),
    }));
  }, [stats.activity]);

  const totalOrders = byWeekday.reduce((sum, row) => sum + row.value, 0);
  const bestDay = byWeekday.reduce<{ label: string; value: number } | null>(
    (best, row) => (best === null || row.value > best.value ? row : best),
    null,
  );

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
            description="ยอดขายหลังต่อรองในแต่ละเดือน"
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

  const monthlyQtyTotal = stats.monthly.reduce((sum, row) => sum + row.qty_total, 0);
  const monthlyRevTotal = stats.monthly.reduce((sum, row) => sum + row.revenue_satang, 0);
  const monthlyCostTotal = stats.monthly.reduce((sum, row) => sum + (row.cost_satang ?? 0), 0);
  const monthlyProfitTotal = stats.monthly.reduce((sum, row) => sum + (row.profit_satang ?? 0), 0);

  return (
    <div id="stats-order-stats-div-1" data-testid="stats-order-stats-div-1" className="space-y-3">
      {stats.summary ? (
        <RangeSummaryBanner
          summary={stats.summary}
          range={range}
          prefix={isAllOrders ? "สรุปออเดอร์รวม" : "ช่วงที่เลือก"}
          id="order-stats-summary-banner"
        />
      ) : null}

      {/* Accordion 1: ออเดอร์รายวัน (Adaptive: Bars / Calendar / Heatmap) */}
      <section data-testid="stats-order-stats-section-1"
        id="order-stats-accordion-daily"
        className="overflow-hidden rounded-lg border bg-card"
      >
        <div data-testid="stats-order-stats-div-1" id="stats-order-stats-div-1" className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <button data-testid="stats-order-stats-button-1"
            id="order-stats-toggle-daily"
            type="button"
            aria-expanded={openDaily}
            aria-controls="order-stats-panel-daily"
            onClick={() => setOpenDaily((prev) => !prev)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <RiArrowDownSLine data-testid="stats-order-stats-RiArrowDownSLine-1" id="stats-order-stats-RiArrowDownSLine-1"
              className={cn(
                "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200",
                openDaily && "rotate-180",
              )}
            />
            <div data-testid="stats-order-stats-div-2" id="stats-order-stats-div-2" className="min-w-0">
              <p data-testid="stats-order-stats-p-1" id="stats-order-stats-p-1" className="truncate text-sm font-medium">
                {activeDailyTab === "month" ? "ออเดอร์รายเดือน" : "ออเดอร์รายวัน"}
              </p>
              <p data-testid="stats-order-stats-p-2" id="stats-order-stats-p-2" className="truncate text-xs text-muted-foreground">
                {bestDay
                  ? `${formatCount(totalOrders)} ออเดอร์ · ขายดีที่สุดวัน${bestDay.label} ${formatCount(bestDay.value)} ออเดอร์`
                  : isAllOrders
                    ? "ดูยอดออเดอร์รายวันหรือแยกตามเดือน"
                    : "ดูยอดออเดอร์รายวันหรือแยกตามวันในสัปดาห์"}
              </p>
            </div>
          </button>

          <div data-testid="stats-order-stats-div-3"
            id="order-stats-daily-tabs"
            role="tablist"
            aria-label={isAllOrders ? "มุมมองออเดอร์รายวันหรือรายเดือน" : "มุมมองออเดอร์รายวัน"}
            className="inline-flex shrink-0 items-center rounded-md border bg-muted/40 p-0.5 text-xs"
          >
            {(
              [
                { id: "day", label: "รายวัน" },
                secondTab,
              ] as const
            ).map((tab) => {
              const active = activeDailyTab === tab.id;
              return (
                <button data-testid="stats-order-stats-button-2"
                  id={`order-stats-daily-tab-${tab.id}`}
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setDailyTab(tab.id);
                    setOpenDaily(true);
                  }}
                  className={cn(
                    "rounded-sm px-2.5 py-1 transition-colors",
                    active
                      ? "bg-primary font-semibold text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {openDaily && (
          <div data-testid="stats-order-stats-div-4"
            id="order-stats-panel-daily"
            className="border-t px-3 py-3 sm:px-4"
          >
            {activeDailyTab === "day" ? (
              stats.heatmap ? (
                dailyVisualMode === "bars" ? (
                  <BarsChart
                    title="ยอดขายรายวัน (กราฟแท่ง)"
                    description="ช่วงสั้นแสดงเป็นแท่งเพื่อให้เทียบแต่ละวันได้ง่าย · กดแท่งเพื่อดูออเดอร์"
                    rows={[...stats.heatmap]
                      .sort((a, b) => a.key.localeCompare(b.key))
                      .map((p) => ({
                        label: formatThaiShortDate(p.key),
                        values: [p.orders_count],
                      }))}
                    series={[{ label: "ออเดอร์", valueKind: "count" }]}
                    sort="none"
                    height="sm"
                    emptyMessage="ยังไม่มีออเดอร์ในช่วงนี้"
                    onRowClick={(label) => {
                      const period = stats.heatmap?.find(
                        (p) => formatThaiShortDate(p.key) === label,
                      );
                      if (period) {
                        setSelectedCell({
                          key: period.key,
                          label,
                          from: period.key,
                          to: period.key,
                          orders: period.orders_count,
                          revenue: period.revenue_satang,
                        });
                      }
                    }}
                  />
                ) : dailyVisualMode === "calendar" ? (
                  <OrderCalendar
                    periods={stats.heatmap}
                    range={{ from: range.from, to: range.to }}
                    onDayClick={setSelectedCell}
                  />
                ) : (
                  <HeatmapCard
                    title="ออเดอร์รายวัน"
                    description="หนึ่งช่องต่อหนึ่งวัน สีเข้มคือวันที่ขายได้มาก · กดช่องเพื่อดูออเดอร์"
                    periods={stats.heatmap}
                    periodGrain="day"
                    range={{ from: range.from, to: range.to }}
                    onCellClick={setSelectedCell}
                    emptyMessage="ยังไม่มีออเดอร์ในช่วงนี้"
                  />
                )
              ) : (
                <p id="stats-order-stats-p-1" data-testid="stats-order-stats-p-1" className="py-4 text-center text-xs text-muted-foreground">
                  {stats.heatmapError ?? "ยังไม่มีข้อมูลรายวัน"}
                </p>
              )
            ) : activeDailyTab === "month" ? (
              <BarsChart
                title="ออเดอร์รายเดือน"
                description="จำนวนออเดอร์รวมของแต่ละเดือนทั้งหมด · กดแท่งเพื่อดูออเดอร์"
                rows={stats.monthly.map((row) => ({
                  label: formatMonth(row.month),
                  values: [row.orders_count],
                }))}
                series={[{ label: "ออเดอร์", valueKind: "count" }]}
                sort="none"
                height="sm"
                emptyMessage="ยังไม่มีข้อมูลรายเดือน"
                onRowClick={(label) => {
                  const row = stats.monthly.find(
                    (item) => formatMonth(item.month) === label,
                  );
                  if (row) {
                    const [y, m] = row.month.split("-").map(Number);
                    const lastDay = y && m ? new Date(y, m, 0).getDate() : 28;
                    setSelectedCell({
                      key: row.month,
                      label,
                      from: `${row.month}-01`,
                      to: `${row.month}-${String(lastDay).padStart(2, "0")}`,
                      orders: row.orders_count,
                      revenue: row.revenue_satang,
                    });
                  }
                }}
              />
            ) : (
              <BarsChart
                title="ออเดอร์ตามวันในสัปดาห์"
                description="รวมทุกชั่วโมงของแต่ละวัน · เรียง จ. ถึง อา. · กดแท่งเพื่อดูออเดอร์"
                rows={byWeekday.map((row) => ({ label: row.label, values: [row.value] }))}
                series={[{ label: "ออเดอร์", valueKind: "count" }]}
                sort="none"
                height="sm"
                emptyMessage="ยังไม่มีข้อมูลวันในสัปดาห์"
                onRowClick={(label) => {
                  const weekdayIdx = WEEKDAYS.indexOf(label);
                  const fallbackFrom = stats.heatmap?.[0]?.key;
                  const fallbackTo = stats.heatmap?.[stats.heatmap.length - 1]?.key;
                  const from = range.from ?? fallbackFrom;
                  const to = range.to ?? fallbackTo;
                  if (weekdayIdx >= 0 && from && to) {
                    setSelectedCell({
                      key: `weekday-${weekdayIdx}`,
                      label: `วัน${label}`,
                      from,
                      to,
                      orders: byWeekday[weekdayIdx]?.value ?? 0,
                      revenue: 0,
                      weekday: weekdayIdx,
                    });
                  }
                }}
              />
            )}
          </div>
        )}
      </section>

      {/* Accordion 2: สรุปรายรับ ต้นทุน กำไร รายเดือน (merged summary + monthly tables) */}
      <section data-testid="stats-order-stats-section-2"
        id="order-stats-accordion-monthly"
        className="overflow-hidden rounded-lg border bg-card"
      >
        <button data-testid="stats-order-stats-button-3"
          id="order-stats-toggle-monthly"
          type="button"
          aria-expanded={openMonthly}
          aria-controls="order-stats-panel-monthly"
          onClick={() => setOpenMonthly((prev) => !prev)}
          className="flex w-full items-center gap-2 px-3 py-2.5 text-left sm:px-4"
        >
          <RiArrowDownSLine data-testid="stats-order-stats-RiArrowDownSLine-2" id="stats-order-stats-RiArrowDownSLine-2"
            className={cn(
              "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200",
              openMonthly && "rotate-180",
            )}
          />
          <div data-testid="stats-order-stats-div-5" id="stats-order-stats-div-5" className="min-w-0 flex-1">
            <p data-testid="stats-order-stats-p-3" id="stats-order-stats-p-3" className="truncate text-sm font-medium">
              {showFinancialBars && canSeeCostProfitTable
                ? "สรุปรายรับ ต้นทุน กำไร รายเดือน"
                : "ยอดขายรายเดือน"}
            </p>
            {showFinancialBars && canSeeCostProfitTable && stats.monthly.length > 0 && (
              <p data-testid="stats-order-stats-p-4" id="stats-order-stats-p-4" className="truncate text-xs text-muted-foreground">
                {`${formatCount(stats.monthly.length)} เดือน · ขายได้ ${formatCount(
                  monthlyQtyTotal,
                )} ชิ้น · รายรับ ${formatTHB(monthlyRevTotal)} · ต้นทุน ${formatTHB(
                  monthlyCostTotal,
                )} · กำไร ${formatTHB(monthlyProfitTotal)}`}
              </p>
            )}
          </div>
        </button>

        {openMonthly && (
          <div data-testid="stats-order-stats-div-6"
            id="order-stats-panel-monthly"
            className="border-t px-3 py-3 sm:px-4"
          >
            {showFinancialBars && canSeeCostProfitTable ? (
              loading && stats.monthly.length === 0 ? (
                <p data-testid="stats-order-stats-p-5" id="stats-order-stats-p-5" className="py-6 text-center text-xs text-muted-foreground">กำลังโหลด...</p>
              ) : stats.monthlyError ? (
                <p data-testid="stats-order-stats-p-6" id="stats-order-stats-p-6" className="py-6 text-center text-xs text-destructive">{stats.monthlyError}</p>
              ) : (
                <MonthlyFinancialBars
                  rows={stats.monthly}
                  summary={stats.summary}
                  showTable={canSeeCostProfitTable}
                />
              )
            ) : (
              <StatSection
                className="min-w-0"
                title="ยอดขายรายเดือน"
                options={monthlyOptions}
                onRetry={retry}
              />
            )}
          </div>
        )}
      </section>

      <HeatmapOrdersSheet
        selection={selectedCell}
        onClose={() => setSelectedCell(null)}
      />
    </div>
  );
}
