"use client";

import { useMemo } from "react";
import { RiCalendarLine } from "@remixicon/react";

import { HeatmapCard } from "@/components/charts/heatmap-card";
import type { HeatmapPeriod } from "@/components/charts/heatmap-card";
import type { OrderSummary } from "@/types/api";

// One customer's purchase days. A grain switch would be noise here: a single
// person has no second axis, so the card fixes รายวัน and shows which days were
// bought, which is the question this block exists to answer.
export function CustomerPurchaseHeatmap({ orders }: { orders: OrderSummary[] }) {
  const periods = useMemo<HeatmapPeriod[]>(() => {
    const byDay = new Map<string, { orders_count: number; revenue_satang: number }>();
    for (const order of orders) {
      if (!order.sale_day || order.status === "cancelled" || order.status === "refunded") {
        continue;
      }
      const current = byDay.get(order.sale_day) ?? { orders_count: 0, revenue_satang: 0 };
      current.orders_count += 1;
      current.revenue_satang += order.revenue_satang ?? 0;
      byDay.set(order.sale_day, current);
    }
    return [...byDay.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, value]) => ({ key, ...value }));
  }, [orders]);

  const range =
    periods.length > 0
      ? { from: periods[0].key, to: periods[periods.length - 1].key }
      : undefined;

  return (
    <HeatmapCard
      title="วันที่ลูกค้ารายนี้ซื้อ"
      description="หนึ่งช่องต่อหนึ่งวัน สีเข้มคือวันที่ซื้อหลายครั้งหรือซื้อเยอะ"
      icon={<RiCalendarLine className="h-4 w-4" />}
      periods={periods}
      range={range}
      grainOptions={[]}
      periodNoun="วัน"
      emptyMessage="ลูกค้ารายนี้ยังไม่มีออเดอร์ที่นับเป็นยอดขาย"
      caveat="แสดงเฉพาะวันที่มีการซื้อ ไม่ได้หมายถึงวันอื่นไม่มีการติดต่อ"
    />
  );
}
