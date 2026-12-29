"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { apiFetch } from "@/lib/api/client";
import { getOrders } from "@/lib/api/orders";
import { toQuery } from "@/lib/api/query";
import { getProductsReport, getTopCustomersReport } from "@/lib/api/reports";
import {
  formatCount,
  formatMargin,
  formatShortDate,
  formatTHB,
} from "@/lib/format";
import type { CustomersAnalytics } from "@/types/analytics";
import type {
  OrderSummary,
  ProductReportRow,
  ReportSummary,
  TopCustomerReportRow,
} from "@/types/api";
import { LoadError } from "@/components/dashboard/load-error";
import { EntitySheet } from "@/components/ui/entity-sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type KpiPopupKind =
  | "qty"
  | "revenue"
  | "cost"
  | "profit"
  | "margin"
  | "customers";

const KPI_META: Record<KpiPopupKind, { title: string; subtitle: string }> = {
  qty: {
    title: "สินค้าที่ขายได้ในช่วงนี้",
    subtitle: "แยกตามหมวดหมู่ / แบรนด์ พร้อมจำนวนชิ้นและยอดขาย",
  },
  revenue: {
    title: "รายละเอียดรายได้สุทธิต่อออเดอร์",
    subtitle: "ยอดขายหลังต่อรอง เรียงจากสูงสุดไปต่ำสุด (กดเลขออเดอร์เพื่อเปิดดู)",
  },
  cost: {
    title: "รายละเอียดต้นทุนต่อออเดอร์",
    subtitle: "เทียบต้นทุนสินค้ากับราคาขายของแต่ละออเดอร์",
  },
  profit: {
    title: "สัดส่วนกำไร เทียบ ต้นทุน และรายได้",
    subtitle: "เปรียบเทียบส่วนต่างระหว่างรายได้กับต้นทุนจริงหลังหักค่าส่ง/ค่าธรรมเนียม",
  },
  margin: {
    title: "สัดส่วน Margin (%) ต่อออเดอร์",
    subtitle: "ขาย 100 บาท เหลือกำไรกี่บาท (หลังหักค่าส่งและค่ากลางแล้ว)",
  },
  customers: {
    title: "สรุปลูกค้าในช่วงนี้",
    subtitle: "แยกเป็นลูกค้าใหม่ ลูกค้าเก่า และลูกค้าที่มีการซื้อซ้ำ",
  },
};

