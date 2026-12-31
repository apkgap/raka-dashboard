"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RiErrorWarningLine, RiArrowRightLine, RiRefreshLine } from "@remixicon/react";

import { getOverview } from "@/lib/api/dashboard";
import { getReportSummary } from "@/lib/api/reports";
import { ApiError } from "@/lib/api/client";
import { isRangeInvalid, resolveRange } from "@/lib/date-range";
import { daysAgo, formatDate, toDateInput } from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type { Overview, ReportSummary } from "@/types/api";
import {
  DateRangeFilter,
  type RangePreset,
} from "@/components/dashboard/date-range-filter";
import { OverviewSkeleton } from "@/components/dashboard/overview-skeleton";
import { RecentOrdersTable } from "@/components/dashboard/recent-orders";
import { HeatmapCard, type HeatmapPeriod } from "@/components/charts/heatmap-card";
import { OrderCalendar } from "@/components/stats/order-calendar";
import { SalesChart, type SalesChartMode } from "@/components/dashboard/sales-chart";
import { SectionCards } from "@/components/dashboard/section-cards";
import { PageHeader } from "@/components/layout/page-header";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function NoAccess() {
  return (
    <Card data-testid="home-Card-1" id="home-Card-1" className="home-Card-1">
      <CardHeader data-testid="home-CardHeader-1" id="home-CardHeader-1" className="home-CardHeader-1">
        <CardTitle data-testid="home-CardTitle-1" id="home-CardTitle-1" className="home-CardTitle-1">ไม่มีสิทธิ์ดูภาพรวม</CardTitle>
        <CardDescription data-testid="home-CardDescription-1" id="home-CardDescription-1" className="home-CardDescription-1">
          บัญชี staff ใช้สร้างออเดอร์ได้ แต่ไม่สามารถดูรายงานยอดขายได้
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="home-CardContent-1" id="home-CardContent-1" className="home-CardContent-1">
        <Button data-testid="home-Button-1" id="home-Button-1" className="home-Button-1" asChild>
          <Link data-testid="home-Link-1" id="home-Link-1" className="home-Link-1" href="/orders/new">
            ไปที่สร้างออเดอร์ (POS)
            <RiArrowRightLine data-testid="home-RiArrowRightLine-1" id="home-RiArrowRightLine-1" className="h-4 w-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

export default function OverviewPage() {
  const user = useAuthStore((state) => state.user);
  const [preset, setPreset] = useState<RangePreset>("7d");
  const [customFrom, setCustomFrom] = useState(toDateInput(daysAgo(6)));
  const [customTo, setCustomTo] = useState(toDateInput(new Date()));
  const [reloadKey, setReloadKey] = useState(0);
  const [chartMode, setChartMode] = useState<SalesChartMode>("line");

  const [overview, setOverview] = useState<Overview | null>(null);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const customInvalid = isRangeInvalid(preset, customFrom, customTo);

  const range = useMemo(() => {
    if (customInvalid) {
      return null;
    }
    return resolveRange(preset, customFrom, customTo);
  }, [customFrom, customInvalid, customTo, preset]);

  useEffect(() => {
    if (!range || user?.role === "staff") {
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.allSettled([
      getOverview(range.from, range.to),
      getReportSummary({ from: range.from, to: range.to }),
    ])
      .then(([overviewResult, summaryResult]) => {
        if (cancelled) {
          return;
        }
        if (overviewResult.status === "fulfilled") {
          setOverview(overviewResult.value);
        }
        if (summaryResult.status === "fulfilled") {
          setSummary(summaryResult.value);
        }
        if (overviewResult.status === "rejected" && summaryResult.status === "rejected") {
          throw overviewResult.reason;
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err
              : new Error("ไม่สามารถโหลดข้อมูลภาพรวมได้"),
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [range, reloadKey, user?.role]);

  if (user?.role === "staff") {
    return (
      <div id="home-div-1" data-testid="home-div-1" className="space-y-4">
        <PageHeader
          title="ภาพรวม"
          description="รายงานยอดขายสำหรับ owner, admin, manager และ viewer"
        />
        <NoAccess />
      </div>
    );
  }

  const notReady =
    error instanceof ApiError && (error.status === 404 || error.status === 501);
  const isAllPreset = preset === "all";
  const currentOverview =
    !error &&
    overview &&
    (isAllPreset || (overview.from === range?.from && overview.to === range?.to))
      ? overview
      : null;

  return (
    <div id="home-div-2" data-testid="home-div-2" className="space-y-4">
      <PageHeader
        title="ภาพรวม"
        description="ยอดขาย จำนวนออเดอร์ และออเดอร์ค้างส่ง ตามช่วงวันที่"
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => setReloadKey((value) => value + 1)}
            disabled={loading || customInvalid}
          >
            <RiRefreshLine className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            รีเฟรช
          </Button>
        }
      />

      <div id="home-div-3" data-testid="home-div-3" className="flex flex-col gap-2 rounded-lg border bg-background p-3 sm:flex-row sm:items-center sm:justify-between">
        <DateRangeFilter
          preset={preset}
          onPresetChange={setPreset}
          customFrom={customFrom}
          customTo={customTo}
          onCustomFromChange={setCustomFrom}
          onCustomToChange={setCustomTo}
          invalid={customInvalid}
        />
        <p id="home-p-1" data-testid="home-p-1" className="text-xs text-muted-foreground">
          {isAllPreset
            ? currentOverview
              ? `ตลอดกาล (${formatDate(currentOverview.from)} - ${formatDate(currentOverview.to)})`
              : "ตลอดกาล (ทั้งหมด)"
            : range && range.from && range.to
              ? `${formatDate(range.from)} - ${formatDate(range.to)}`
              : ""}
        </p>
      </div>

      {customInvalid && (
        <Alert data-testid="home-Alert-1" id="home-Alert-1" className="home-Alert-1" variant="warning">
          <RiErrorWarningLine data-testid="home-RiErrorWarningLine-1" id="home-RiErrorWarningLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="home-AlertTitle-1" id="home-AlertTitle-1" className="home-AlertTitle-1">ช่วงวันที่ไม่ถูกต้อง</AlertTitle>
          <AlertDescription data-testid="home-AlertDescription-1" id="home-AlertDescription-1" className="home-AlertDescription-1">
            กรุณาเลือกวันที่เริ่มต้นและสิ้นสุดให้ถูกต้อง
          </AlertDescription>
        </Alert>
      )}

      {range && error && (
        <Alert data-testid="home-Alert-2" id="home-Alert-2" className="home-Alert-2" variant={notReady ? "warning" : "destructive"}>
          <RiErrorWarningLine data-testid="home-RiErrorWarningLine-2" id="home-RiErrorWarningLine-2" className="h-4 w-4" />
          <AlertTitle data-testid="home-AlertTitle-2" id="home-AlertTitle-2" className="home-AlertTitle-2">
            {notReady ? "Endpoint ยังไม่พร้อม" : "โหลดข้อมูลไม่สำเร็จ"}
          </AlertTitle>
          <AlertDescription data-testid="home-AlertDescription-2" id="home-AlertDescription-2" className="home-AlertDescription-2">
            {notReady
              ? "UI ภาพรวมพร้อมใช้งานแล้ว แต่ Go API ยังไม่เปิด /api/v1/reports/overview"
              : error.message}
          </AlertDescription>
        </Alert>
      )}

      {range && loading && !currentOverview && <OverviewSkeleton />}

      {currentOverview && (
        <>
          <SectionCards overview={currentOverview} summary={summary} />

          <Card data-testid="home-Card-2" id="home-Card-2" className="home-Card-2">
            <CardHeader data-testid="home-CardHeader-2" id="home-CardHeader-2" className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div data-testid="home-div-1" id="home-sales-header-copy" className="space-y-1">
                <CardTitle data-testid="home-CardTitle-2" id="home-CardTitle-2" className="home-CardTitle-2">ยอดขายตามวัน</CardTitle>
                <CardDescription data-testid="home-CardDescription-2" id="home-CardDescription-2" className="home-CardDescription-2">
                  ยอดขายรับรู้ (paid/shipped ที่ชำระครบ) หน่วยบาท — ช่วงวันปรับจากปฏิทินด้านบน
                </CardDescription>
              </div>
              <div data-testid="home-div-2"
                id="home-sales-chart-mode"
                role="tablist"
                aria-label="รูปแบบกราฟยอดขายตามวัน"
                className="inline-flex w-fit shrink-0 items-center rounded-md border bg-muted/40 p-0.5 text-xs"
              >
                {(
                  [
                    { id: "line", label: "เส้น" },
                    { id: "heatmap", label: "Heatmap" },
                    { id: "bar", label: "แท่ง" },
                  ] as const
                ).map((item) => {
                  const active = chartMode === item.id;
                  return (
                    <button data-testid="home-button-1"
                      id={`home-sales-chart-mode-${item.id}`}
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setChartMode(item.id)}
                      className={
                        active
                          ? "rounded-sm bg-background px-2.5 py-1 font-medium text-foreground shadow-sm"
                          : "rounded-sm px-2.5 py-1 text-muted-foreground transition-colors hover:text-foreground"
                      }
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </CardHeader>
            <CardContent data-testid="home-CardContent-2" id="home-CardContent-2" className="home-CardContent-2">
              {chartMode === "heatmap" ? (
                (() => {
                  const periods: HeatmapPeriod[] = currentOverview.sales_series.map((p) => ({
                    key: p.date,
                    orders_count: p.orders_count,
                    revenue_satang: p.revenue_satang,
                    units_sold: p.units_sold,
                  }));
                  const spanDays =
                    Math.round(
                      (new Date(`${currentOverview.to}T00:00:00`).getTime() -
                        new Date(`${currentOverview.from}T00:00:00`).getTime()) /
                        86400000,
                    ) + 1;
                  const useCalendar = preset !== "year" && spanDays <= 62;

                  if (useCalendar) {
                    return (
                      <OrderCalendar
                        key={`${currentOverview.from}-${currentOverview.to}`}
                        periods={periods}
                        range={{ from: currentOverview.from, to: currentOverview.to }}
                        defaultMetric="revenue"
                        hideMetricSwitch
                      />
                    );
                  }

                  return (
                    <HeatmapCard
                      title="ปฏิทินความหนาแน่นรายปี"
                      description="ความหนาแน่นของยอดขายและออเดอร์ตามช่วงวันที่เลือก"
                      periods={periods}
                      defaultMetric="revenue"
                      grain="day"
                      grainOptions={[]}
                      range={{ from: currentOverview.from, to: currentOverview.to }}
                      embedded
                    />
                  );
                })()
              ) : (
                <SalesChart data={currentOverview.sales_series} loading={loading} mode={chartMode} />
              )}
            </CardContent>
          </Card>

          <RecentOrdersTable
            orders={currentOverview.recent_orders}
            loading={loading}
          />
        </>
      )}
    </div>
  );
}
