"use client";

import Link from "next/link";

import { formatDate, formatTHB } from "@/lib/format";
import type { RecentOrder } from "@/types/api";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/dashboard/order-status";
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
  return (
    <Card data-testid="dashboard-recent-orders-Card-1" id="dashboard-recent-orders-Card-1" className="dashboard-recent-orders-Card-1">
      <CardHeader data-testid="dashboard-recent-orders-CardHeader-1" id="dashboard-recent-orders-CardHeader-1" className="dashboard-recent-orders-CardHeader-1">
        <CardTitle data-testid="dashboard-recent-orders-CardTitle-1" id="dashboard-recent-orders-CardTitle-1" className="dashboard-recent-orders-CardTitle-1">ออเดอร์ล่าสุด</CardTitle>
        <CardDescription data-testid="dashboard-recent-orders-CardDescription-1" id="dashboard-recent-orders-CardDescription-1" className="dashboard-recent-orders-CardDescription-1">
          ตามวันที่ขาย ล่าสุด 10 รายการ (รวมทุกสถานะ)
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="dashboard-recent-orders-CardContent-1" id="dashboard-recent-orders-CardContent-1" className="dashboard-recent-orders-CardContent-1">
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
      </CardContent>
    </Card>
  );
}