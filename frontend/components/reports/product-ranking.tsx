"use client";

import { useMemo } from "react";

import { formatCount, formatMargin, formatTHB } from "@/lib/format";
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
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
  const canSeeMargin = useCanSeeMargin();
  const items = useMemo(
    () =>
      [...rows]
        .sort((left, right) => right.revenue_satang - left.revenue_satang)
        .slice(0, limit),
    [rows, limit],
  );

  return (
    <Card data-testid="reports-product-ranking-Card-1" id="reports-product-ranking-Card-1" className="reports-product-ranking-Card-1">
      <CardHeader data-testid="reports-product-ranking-CardHeader-1" id="reports-product-ranking-CardHeader-1" className="reports-product-ranking-CardHeader-1">
        <CardTitle data-testid="reports-product-ranking-CardTitle-1" id="reports-product-ranking-CardTitle-1" className="reports-product-ranking-CardTitle-1">อันดับสินค้าตามรายได้</CardTitle>
        <CardDescription data-testid="reports-product-ranking-CardDescription-1" id="reports-product-ranking-CardDescription-1" className="reports-product-ranking-CardDescription-1">
          {formatCount(items.length)} รายการแรกจากทั้งหมด {formatCount(rows.length)} ·
          ต้นทุนและกำไรมาจาก order_items ไม่ใช่ products.cost_satang
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="reports-product-ranking-CardContent-1" id="reports-product-ranking-CardContent-1" className="reports-product-ranking-CardContent-1">
        <Table data-testid="reports-product-ranking-Table-1" id="reports-product-ranking-Table-1" className="reports-product-ranking-Table-1">
          <TableHeader data-testid="reports-product-ranking-TableHeader-1" id="reports-product-ranking-TableHeader-1" className="reports-product-ranking-TableHeader-1">
            <TableRow data-testid="reports-product-ranking-TableRow-1" id="reports-product-ranking-TableRow-1" className="reports-product-ranking-TableRow-1">
              <TableHead data-testid="reports-product-ranking-TableHead-1" id="reports-product-ranking-TableHead-1" className="w-8">#</TableHead>
              <TableHead data-testid="reports-product-ranking-TableHead-2" id="reports-product-ranking-TableHead-2" className="reports-product-ranking-TableHead-2">สินค้า</TableHead>
              <TableHead data-testid="reports-product-ranking-TableHead-3" id="reports-product-ranking-TableHead-3" className="reports-product-ranking-TableHead-3">หมวดหมู่</TableHead>
              <TableHead data-testid="reports-product-ranking-TableHead-4" id="reports-product-ranking-TableHead-4" className="text-right">ชิ้น</TableHead>
              <TableHead data-testid="reports-product-ranking-TableHead-5" id="reports-product-ranking-TableHead-5" className="text-right">ออเดอร์</TableHead>
              <TableHead data-testid="reports-product-ranking-TableHead-6" id="reports-product-ranking-TableHead-6" className="text-right">รายได้</TableHead>
              {canSeeMargin ? (
                <>
                  <TableHead data-testid="reports-product-ranking-TableHead-7" id="reports-product-ranking-TableHead-7" className="text-right">ต้นทุน</TableHead>
                  <TableHead data-testid="reports-product-ranking-TableHead-8" id="reports-product-ranking-TableHead-8" className="text-right">กำไร</TableHead>
                  <TableHead data-testid="reports-product-ranking-TableHead-9" id="reports-product-ranking-TableHead-9" className="text-right">Margin</TableHead>
                </>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody data-testid="reports-product-ranking-TableBody-1" id="reports-product-ranking-TableBody-1" className="reports-product-ranking-TableBody-1">
            {items.length === 0 && (
              <TableRow data-testid="reports-product-ranking-TableRow-2" id="reports-product-ranking-TableRow-2" className="reports-product-ranking-TableRow-2">
                <TableCell data-testid="reports-product-ranking-TableCell-1" id="reports-product-ranking-TableCell-1"
                  colSpan={canSeeMargin ? 9 : 6}
                  className="h-20 text-center text-sm text-muted-foreground"
                >
                  ยังไม่มีข้อมูลสินค้าในช่วงนี้
                </TableCell>
              </TableRow>
            )}
            {items.map((row, index) => (
              <TableRow data-testid="reports-product-ranking-TableRow-3" id={`reports-product-ranking-TableRow-3-${`${row.product_id ?? "unknown"}-${row.name}`}`} className="reports-product-ranking-TableRow-3" key={`${row.product_id ?? "unknown"}-${row.name}`}>
                <TableCell data-testid="reports-product-ranking-TableCell-2" id={`reports-product-ranking-TableCell-2-${`${row.product_id ?? "unknown"}-${row.name}`}`} className="text-muted-foreground tabular-nums">
                  {index + 1}
                </TableCell>
                <TableCell data-testid="reports-product-ranking-TableCell-3" id={`reports-product-ranking-TableCell-3-${`${row.product_id ?? "unknown"}-${row.name}`}`} className="max-w-[220px] truncate font-medium">
                  {row.name}
                </TableCell>
                <TableCell data-testid="reports-product-ranking-TableCell-4" id={`reports-product-ranking-TableCell-4-${`${row.product_id ?? "unknown"}-${row.name}`}`} className="text-muted-foreground">
                  {row.category || "-"}
                </TableCell>
                <TableCell data-testid="reports-product-ranking-TableCell-5" id={`reports-product-ranking-TableCell-5-${`${row.product_id ?? "unknown"}-${row.name}`}`} className="text-right tabular-nums">
                  {formatCount(Number(row.units))}
                </TableCell>
                <TableCell data-testid="reports-product-ranking-TableCell-6" id={`reports-product-ranking-TableCell-6-${`${row.product_id ?? "unknown"}-${row.name}`}`} className="text-right tabular-nums">
                  {formatCount(Number(row.orders_count))}
                </TableCell>
                <TableCell data-testid="reports-product-ranking-TableCell-7" id={`reports-product-ranking-TableCell-7-${`${row.product_id ?? "unknown"}-${row.name}`}`} className="whitespace-nowrap text-right tabular-nums">
                  {formatTHB(row.revenue_satang)}
                </TableCell>
                {canSeeMargin ? (
                  <>
                    <TableCell data-testid="reports-product-ranking-TableCell-8" id={`reports-product-ranking-TableCell-8-${`${row.product_id ?? "unknown"}-${row.name}`}`} className="whitespace-nowrap text-right tabular-nums">
                      {formatTHB(row.cost_satang)}
                    </TableCell>
                    <TableCell data-testid="reports-product-ranking-TableCell-9" id={`reports-product-ranking-TableCell-9-${`${row.product_id ?? "unknown"}-${row.name}`}`} className="whitespace-nowrap text-right tabular-nums">
                      {formatTHB(row.profit_satang)}
                    </TableCell>
                    <TableCell data-testid="reports-product-ranking-TableCell-10" id={`reports-product-ranking-TableCell-10-${`${row.product_id ?? "unknown"}-${row.name}`}`} className="text-right tabular-nums">
                      {formatMargin(row.margin_bp)}
                    </TableCell>
                  </>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}