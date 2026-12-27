"use client";

import { useMemo, useState } from "react";
import { RiBarChartLine, RiFileTextLine } from "@remixicon/react";

import { BarsChart } from "@/components/charts/bars";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCount, formatMonth, formatTHB } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OrderSummary } from "@/types/api";

type ViewMode = "text" | "chart";

type MonthPoint = {
  month: string;
  label: string;
  revenue: number;
  orders: number;
  cumulative: number;
};

function buildStats(orders: OrderSummary[]): {
  points: MonthPoint[];
  totalRevenue: number;
  totalOrders: number;
  avgGapDays: number | null;
} {
  const valid = orders.filter(
    (order) => order.status !== "cancelled" && order.status !== "refunded",
  );
  const byMonth = new Map<string, { revenue: number; orders: number }>();
  for (const order of valid) {
    const key = order.sale_day.slice(0, 7);
    const current = byMonth.get(key) ?? { revenue: 0, orders: 0 };
    byMonth.set(key, {
      revenue: current.revenue + order.revenue_satang,
      orders: current.orders + 1,
    });
  }

  let running = 0;
  const points = [...byMonth.keys()].sort().map((key) => {
    const entry = byMonth.get(key) ?? { revenue: 0, orders: 0 };
    running += entry.revenue;
    return {
      month: key,
      label: formatMonth(key),
      revenue: entry.revenue,
      orders: entry.orders,
      cumulative: running,
    };
  });

  const days = [...new Set(valid.map((o) => o.sale_day.slice(0, 10)))]
    .sort()
    .map((d) => new Date(`${d}T00:00:00`).getTime())
    .filter((t) => Number.isFinite(t));
  let avgGapDays: number | null = null;
  if (days.length >= 2) {
    const span = (days[days.length - 1] - days[0]) / (1000 * 60 * 60 * 24);
    avgGapDays = Math.round(span / (days.length - 1));
  }

  return {
    points,
    totalRevenue: running,
    totalOrders: valid.length,
    avgGapDays,
  };
}

