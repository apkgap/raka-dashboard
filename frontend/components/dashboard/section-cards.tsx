"use client";

import { ReceiptText, ShoppingCart, Truck, Wallet } from "lucide-react";

import { formatCount, formatTHB } from "@/lib/format";
import type { Overview } from "@/types/api";
import { StatCard } from "@/components/dashboard/stat-card";

export function SectionCards({ overview }: { overview: Overview }) {
  return (
    <div data-testid="dashboard-section-cards-div-1" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="ยอดขายรับรู้"
        value={formatTHB(overview.revenue_satang)}
        hint="นับเฉพาะ paid/shipped ที่ชำระครบ"
        icon={Wallet}
      />
      <StatCard
        label="จำนวนออเดอร์"
        value={formatCount(overview.orders_count)}
        hint="ไม่นับออเดอร์ pending"
        icon={ShoppingCart}
      />
      <StatCard
        label="ยอดเฉลี่ยต่อออเดอร์"
        value={formatTHB(overview.average_order_satang)}
        hint="ยอดขายรับรู้หารจำนวนออเดอร์"
        icon={ReceiptText}
      />
      <StatCard
        label="ออเดอร์ค้างส่ง"
        value={formatCount(overview.pending_shipments)}
        hint="ชำระแล้วแต่ยังไม่ได้จัดส่ง"
        icon={Truck}
      />
    </div>
  );
}