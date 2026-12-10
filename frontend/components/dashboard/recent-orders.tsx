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
    <Card>
      <CardHeader>
        <CardTitle>ออเดอร์ล่าสุด</CardTitle>
        <CardDescription>
          ตามวันที่ขาย ล่าสุด 10 รายการ (รวมทุกสถานะ)
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>เลขออเดอร์</TableHead>
              <TableHead>ลูกค้า</TableHead>
              <TableHead className="hidden md:table-cell">วันที่</TableHead>
              <TableHead className="text-right">ยอดรวม</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead className="hidden sm:table-cell">การชำระ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading &&
              Array.from({ length: 4 }).map((_, index) => (
                <TableRow key={`skeleton-${index}`}>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))}

            {!loading && orders.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="h-24 text-center text-sm text-muted-foreground"
                >
                  ยังไม่มีออเดอร์ในช่วงนี้
                </TableCell>
              </TableRow>
            )}

            {!loading &&
              orders.map((order) => (
                <TableRow key={order.id}>
                  <TableCell className="whitespace-nowrap font-medium">
                    <Link
                      href={`/orders/${order.id}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {order.order_no}
                    </Link>
                  </TableCell>
                  <TableCell className="hidden max-w-[180px] truncate sm:table-cell">
                    {order.customer_name}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {formatDate(order.sale_date)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {formatTHB(order.total_satang)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <OrderStatusBadge status={order.status} />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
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