export function CustomerDetailStats({ orders }: { orders: OrderSummary[] }) {
  const [mode, setMode] = useState<ViewMode>("text");
  const { points, totalRevenue, totalOrders, avgGapDays } = useMemo(
    () => buildStats(orders),
    [orders],
  );

  const last = points.length > 0 ? points[points.length - 1] : null;
  const avgPerMonth = points.length > 0 ? Math.round(totalRevenue / points.length) : 0;

  return (
    <div id="stats-customer-detail-stats-div-1" data-testid="stats-customer-detail-stats-div-1" className="space-y-3">
      <div
        id="stats-customer-detail-stats-div-2"
        data-testid="stats-customer-detail-stats-div-2"
        className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
      >
        <div id="stats-customer-detail-stats-div-3" data-testid="stats-customer-detail-stats-div-3" className="space-y-0.5">
          <h2 id="stats-customer-detail-stats-h2-1" data-testid="stats-customer-detail-stats-h2-1" className="text-base font-semibold">
            สถิติการซื้อของลูกค้ารายนี้
          </h2>
          <p id="stats-customer-detail-stats-p-1" data-testid="stats-customer-detail-stats-p-1" className="text-xs text-muted-foreground">
            คำนวณจากออเดอร์ที่โหลดมาอยู่แล้ว · ไม่นับออเดอร์ที่ยกเลิกหรือคืนเงิน
          </p>
        </div>

        <div
          id="stats-customer-detail-stats-div-4"
          data-testid="stats-customer-detail-stats-div-4"
          role="group"
          aria-label="สลับมุมมองสถิติ"
          className="grid w-full grid-cols-2 rounded-lg border border-border bg-muted/60 p-0.5 sm:inline-flex sm:w-auto dark:border-zinc-700 dark:bg-zinc-900"
        >
          <button
            id="stats-customer-detail-stats-button-1"
            data-testid="stats-customer-detail-stats-button-1"
            type="button"
            onClick={() => setMode("text")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              mode === "text"
                ? "bg-background text-foreground shadow-sm dark:bg-zinc-700"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <RiFileTextLine id="stats-customer-detail-stats-RiFileTextLine-1" data-testid="stats-customer-detail-stats-RiFileTextLine-1" className="h-3.5 w-3.5" />
            ข้อความ
          </button>
          <button
            id="stats-customer-detail-stats-button-2"
            data-testid="stats-customer-detail-stats-button-2"
            type="button"
            onClick={() => setMode("chart")}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              mode === "chart"
                ? "bg-background text-foreground shadow-sm dark:bg-zinc-700"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <RiBarChartLine id="stats-customer-detail-stats-RiBarChartLine-1" data-testid="stats-customer-detail-stats-RiBarChartLine-1" className="h-3.5 w-3.5" />
            กราฟ
          </button>
        </div>
      </div>

      {mode === "text" ? (
        <Card id="stats-customer-detail-stats-Card-1" data-testid="stats-customer-detail-stats-Card-1" className="stats-customer-detail-stats-Card-1">
          <CardContent id="stats-customer-detail-stats-CardContent-1" data-testid="stats-customer-detail-stats-CardContent-1" className="space-y-4 pt-5">
            <div id="stats-customer-detail-stats-div-5" data-testid="stats-customer-detail-stats-div-5" className="grid gap-3 sm:grid-cols-3">
              <div id="stats-customer-detail-stats-div-6" data-testid="stats-customer-detail-stats-div-6" className="rounded-lg border border-border/80 bg-muted/30 p-3 dark:border-zinc-700/70 dark:bg-zinc-900/60">
                <p id="stats-customer-detail-stats-p-2" data-testid="stats-customer-detail-stats-p-2" className="text-xs text-muted-foreground">ยอดซื้อสะสม</p>
                <p id="stats-customer-detail-stats-p-3" data-testid="stats-customer-detail-stats-p-3" className="mt-1 text-xl font-semibold tabular-nums">
                  {formatTHB(totalRevenue)}
                </p>
                <p id="stats-customer-detail-stats-p-4" data-testid="stats-customer-detail-stats-p-4" className="mt-0.5 text-xs text-muted-foreground">
                  {last ? `${formatCount(points.length)} เดือน · ถึง ${last.label}` : "ยังไม่มีออเดอร์"}
                </p>
              </div>
              <div id="stats-customer-detail-stats-div-7" data-testid="stats-customer-detail-stats-div-7" className="rounded-lg border border-border/80 bg-muted/30 p-3 dark:border-zinc-700/70 dark:bg-zinc-900/60">
                <p id="stats-customer-detail-stats-p-5" data-testid="stats-customer-detail-stats-p-5" className="text-xs text-muted-foreground">จำนวนออเดอร์รวม</p>
                <p id="stats-customer-detail-stats-p-6" data-testid="stats-customer-detail-stats-p-6" className="mt-1 text-xl font-semibold tabular-nums">
                  {formatCount(totalOrders)} ออเดอร์
                </p>
                <p id="stats-customer-detail-stats-p-7" data-testid="stats-customer-detail-stats-p-7" className="mt-0.5 text-xs text-muted-foreground">
                  เฉลี่ยเดือนละ {formatTHB(avgPerMonth)}
                </p>
              </div>
              <div id="stats-customer-detail-stats-div-8" data-testid="stats-customer-detail-stats-div-8" className="rounded-lg border border-border/80 bg-muted/30 p-3 dark:border-zinc-700/70 dark:bg-zinc-900/60">
                <p id="stats-customer-detail-stats-p-8" data-testid="stats-customer-detail-stats-p-8" className="text-xs text-muted-foreground">ความถี่ในการซื้อ</p>
                <p id="stats-customer-detail-stats-p-9" data-testid="stats-customer-detail-stats-p-9" className="mt-1 text-xl font-semibold tabular-nums">
                  {avgGapDays !== null ? `ทุก ~${formatCount(avgGapDays)} วัน` : "-"}
                </p>
                <p id="stats-customer-detail-stats-p-10" data-testid="stats-customer-detail-stats-p-10" className="mt-0.5 text-xs text-muted-foreground">
                  {avgGapDays !== null ? "ระยะห่างเฉลี่ยต่อรอบ" : "ต้องมีอย่างน้อย 2 รอบซื้อ"}
                </p>
              </div>
            </div>

            {points.length === 0 ? (
              <p id="stats-customer-detail-stats-p-11" data-testid="stats-customer-detail-stats-p-11" className="py-4 text-center text-sm text-muted-foreground">
                ยังไม่มีออเดอร์ที่ปิดการขาย
              </p>
            ) : (
              <div id="stats-customer-detail-stats-div-9" data-testid="stats-customer-detail-stats-div-9" className="rounded-lg border border-border/80 px-4 py-3 text-sm dark:border-zinc-700/70">
                <p id="stats-customer-detail-stats-p-12" data-testid="stats-customer-detail-stats-p-12" className="mb-2 text-xs font-medium text-muted-foreground">
                  สรุปแยกตามเดือน
                </p>
                <ul id="stats-customer-detail-stats-ul-1" data-testid="stats-customer-detail-stats-ul-1" className="divide-y divide-border/60 dark:divide-zinc-800">
                  {points.map((point) => (
                    <li
                      id={`stats-customer-detail-stats-li-1-${point.month}`}
                      data-testid="stats-customer-detail-stats-li-1"
                      key={point.month}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <span id={`stats-customer-detail-stats-span-1-${point.month}`} data-testid="stats-customer-detail-stats-span-1" className="font-medium">
                        {point.label}
                      </span>
                      <span id={`stats-customer-detail-stats-span-2-${point.month}`} data-testid="stats-customer-detail-stats-span-2" className="tabular-nums text-foreground">
                        {formatTHB(point.revenue)} · {formatCount(point.orders)} ออเดอร์
                        <span id={`stats-customer-detail-stats-span-3-${point.month}`} data-testid="stats-customer-detail-stats-span-3" className="ml-2 text-xs text-muted-foreground">
                          (สะสม {formatTHB(point.cumulative)})
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <div id="stats-customer-detail-stats-div-10" data-testid="stats-customer-detail-stats-div-10" className="grid gap-4 md:grid-cols-2">
          <BarsChart
            title="ยอดซื้อต่อเดือน"
            description={`ยอดรวมสะสม ${formatTHB(totalRevenue)} · ${formatCount(points.length)} เดือน`}
            rows={points.map((point) => ({
              label: point.label,
              values: [point.revenue],
            }))}
            series={[{ label: "ยอดซื้อ", valueKind: "baht" }]}
            sort="none"
            height="sm"
            emptyMessage="ยังไม่มีออเดอร์ให้แสดงยอดซื้อรายเดือน"
          />
          <BarsChart
            title="จำนวนออเดอร์ต่อเดือน"
            description={`รวม ${formatCount(totalOrders)} ออเดอร์${avgGapDays !== null ? ` · เฉลี่ยทุก ~${formatCount(avgGapDays)} วัน` : ""}`}
            rows={points.map((point) => ({
              label: point.label,
              values: [point.orders],
            }))}
            series={[{ label: "ออเดอร์", valueKind: "count" }]}
            sort="none"
            height="sm"
            emptyMessage="ยังไม่มีออเดอร์ให้แสดงจำนวนต่อเดือน"
          />
          <Card id="stats-customer-detail-stats-Card-2" data-testid="stats-customer-detail-stats-Card-2" className="md:col-span-2">
            <CardHeader id="stats-customer-detail-stats-CardHeader-1" data-testid="stats-customer-detail-stats-CardHeader-1" className="pb-2">
              <CardTitle id="stats-customer-detail-stats-CardTitle-1" data-testid="stats-customer-detail-stats-CardTitle-1" className="text-sm font-semibold">
                สรุปยอดซื้อสะสม
              </CardTitle>
              <CardDescription id="stats-customer-detail-stats-CardDescription-1" data-testid="stats-customer-detail-stats-CardDescription-1" className="text-xs">
                {last ? `${formatCount(points.length)} เดือน · สะสมถึง ${last.label}` : "ยังไม่มีออเดอร์ที่ปิดการขาย"}
              </CardDescription>
            </CardHeader>
            <CardContent id="stats-customer-detail-stats-CardContent-2" data-testid="stats-customer-detail-stats-CardContent-2" className="text-2xl font-semibold tabular-nums">
              {formatTHB(totalRevenue)}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
