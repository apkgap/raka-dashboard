"use client";

import { useMemo } from "react";

import { formatCount, formatMargin, formatTHB } from "@/lib/format";
import type { ProductScatterPoint } from "@/types/analytics";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

// Ranking by product, not by category: the category table already answers
// "which line makes money", this one answers "which item".
export function ProductRankingTable({
  rows,
  limit = 20,
}: {
  rows: ProductScatterPoint[];
  limit?: number;
}) {
  const items = useMemo(
    () =>
      [...rows]
        .sort((left, right) => right.revenue_satang - left.revenue_satang)
        .slice(0, limit),
    [rows, limit],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>อันดับสินค้าตามรายได้</CardTitle>
        <CardDescription>
          {formatCount(items.length)} รายการแรกจากทั้งหมด {formatCount(rows.length)} ·
          ต้นทุนและกำไรมาจาก order_items ไม่ใช่ products.cost_satang
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8">#</TableHead>
              <TableHead>สินค้า</TableHead>
              <TableHead>หมวดหมู่</TableHead>
              <TableHead className="text-right">ชิ้น</TableHead>
              <TableHead className="text-right">ออเดอร์</TableHead>
              <TableHead className="text-right">รายได้</TableHead>
              <TableHead className="text-right">ต้นทุน</TableHead>
              <TableHead className="text-right">กำไร</TableHead>
              <TableHead className="text-right">Margin</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={9}
                  className="h-20 text-center text-sm text-muted-foreground"
                >
                  ยังไม่มีข้อมูลสินค้าในช่วงนี้
                </TableCell>
              </TableRow>
            )}
            {items.map((row, index) => (
              <TableRow key={`${row.product_id ?? "unknown"}-${row.name}`}>
                <TableCell className="text-muted-foreground tabular-nums">
                  {index + 1}
                </TableCell>
                <TableCell className="max-w-[220px] truncate font-medium">
                  {row.name}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {row.category || "-"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatCount(Number(row.units))}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatCount(Number(row.orders_count))}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {formatTHB(row.revenue_satang)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {formatTHB(row.cost_satang)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {formatTHB(row.profit_satang)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatMargin(row.margin_bp)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}