"use client";

import { useMemo } from "react";

import { BarsChart } from "@/components/charts/bars";
import { LineChartTrend } from "@/components/charts/line-trend";
import { StatCard } from "@/components/dashboard/stat-card";
import { formatCount, formatMonth, formatTHB } from "@/lib/format";
import type { OrderSummary } from "@/types/api";

type MonthPoint = {
  month: string;
  label: string;
  revenue: number;
  orders: number;
  cumulative: number;
};

/**
 * The customer page already holds every order of this person, so the three
 * charts below are computed from that array: no extra request, no busy state.
 * Cancelled and refunded orders are left out so the bars add up to the lifetime
 * revenue shown on the KPI cards above.
 */
function monthlyPoints(orders: OrderSummary[]): MonthPoint[] {
  const byMonth = new Map<string, { revenue: number; orders: number }>();
  for (const order of orders) {
    if (order.status === "cancelled" || order.status === "refunded") {
      continue;
    }
    const key = order.sale_day.slice(0, 7);
    const current = byMonth.get(key) ?? { revenue: 0, orders: 0 };
    byMonth.set(key, {
      revenue: current.revenue + order.revenue_satang,
      orders: current.orders + 1,
    });
  }

  let running = 0;
  return [...byMonth.keys()]
    .sort()
    .map((key) => {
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
}

export function CustomerDetailStats({ orders }: { orders: OrderSummary[] }) {
  const points = useMemo(() => monthlyPoints(orders), [orders]);
  const total = points.reduce((sum, point) => sum + point.revenue, 0);
  const last = points.length > 0 ? points[points.length - 1] : null;

  return (
    <div id="stats-customer-detail-stats-div-1" data-testid="stats-customer-detail-stats-div-1" className="space-y-3">
      <div id="stats-customer-detail-stats-div-2" data-testid="stats-customer-detail-stats-div-2" className="space-y-0.5">
        <h2 id="stats-customer-detail-stats-h2-1" data-testid="stats-customer-detail-stats-h2-1" className="text-base font-semibold">
          สถิติการซื้อของลูกค้ารายนี้
        </h2>
        <p id="stats-customer-detail-stats-p-1" data-testid="stats-customer-detail-stats-p-1" className="text-xs text-muted-foreground">
          คำนวณจากออเดอร์ที่โหลดมาอยู่แล้ว ไม่มีการเรียก API เพิ่ม · ไม่นับออเดอร์ที่ยกเลิกหรือคืนเงิน
        </p>
      </div>

      <div id="stats-customer-detail-stats-div-3" data-testid="stats-customer-detail-stats-div-3" className="grid gap-4 md:grid-cols-2">
        <StatCard
          label="ยอดซื้อสะสม"
          value={formatTHB(total)}
          hint={
            last
              ? `${formatCount(points.length)} เดือน · สะสมถึง ${last.label}`
              : "ยังไม่มีออเดอร์ที่ปิดการขาย"
          }
          sparkline={{ values: points.map((point) => point.cumulative), valueKind: "baht" }}
        />
        <BarsChart
          title="ยอดซื้อต่อเดือน"
          description="ยอดขายหลังต่อรองของแต่ละเดือน เรียงตามเวลา ไม่ใช่ตามจำนวน"
          rows={points.map((point) => ({
            label: point.label,
            values: [point.revenue],
          }))}
          series={[{ label: "ยอดซื้อ", valueKind: "baht" }]}
          sort="none"
          height="sm"
          emptyMessage="ยังไม่มีออเดอร์ให้แสดงยอดซื้อรายเดือน"
        />
        <div id="stats-customer-detail-stats-div-4" data-testid="stats-customer-detail-stats-div-4" className="md:col-span-2">
          <LineChartTrend
            title="จำนวนออเดอร์ต่อเดือน"
            description="นับออเดอร์ที่ปิดการขายได้ในแต่ละเดือน — เส้นบอกว่าลูกค้ากลับมาบ่อยแค่ไหน"
            points={points.map((point) => ({ x: point.label, y: point.orders }))}
            label="ออเดอร์"
            valueKind="count"
            height="sm"
            emptyMessage="ยังไม่มีออเดอร์ให้แสดงจำนวนต่อเดือน"
          />
        </div>
      </div>
    </div>
  );
}