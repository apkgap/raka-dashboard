"use client";

import { useState } from "react";
import Link from "next/link";
import { RiArrowDownSLine } from "@remixicon/react";

import { formatDate, formatTHB } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RecentOrder } from "@/types/api";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/dashboard/order-status";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function RecentOrdersTable({
  orders,
  loading,
}: {
  orders: RecentOrder[];
  loading: boolean;
}) {
  const [openOrderId, setOpenOrderId] = useState<number | null>(null);

  return (
    <Card data-testid="dashboard-recent-orders-Card-1" id="dashboard-recent-orders-Card-1" className="dashboard-recent-orders-Card-1">
      <CardHeader data-testid="dashboard-recent-orders-CardHeader-1" id="dashboard-recent-orders-CardHeader-1" className="dashboard-recent-orders-CardHeader-1">
        <CardTitle data-testid="dashboard-recent-orders-CardTitle-1" id="dashboard-recent-orders-CardTitle-1" className="dashboard-recent-orders-CardTitle-1">ออเดอร์ล่าสุด</CardTitle>
        <CardDescription data-testid="dashboard-recent-orders-CardDescription-1" id="dashboard-recent-orders-CardDescription-1" className="dashboard-recent-orders-CardDescription-1">
          ตามวันที่ขาย ล่าสุด 10 รายการ (รวมทุกสถานะ)
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="dashboard-recent-orders-CardContent-1" id="dashboard-recent-orders-CardContent-1" className="dashboard-recent-orders-CardContent-1">
        {/* Mobile accordion list */}
        <div id="dashboard-recent-orders-mobile" data-testid="dashboard-recent-orders-mobile" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:hidden">
          {loading &&
            Array.from({ length: 4 }).map((_, index) => (
              <Skeleton
                id={`dashboard-recent-orders-mobile-skel-${index}`}
                data-testid="dashboard-recent-orders-mobile-skel"
                key={`m-skel-${index}`}
                className="h-14 w-full rounded-xl"
              />
            ))}

          {!loading && orders.length === 0 && (
            <p id="dashboard-recent-orders-mobile-empty" data-testid="dashboard-recent-orders-mobile-empty" className="py-10 text-center text-sm text-muted-foreground">
              ยังไม่มีออเดอร์ในช่วงนี้
            </p>
          )}

          {!loading &&
            orders.map((order) => {
              const isOpen = openOrderId === order.id;
              return (
                <div
                  id={`dashboard-recent-orders-card-${order.id}`}
                  data-testid="dashboard-recent-orders-card"
                  key={order.id}
                  className={cn(
                    "overflow-hidden rounded-xl border transition-colors",
                    isOpen
                      ? "border-primary/50 bg-card shadow-md dark:border-zinc-500 dark:bg-zinc-800/90"
                      : "border-border bg-muted/40 shadow-sm dark:border-zinc-700 dark:bg-zinc-900",
                  )}
                >
                  <button
                    id={`dashboard-recent-orders-toggle-${order.id}`}
                    data-testid="dashboard-recent-orders-toggle"
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenOrderId(isOpen ? null : order.id)}
                    className="flex w-full min-w-0 items-center justify-between gap-2 p-3 text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div id={`dashboard-recent-orders-main-${order.id}`} data-testid="dashboard-recent-orders-main" className="min-w-0 flex-1 space-y-0.5">
                      <div id={`dashboard-recent-orders-top-${order.id}`} data-testid="dashboard-recent-orders-top" className="flex items-center gap-2">
                        <span id={`dashboard-recent-orders-no-${order.id}`} data-testid="dashboard-recent-orders-no" className="truncate text-sm font-medium text-foreground">
                          {order.order_no}
                        </span>
                        <span id={`dashboard-recent-orders-status-${order.id}`} data-testid="dashboard-recent-orders-status" className="shrink-0 whitespace-nowrap">
                          <OrderStatusBadge status={order.status} />
                        </span>
                      </div>
                      <p id={`dashboard-recent-orders-cust-${order.id}`} data-testid="dashboard-recent-orders-cust" className="truncate text-xs text-muted-foreground">
                        {order.customer_name}
                      </p>
                    </div>
                    <RiArrowDownSLine
                      id={`dashboard-recent-orders-chevron-${order.id}`}
                      data-testid="dashboard-recent-orders-chevron"
                      className={cn(
                        "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200",
                        isOpen && "rotate-180",
                      )}
                      aria-hidden="true"
                    />
                  </button>

                  {isOpen && (
                    <div id={`dashboard-recent-orders-body-${order.id}`} data-testid="dashboard-recent-orders-body" className="space-y-2.5 border-t border-border/80 bg-muted/30 px-3 pb-3 pt-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-950/50">
                      <div id={`dashboard-recent-orders-grid-${order.id}`} data-testid="dashboard-recent-orders-grid" className="grid grid-cols-2 gap-2">
                        <div className="dashboard-recent-orders-date-wrap" id={`dashboard-recent-orders-date-wrap-${order.id}`} data-testid="dashboard-recent-orders-date-wrap">
                          <span id={`dashboard-recent-orders-date-lbl-${order.id}`} data-testid="dashboard-recent-orders-date-lbl" className="block text-muted-foreground">วันที่ขาย</span>
                          <span id={`dashboard-recent-orders-date-val-${order.id}`} data-testid="dashboard-recent-orders-date-val" className="font-medium text-foreground">{formatDate(order.sale_date)}</span>
                        </div>
                        <div className="dashboard-recent-orders-total-wrap" id={`dashboard-recent-orders-total-wrap-${order.id}`} data-testid="dashboard-recent-orders-total-wrap">
                          <span id={`dashboard-recent-orders-total-lbl-${order.id}`} data-testid="dashboard-recent-orders-total-lbl" className="block text-muted-foreground">ยอดรวม</span>
                          <span id={`dashboard-recent-orders-total-val-${order.id}`} data-testid="dashboard-recent-orders-total-val" className="font-medium tabular-nums text-foreground">{formatTHB(order.total_satang)}</span>
                        </div>
                        <div id={`dashboard-recent-orders-pay-wrap-${order.id}`} data-testid="dashboard-recent-orders-pay-wrap" className="col-span-2">
                          <span id={`dashboard-recent-orders-pay-lbl-${order.id}`} data-testid="dashboard-recent-orders-pay-lbl" className="mb-1 block text-muted-foreground">การชำระ</span>
                          <PaymentStatusBadge status={order.payment_status} />
                        </div>
                      </div>
                      <Button id={`dashboard-recent-orders-open-${order.id}`} data-testid="dashboard-recent-orders-open" asChild variant="secondary" size="sm" className="w-full font-medium">
                        <Link className="dashboard-recent-orders-open-link" id={`dashboard-recent-orders-open-link-${order.id}`} data-testid="dashboard-recent-orders-open-link" href={`/orders/${order.order_no}`}>
                          เปิดดูออเดอร์
                        </Link>
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
        </div>

        {/* Desktop table */}
        <div id="dashboard-recent-orders-desktop" data-testid="dashboard-recent-orders-desktop" className="hidden lg:block">
        <Table data-testid="dashboard-recent-orders-Table-1" id="dashboard-recent-orders-Table-1" className="dashboard-recent-orders-Table-1">
          <TableHeader data-testid="dashboard-recent-orders-TableHeader-1" id="dashboard-recent-orders-TableHeader-1" className="dashboard-recent-orders-TableHeader-1">
            <TableRow data-testid="dashboard-recent-orders-TableRow-1" id="dashboard-recent-orders-TableRow-1" className="dashboard-recent-orders-TableRow-1">
              <TableHead data-testid="dashboard-recent-orders-TableHead-1" id="dashboard-recent-orders-TableHead-1" className="dashboard-recent-orders-TableHead-1">เลขออเดอร์</TableHead>
              <TableHead data-testid="dashboard-recent-orders-TableHead-2" id="dashboard-recent-orders-TableHead-2" className="dashboard-recent-orders-TableHead-2">ลูกค้า</TableHead>
              <TableHead data-testid="dashboard-recent-orders-TableHead-3" id="dashboard-recent-orders-TableHead-3" className="hidden md:table-cell">วันที่</TableHead>
              <TableHead data-testid="dashboard-recent-orders-TableHead-4" id="dashboard-recent-orders-TableHead-4" className="text-right">ยอดรวม</TableHead>
              <TableHead data-testid="dashboard-recent-orders-TableHead-5" id="dashboard-recent-orders-TableHead-5" className="dashboard-recent-orders-TableHead-5">สถานะ</TableHead>
              <TableHead data-testid="dashboard-recent-orders-TableHead-6" id="dashboard-recent-orders-TableHead-6" className="hidden sm:table-cell">การชำระ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody data-testid="dashboard-recent-orders-TableBody-1" id="dashboard-recent-orders-TableBody-1" className="dashboard-recent-orders-TableBody-1">
            {loading &&
              Array.from({ length: 4 }).map((_, index) => (
                <TableRow data-testid="dashboard-recent-orders-TableRow-2" id={`dashboard-recent-orders-TableRow-2-${`skeleton-${index}`}`} className="dashboard-recent-orders-TableRow-2" key={`skeleton-${index}`}>
                  <TableCell data-testid="dashboard-recent-orders-TableCell-1" id={`dashboard-recent-orders-TableCell-1-${`skeleton-${index}`}`} className="dashboard-recent-orders-TableCell-1" colSpan={6}>
                    <Skeleton data-testid="dashboard-recent-orders-Skeleton-1" id={`dashboard-recent-orders-Skeleton-1-${`skeleton-${index}`}`} className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))}

            {!loading && orders.length === 0 && (
              <TableRow data-testid="dashboard-recent-orders-TableRow-3" id="dashboard-recent-orders-TableRow-3" className="dashboard-recent-orders-TableRow-3">
                <TableCell data-testid="dashboard-recent-orders-TableCell-2" id="dashboard-recent-orders-TableCell-2"
                  colSpan={6}
                  className="h-24 text-center text-sm text-muted-foreground"
                >
                  ยังไม่มีออเดอร์ในช่วงนี้
                </TableCell>
              </TableRow>
            )}

            {!loading &&
              orders.map((order) => (
                <TableRow data-testid="dashboard-recent-orders-TableRow-4" id={`dashboard-recent-orders-TableRow-4-${order.id}`} className="dashboard-recent-orders-TableRow-4" key={order.id}>
                  <TableCell data-testid="dashboard-recent-orders-TableCell-3" id={`dashboard-recent-orders-TableCell-3-${order.id}`} className="whitespace-nowrap font-medium">
                    <Link data-testid="dashboard-recent-orders-Link-1" id={`dashboard-recent-orders-Link-1-${order.id}`}
                      href={`/orders/${order.order_no}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {order.order_no}
                    </Link>
                  </TableCell>
                  <TableCell data-testid="dashboard-recent-orders-TableCell-4" id={`dashboard-recent-orders-TableCell-4-${order.id}`} className="hidden max-w-[180px] truncate sm:table-cell">
                    {order.customer_name}
                  </TableCell>
                  <TableCell data-testid="dashboard-recent-orders-TableCell-5" id={`dashboard-recent-orders-TableCell-5-${order.id}`} className="hidden text-muted-foreground md:table-cell">
                    {formatDate(order.sale_date)}
                  </TableCell>
                  <TableCell data-testid="dashboard-recent-orders-TableCell-6" id={`dashboard-recent-orders-TableCell-6-${order.id}`} className="whitespace-nowrap text-right tabular-nums">
                    {formatTHB(order.total_satang)}
                  </TableCell>
                  <TableCell data-testid="dashboard-recent-orders-TableCell-7" id={`dashboard-recent-orders-TableCell-7-${order.id}`} className="whitespace-nowrap">
                    <OrderStatusBadge status={order.status} />
                  </TableCell>
                  <TableCell data-testid="dashboard-recent-orders-TableCell-8" id={`dashboard-recent-orders-TableCell-8-${order.id}`} className="hidden sm:table-cell">
                    <PaymentStatusBadge status={order.payment_status} />
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
        </div>
      </CardContent>
    </Card>
  );
}