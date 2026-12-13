"use client";

import { RiReceiptLine, RiShoppingCartLine, RiTruckLine, RiWalletLine } from "@remixicon/react";

import { formatCount, formatTHB } from "@/lib/format";
import type { Overview, ReportSummary } from "@/types/api";
import { StatCard } from "@/components/dashboard/stat-card";

export function SectionCards({
  overview,
  summary,
}: {
  overview: Overview;
  // The reports pages count every closed order; this card used to count only
  // paid+shipped ones, so the same word meant two different numbers. When the
  // summary is present it wins, and the home page says which definition it uses.
  summary?: ReportSummary | null;
}) {
  const revenue = summary?.revenue_satang ?? overview.revenue_satang;
  const orders = summary?.orders_count ?? overview.orders_count;
  const average = orders > 0 ? Math.round(revenue / orders) : 0;
  return (
    <div id="dashboard-section-cards-div-1" data-testid="dashboard-section-cards-div-1" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="ยอดขายรับรู้"
        value={formatTHB(revenue)}
        hint="ไม่นับออเดอร์ที่ยกเลิกหรือคืนเงิน"
        icon={RiWalletLine}
      />
      <StatCard
        label="จำนวนออเดอร์"
        value={formatCount(orders)}
        hint="นับออเดอร์ที่ปิดการขายแล้ว"
        icon={RiShoppingCartLine}
      />
      <StatCard
        label="ยอดเฉลี่ยต่อออเดอร์"
        value={formatTHB(average)}
        hint="ยอดขายรับรู้หารจำนวนออเดอร์"
        icon={RiReceiptLine}
      />
      <StatCard
        label="ออเดอร์ค้างส่ง"
        value={formatCount(overview.pending_shipments)}
        hint="ชำระแล้วแต่ยังไม่ได้จัดส่ง"
        icon={RiTruckLine}
      />
    </div>
  );
}