export function KpiDetailSheet({
  kind,
  summary,
  range,
  onClose,
}: {
  kind: KpiPopupKind | null;
  summary: ReportSummary;
  range?: { from?: string; to?: string };
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [products, setProducts] = useState<ProductReportRow[]>([]);
  const [customersStats, setCustomersStats] =
    useState<CustomersAnalytics | null>(null);
  const [topCustomers, setTopCustomers] = useState<TopCustomerReportRow[]>([]);

  useEffect(() => {
    if (!kind) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const load = async () => {
      if (kind === "qty") {
        const res = await getProductsReport(
          { from: range?.from, to: range?.to },
          controller.signal,
        );
        setProducts(res.items);
      } else if (kind === "customers") {
        const [stats, top] = await Promise.all([
          apiFetch<CustomersAnalytics>(
            `/reports/customers?${toQuery({ from: range?.from, to: range?.to })}`,
            { signal: controller.signal },
          ),
          getTopCustomersReport(
            { from: range?.from, to: range?.to },
            controller.signal,
          ),
        ]);
        setCustomersStats(stats);
        setTopCustomers(top.items);
      } else {
        const res = await getOrders(
          { from: range?.from, to: range?.to, page: 1, limit: 100 },
          controller.signal,
        );
        setOrders(res.items);
      }
    };

    load()
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error ? err : new Error("โหลดข้อมูลไม่สำเร็จ"),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [kind, range?.from, range?.to]);

  const meta = kind ? KPI_META[kind] : null;
  const dateLabel =
    range?.from && range?.to
      ? `ช่วง ${formatShortDate(range.from)} – ${formatShortDate(range.to)}`
      : "ทั้งหมด";

  const activeOrders = orders.filter(
    (o) => o.status !== "cancelled" && o.status !== "refunded",
  );
  const revenueTotal = summary.revenue_satang;
  const costTotal = summary.cost_satang;
  const profitTotal = summary.profit_satang;
  const maxBar = Math.max(1, revenueTotal, costTotal, Math.abs(profitTotal));

  const newSum = (customersStats?.new_vs_repeat ?? []).reduce(
    (s, r) => s + r.new,
    0,
  );
  const repeatSum = (customersStats?.new_vs_repeat ?? []).reduce(
    (s, r) => s + r.repeat,
    0,
  );

  return (
    <EntitySheet
      open={kind !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={meta?.title ?? "รายละเอียด"}
      description={meta ? `${dateLabel} · ${meta.subtitle}` : undefined}
      size="lg"
      desktopCentered
      footer={{ cancelLabel: "ปิดหน้าต่าง" }}
    >
      {error && <LoadError error={error} />}
      {loading && (
        <div
          id="reports-kpi-sheet-loading"
          data-testid="reports-kpi-sheet-loading"
          className="space-y-2"
        >
          <Skeleton
            id="reports-kpi-sheet-skel-1"
            data-testid="reports-kpi-sheet-skel-1"
            className="h-16 w-full"
          />
          <Skeleton
            id="reports-kpi-sheet-skel-2"
            data-testid="reports-kpi-sheet-skel-2"
            className="h-40 w-full"
          />
        </div>
      )}

      {!loading && !error && kind === "qty" && (
        <div
          id="reports-kpi-qty-wrap"
          data-testid="reports-kpi-qty-wrap"
          className="space-y-3"
        >
          <div
            id="reports-kpi-qty-head"
            data-testid="reports-kpi-qty-head"
            className="rounded-lg border border-border bg-muted/30 p-3 text-sm"
          >
            ขายไปทั้งหมด{" "}
            <span
              id="reports-kpi-qty-total"
              data-testid="reports-kpi-qty-total"
              className="font-semibold tabular-nums"
            >
              {formatCount(summary.qty_total)} ชิ้น
            </span>{" "}
            จาก{" "}
            <span
              id="reports-kpi-qty-orders"
              data-testid="reports-kpi-qty-orders"
              className="font-semibold tabular-nums"
            >
              {formatCount(summary.orders_count)} ออเดอร์
            </span>
          </div>
          <div
            id="reports-kpi-qty-table-wrap"
            data-testid="reports-kpi-qty-table-wrap"
            className="overflow-x-auto rounded-lg border border-border"
          >
            <Table
              id="reports-kpi-qty-table"
              data-testid="reports-kpi-qty-table"
            >
              <TableHeader
                id="reports-kpi-qty-thead"
                data-testid="reports-kpi-qty-thead"
              >
                <TableRow
                  id="reports-kpi-qty-hrow"
                  data-testid="reports-kpi-qty-hrow"
                >
                  <TableHead
                    id="reports-kpi-qty-h1"
                    data-testid="reports-kpi-qty-h1"
                  >
                    หมวดหมู่ / แบรนด์
                  </TableHead>
                  <TableHead
                    id="reports-kpi-qty-h2"
                    data-testid="reports-kpi-qty-h2"
                    className="text-right"
                  >
                    จำนวน
                  </TableHead>
                  <TableHead
                    id="reports-kpi-qty-h3"
                    data-testid="reports-kpi-qty-h3"
                    className="text-right"
                  >
                    รายได้
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody
                id="reports-kpi-qty-tbody"
                data-testid="reports-kpi-qty-tbody"
              >
                {products.map((p) => {
                  const key = `${p.category}-${p.brand}`;
                  return (
                    <TableRow
                      key={key}
                      id={`reports-kpi-qty-row-${key}`}
                      data-testid="reports-kpi-qty-row"
                    >
                      <TableCell
                        id={`reports-kpi-qty-c1-${key}`}
                        data-testid="reports-kpi-qty-c1"
                        className="font-medium"
                      >
                        {p.brand || "ไม่ระบุแบรนด์"}
                        <span
                          id={`reports-kpi-qty-sub-${key}`}
                          data-testid="reports-kpi-qty-sub"
                          className="ml-1.5 text-xs text-muted-foreground"
                        >
                          ({p.category || "ไม่ระบุหมวด"})
                        </span>
                      </TableCell>
                      <TableCell
                        id={`reports-kpi-qty-c2-${key}`}
                        data-testid="reports-kpi-qty-c2"
                        className="text-right tabular-nums"
                      >
                        {formatCount(p.qty_total)} ชิ้น
                      </TableCell>
                      <TableCell
                        id={`reports-kpi-qty-c3-${key}`}
                        data-testid="reports-kpi-qty-c3"
                        className="text-right tabular-nums"
                      >
                        {formatTHB(p.revenue_satang)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {!loading && !error && kind === "revenue" && (() => {
        const sorted = [...activeOrders].sort((a, b) => b.revenue_satang - a.revenue_satang);
        const avg = summary.orders_count > 0 ? Math.round(revenueTotal / summary.orders_count) : 0;
        const maxRev = sorted[0]?.revenue_satang ?? 0;
        const minRev = sorted[sorted.length - 1]?.revenue_satang ?? 0;
        const tableSum = sorted.reduce((s, o) => s + o.revenue_satang, 0);
        return (
          <div id="reports-kpi-rev-wrap" data-testid="reports-kpi-rev-wrap" className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-border bg-muted/30 p-4">
                <p className="text-xs text-muted-foreground">รายได้รวมสุทธิ</p>
                <p className="mt-1 text-lg font-semibold leading-tight tabular-nums">{formatTHB(revenueTotal)}</p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-4">
                <p className="text-xs text-muted-foreground">เฉลี่ย / ออเดอร์</p>
                <p className="mt-1 text-lg font-semibold leading-tight tabular-nums">{formatTHB(avg)}</p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-4">
                <p className="text-xs text-muted-foreground">บิลสูงสุด</p>
                <p className="mt-1 text-lg font-semibold leading-tight tabular-nums">{formatTHB(maxRev)}</p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-4">
                <p className="text-xs text-muted-foreground">บิลต่ำสุด</p>
                <p className="mt-1 text-lg font-semibold leading-tight tabular-nums">{formatTHB(minRev)}</p>
              </div>
            </div>
            <div className="max-h-[360px] overflow-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ออเดอร์ / ลูกค้า</TableHead>
                    <TableHead className="text-right">ยอดขายสุทธิ</TableHead>
                    <TableHead className="text-right">สัดส่วน %</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sorted.map((o) => {
                    const share = revenueTotal > 0 ? (o.revenue_satang / revenueTotal) * 100 : 0;
                    return (
                      <TableRow key={o.id}>
                        <TableCell>
                          <Link href={`/orders/${o.order_no}`} className="font-medium underline-offset-4 hover:underline">
                            {o.order_no}
                          </Link>
                          <span className="block text-xs text-muted-foreground">
                            {o.customer_name} · {formatShortDate(o.sale_day)}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatTHB(o.revenue_satang)}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                          {share.toFixed(1)}%
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
                <tfoot>
                  <tr className="border-t border-border bg-muted/40 text-xs font-semibold">
                    <td className="px-4 py-2.5">รวมในตาราง ({formatCount(sorted.length)} บิล)</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatTHB(tableSum)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {revenueTotal > 0 ? `${((tableSum / revenueTotal) * 100).toFixed(1)}%` : "0%"}
                    </td>
                  </tr>
                </tfoot>
              </Table>
            </div>
          </div>
        );
      })()}

      {!loading && !error && kind === "cost" && (() => {
        const sorted = [...activeOrders].sort((a, b) => b.cost_satang - a.cost_satang);
        const costRatio = revenueTotal > 0 ? (costTotal / revenueTotal) * 100 : 0;
        const avgCost = summary.orders_count > 0 ? Math.round(costTotal / summary.orders_count) : 0;
        const tableSum = sorted.reduce((s, o) => s + o.cost_satang, 0);
        return (
          <div id="reports-kpi-cost-wrap" data-testid="reports-kpi-cost-wrap" className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-muted/30 p-4">
                <p className="text-xs text-muted-foreground">ต้นทุนรวม</p>
                <p className="mt-1 text-lg font-semibold leading-tight tabular-nums">{formatTHB(costTotal)}</p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-4">
                <p className="text-xs text-muted-foreground">สัดส่วนทุน / รายได้</p>
                <p className="mt-1 text-lg font-semibold leading-tight tabular-nums">{costRatio.toFixed(1)}%</p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-4">
                <p className="text-xs text-muted-foreground">ต้นทุนเฉลี่ย / บิล</p>
                <p className="mt-1 text-lg font-semibold leading-tight tabular-nums">{formatTHB(avgCost)}</p>
              </div>
            </div>
            <div className="max-h-[360px] overflow-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ออเดอร์ / ลูกค้า</TableHead>
                    <TableHead className="text-right">ต้นทุนสินค้า</TableHead>
                    <TableHead className="text-right">% ของทุนรวม</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sorted.map((o) => {
                    const share = costTotal > 0 ? (o.cost_satang / costTotal) * 100 : 0;
                    return (
                      <TableRow key={o.id}>
                        <TableCell>
                          <Link href={`/orders/${o.order_no}`} className="font-medium underline-offset-4 hover:underline">
                            {o.order_no}
                          </Link>
                          <span className="block text-xs text-muted-foreground">
                            {o.customer_name} · {formatShortDate(o.sale_day)}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {formatTHB(o.cost_satang)}
                        </TableCell>
                        <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                          {share.toFixed(1)}%
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
                <tfoot>
                  <tr className="border-t border-border bg-muted/40 text-xs font-semibold">
                    <td className="px-4 py-2.5">รวมในตาราง ({formatCount(sorted.length)} บิล)</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatTHB(tableSum)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {costTotal > 0 ? `${((tableSum / costTotal) * 100).toFixed(1)}%` : "0%"}
                    </td>
                  </tr>
                </tfoot>
              </Table>
            </div>
          </div>
        );
      })()}

      {!loading && !error && kind === "margin" && (() => {
        const sorted = [...activeOrders].sort((a, b) => {
          const ma = a.revenue_satang > 0 ? a.profit_satang / a.revenue_satang : -99;
          const mb = b.revenue_satang > 0 ? b.profit_satang / b.revenue_satang : -99;
          return mb - ma;
        });
        const buckets = [
          { label: "ดีมาก (≥25%)", count: 0, color: "bg-[#284231] dark:bg-[#6D8C76]" },
          { label: "ปกติ (15–25%)", count: 0, color: "bg-[#35526B] dark:bg-[#6B839B]" },
          { label: "บาง (0–15%)", count: 0, color: "bg-[#9B6E29] dark:bg-[#B38A4C]" },
          { label: "ขาดทุน (<0%)", count: 0, color: "bg-[#8B3A35] dark:bg-[#A85E58]" },
        ];
        for (const o of activeOrders) {
          const pct = o.revenue_satang > 0 ? (o.profit_satang / o.revenue_satang) * 100 : (o.profit_satang < 0 ? -1 : 0);
          if (pct >= 25) buckets[0].count += 1;
          else if (pct >= 15) buckets[1].count += 1;
          else if (pct >= 0) buckets[2].count += 1;
          else buckets[3].count += 1;
        }
        const totalCnt = Math.max(1, activeOrders.length);
        return (
          <div id="reports-kpi-margin-wrap" data-testid="reports-kpi-margin-wrap" className="space-y-4">
            <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3.5 text-xs">
              <p className="font-medium text-foreground">
                การกระจาย Margin ({formatCount(activeOrders.length)} บิล) · เฉลี่ยรวม{" "}
                <strong className="tabular-nums">{formatMargin(summary.margin_bp)}</strong>
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {buckets.map((b) => (
                  <div key={b.label} className="space-y-1">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{b.label}</span>
                      <span className="font-semibold tabular-nums">
                        {formatCount(b.count)} บิล ({((b.count / totalCnt) * 100).toFixed(0)}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full ${b.color}`}
                        style={{ width: `${Math.max(b.count > 0 ? 4 : 0, (b.count / totalCnt) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="max-h-[340px] overflow-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ออเดอร์ / ลูกค้า</TableHead>
                    <TableHead className="text-right">ยอดขาย</TableHead>
                    <TableHead className="text-right">กำไร</TableHead>
                    <TableHead className="text-right">Margin %</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sorted.map((o) => {
                    const mPct = o.revenue_satang > 0 ? (o.profit_satang / o.revenue_satang) * 100 : 0;
                    return (
                      <TableRow key={o.id}>
                        <TableCell>
                          <Link href={`/orders/${o.order_no}`} className="font-medium underline-offset-4 hover:underline">
                            {o.order_no}
                          </Link>
                          <span className="block text-xs text-muted-foreground">
                            {o.customer_name} · {formatShortDate(o.sale_day)}
                          </span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-muted-foreground">
                          {formatTHB(o.revenue_satang)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatTHB(o.profit_satang)}
                        </TableCell>
                        <TableCell
                          className={`text-right font-semibold tabular-nums ${
                            mPct >= 15
                              ? "text-[#284231] dark:text-[#8FB098]"
                              : mPct >= 0
                                ? "text-[#9B6E29] dark:text-[#D9B675]"
                                : "text-[#8B3A35] dark:text-[#D58C86]"
                          }`}
                        >
                          {mPct.toFixed(1)}%
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        );
      })()}

      {!loading &&
        !error &&
        kind === "profit" && (
          <div
            id="reports-kpi-fin-wrap"
            data-testid="reports-kpi-fin-wrap"
            className="space-y-4"
          >
            {/* Visual comparison bar */}
            <div
              id="reports-kpi-fin-bars"
              data-testid="reports-kpi-fin-bars"
              className="space-y-2.5 rounded-lg border border-border bg-muted/30 p-3.5 text-xs"
            >
              {[
                {
                  key: "rev",
                  label: "รายได้รวม",
                  val: revenueTotal,
                  color: "bg-[#35526B] dark:bg-[#6B839B]",
                },
                {
                  key: "cost",
                  label: "ต้นทุนสินค้า",
                  val: costTotal,
                  color: "bg-[#9B6E29] dark:bg-[#B38A4C]",
                },
                {
                  key: "profit",
                  label: "กำไรสุทธิ",
                  val: profitTotal,
                  color:
                    profitTotal >= 0
                      ? "bg-[#284231] dark:bg-[#6D8C76]"
                      : "bg-[#8B3A35] dark:bg-[#A85E58]",
                },
              ].map((bar) => (
                <div
                  key={bar.key}
                  id={`reports-kpi-bar-row-${bar.key}`}
                  data-testid="reports-kpi-bar-row"
                  className="space-y-1"
                >
                  <div
                    id={`reports-kpi-bar-top-${bar.key}`}
                    data-testid="reports-kpi-bar-top"
                    className="flex justify-between"
                  >
                    <span
                      id={`reports-kpi-bar-lbl-${bar.key}`}
                      data-testid="reports-kpi-bar-lbl"
                      className="text-muted-foreground"
                    >
                      {bar.label}
                    </span>
                    <span
                      id={`reports-kpi-bar-val-${bar.key}`}
                      data-testid="reports-kpi-bar-val"
                      className="font-semibold tabular-nums"
                    >
                      {formatTHB(bar.val)}
                      {revenueTotal > 0
                        ? ` (${((bar.val / revenueTotal) * 100).toFixed(1)}%)`
                        : ""}
                    </span>
                  </div>
                  <div
                    id={`reports-kpi-bar-track-${bar.key}`}
                    data-testid="reports-kpi-bar-track"
                    className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      id={`reports-kpi-bar-fill-${bar.key}`}
                      data-testid="reports-kpi-bar-fill"
                      className={`h-full rounded-full ${bar.color}`}
                      style={{
                        width: `${Math.max(2, Math.min(100, (Math.abs(bar.val) / maxBar) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
              <p
                id="reports-kpi-fin-diff"
                data-testid="reports-kpi-fin-diff"
                className="border-t border-border/60 pt-2 text-muted-foreground"
              >
                ส่วนต่างรายได้ − ต้นทุน − ค่าส่ง/ค่ากลาง = กำไร{" "}
                <span
                  id="reports-kpi-fin-diff-val"
                  data-testid="reports-kpi-fin-diff-val"
                  className="font-semibold text-foreground tabular-nums"
                >
                  {formatTHB(profitTotal)}
                </span>{" "}
                · Margin รวม{" "}
                <span
                  id="reports-kpi-fin-margin-val"
                  data-testid="reports-kpi-fin-margin-val"
                  className="font-semibold text-foreground tabular-nums"
                >
                  {formatMargin(summary.margin_bp)}
                </span>
              </p>
            </div>

            <div
              id="reports-kpi-fin-table-wrap"
              data-testid="reports-kpi-fin-table-wrap"
              className="max-h-[340px] overflow-auto rounded-lg border border-border"
            >
              <Table
                id="reports-kpi-fin-table"
                data-testid="reports-kpi-fin-table"
              >
                <TableHeader
                  id="reports-kpi-fin-thead"
                  data-testid="reports-kpi-fin-thead"
                >
                  <TableRow
                    id="reports-kpi-fin-hrow"
                    data-testid="reports-kpi-fin-hrow"
                  >
                    <TableHead
                      id="reports-kpi-fin-h1"
                      data-testid="reports-kpi-fin-h1"
                    >
                      ออเดอร์ / ลูกค้า
                    </TableHead>
                    <TableHead
                      id="reports-kpi-fin-h2"
                      data-testid="reports-kpi-fin-h2"
                      className="text-right"
                    >
                      รายได้
                    </TableHead>
                    <TableHead
                      id="reports-kpi-fin-h3"
                      data-testid="reports-kpi-fin-h3"
                      className="text-right"
                    >
                      ต้นทุน
                    </TableHead>
                    <TableHead
                      id="reports-kpi-fin-h4"
                      data-testid="reports-kpi-fin-h4"
                      className="text-right"
                    >
                      กำไรสุทธิ
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody
                  id="reports-kpi-fin-tbody"
                  data-testid="reports-kpi-fin-tbody"
                >
                  {[...activeOrders]
                    .sort((a, b) => b.profit_satang - a.profit_satang)
                    .map((o) => (
                      <TableRow
                        key={o.id}
                        id={`reports-kpi-fin-row-${o.id}`}
                        data-testid="reports-kpi-fin-row"
                      >
                        <TableCell
                          id={`reports-kpi-fin-c1-${o.id}`}
                          data-testid="reports-kpi-fin-c1"
                        >
                          <Link
                            id={`reports-kpi-fin-link-${o.id}`}
                            data-testid="reports-kpi-fin-link"
                            href={`/orders/${o.order_no}`}
                            className="font-medium underline-offset-4 hover:underline"
                          >
                            {o.order_no}
                          </Link>
                          <span
                            id={`reports-kpi-fin-cust-${o.id}`}
                            data-testid="reports-kpi-fin-cust"
                            className="block text-xs text-muted-foreground"
                          >
                            {o.customer_name} · {formatShortDate(o.sale_day)}
                          </span>
                        </TableCell>
                        <TableCell
                          id={`reports-kpi-fin-c2-${o.id}`}
                          data-testid="reports-kpi-fin-c2"
                          className="text-right tabular-nums"
                        >
                          {formatTHB(o.revenue_satang)}
                        </TableCell>
                        <TableCell
                          id={`reports-kpi-fin-c3-${o.id}`}
                          data-testid="reports-kpi-fin-c3"
                          className="text-right tabular-nums text-muted-foreground"
                        >
                          {formatTHB(o.cost_satang)}
                        </TableCell>
                        <TableCell
                          id={`reports-kpi-fin-c4-${o.id}`}
                          data-testid="reports-kpi-fin-c4"
                          className={`text-right font-medium tabular-nums ${
                            o.profit_satang >= 0
                              ? "text-[#284231] dark:text-[#8FB098]"
                              : "text-[#8B3A35] dark:text-[#D58C86]"
                          }`}
                        >
                          {formatTHB(o.profit_satang)}
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
                <tfoot>
                  <tr className="border-t border-border bg-muted/40 text-xs font-semibold">
                    <td className="px-4 py-2.5">รวมในตาราง ({formatCount(activeOrders.length)} บิล)</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatTHB(activeOrders.reduce((s, o) => s + o.revenue_satang, 0))}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatTHB(activeOrders.reduce((s, o) => s + o.cost_satang, 0))}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatTHB(activeOrders.reduce((s, o) => s + o.profit_satang, 0))}
                    </td>
                  </tr>
                </tfoot>
              </Table>
            </div>
          </div>
        )}

      {!loading && !error && kind === "customers" && (
        <div
          id="reports-kpi-cust-wrap"
          data-testid="reports-kpi-cust-wrap"
          className="space-y-4"
        >
          <div
            id="reports-kpi-cust-stats"
            data-testid="reports-kpi-cust-stats"
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            <div
              id="reports-kpi-cust-s1"
              data-testid="reports-kpi-cust-s1"
              className="rounded-lg border border-border bg-muted/30 p-3"
            >
              <p
                id="reports-kpi-cust-s1-lbl"
                data-testid="reports-kpi-cust-s1-lbl"
                className="text-xs text-muted-foreground"
              >
                ลูกค้าทั้งหมด
              </p>
              <p
                id="reports-kpi-cust-s1-val"
                data-testid="reports-kpi-cust-s1-val"
                className="text-lg font-semibold tabular-nums"
              >
                {formatCount(summary.customers_count)} คน
              </p>
            </div>
            <div
              id="reports-kpi-cust-s2"
              data-testid="reports-kpi-cust-s2"
              className="rounded-lg border border-border bg-muted/30 p-3"
            >
              <p
                id="reports-kpi-cust-s2-lbl"
                data-testid="reports-kpi-cust-s2-lbl"
                className="text-xs text-muted-foreground"
              >
                ลูกค้าใหม่
              </p>
              <p
                id="reports-kpi-cust-s2-val"
                data-testid="reports-kpi-cust-s2-val"
                className="text-lg font-semibold tabular-nums"
              >
                {formatCount(newSum)} คน
              </p>
            </div>
            <div
              id="reports-kpi-cust-s3"
              data-testid="reports-kpi-cust-s3"
              className="rounded-lg border border-border bg-muted/30 p-3"
            >
              <p
                id="reports-kpi-cust-s3-lbl"
                data-testid="reports-kpi-cust-s3-lbl"
                className="text-xs text-muted-foreground"
              >
                ลูกค้าเก่า (ซื้อซ้ำ)
              </p>
              <p
                id="reports-kpi-cust-s3-val"
                data-testid="reports-kpi-cust-s3-val"
                className="text-lg font-semibold tabular-nums"
              >
                {formatCount(repeatSum)} คน
              </p>
            </div>
            <div
              id="reports-kpi-cust-s4"
              data-testid="reports-kpi-cust-s4"
              className="rounded-lg border border-border bg-muted/30 p-3"
            >
              <p
                id="reports-kpi-cust-s4-lbl"
                data-testid="reports-kpi-cust-s4-lbl"
                className="text-xs text-muted-foreground"
              >
                ซื้อซ้ำสะสม
              </p>
              <p
                id="reports-kpi-cust-s4-val"
                data-testid="reports-kpi-cust-s4-val"
                className="text-lg font-semibold tabular-nums"
              >
                {formatCount(customersStats?.repeat_customers ?? 0)} คน
              </p>
            </div>
          </div>

          <div
            id="reports-kpi-cust-table-wrap"
            data-testid="reports-kpi-cust-table-wrap"
            className="max-h-[320px] overflow-auto rounded-lg border border-border"
          >
            <Table
              id="reports-kpi-cust-table"
              data-testid="reports-kpi-cust-table"
            >
              <TableHeader
                id="reports-kpi-cust-thead"
                data-testid="reports-kpi-cust-thead"
              >
                <TableRow
                  id="reports-kpi-cust-hrow"
                  data-testid="reports-kpi-cust-hrow"
                >
                  <TableHead
                    id="reports-kpi-cust-h1"
                    data-testid="reports-kpi-cust-h1"
                  >
                    ลูกค้า
                  </TableHead>
                  <TableHead
                    id="reports-kpi-cust-h2"
                    data-testid="reports-kpi-cust-h2"
                    className="text-right"
                  >
                    ออเดอร์
                  </TableHead>
                  <TableHead
                    id="reports-kpi-cust-h3"
                    data-testid="reports-kpi-cust-h3"
                    className="text-right"
                  >
                    ยอดซื้อรวม
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody
                id="reports-kpi-cust-tbody"
                data-testid="reports-kpi-cust-tbody"
              >
                {topCustomers.map((c) => (
                  <TableRow
                    key={c.id}
                    id={`reports-kpi-cust-row-${c.id}`}
                    data-testid="reports-kpi-cust-row"
                  >
                    <TableCell
                      id={`reports-kpi-cust-c1-${c.id}`}
                      data-testid="reports-kpi-cust-c1"
                      className="font-medium"
                    >
                      <Link
                        id={`reports-kpi-cust-link-${c.id}`}
                        data-testid="reports-kpi-cust-link"
                        href={`/customers/${c.slug}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {c.name}
                      </Link>
                    </TableCell>
                    <TableCell
                      id={`reports-kpi-cust-c2-${c.id}`}
                      data-testid="reports-kpi-cust-c2"
                      className="text-right tabular-nums"
                    >
                      {formatCount(c.orders_count)} ออเดอร์
                    </TableCell>
                    <TableCell
                      id={`reports-kpi-cust-c3-${c.id}`}
                      data-testid="reports-kpi-cust-c3"
                      className="text-right tabular-nums"
                    >
                      {formatTHB(c.revenue_satang)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </EntitySheet>
  );
}
