"use client";

import Link from "next/link";

import {
  formatCount,
  formatMargin,
  formatMonth,
  formatShortDate,
  formatTHB,
} from "@/lib/format";
import { productCategoryLabel } from "@/lib/product-categories";
import type {
  ChannelReportRow,
  GradeDimension,
  GradeReportRow,
  MonthlyReportRow,
  ProductReportRow,
  TopCustomerReportRow,
} from "@/types/api";
import { Badge } from "@/components/ui/badge";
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

function EmptyRow({ colSpan, message }: { colSpan: number; message: string }) {
  return (
    <TableRow>
      <TableCell
        colSpan={colSpan}
        className="h-20 text-center text-sm text-muted-foreground"
      >
        {message}
      </TableCell>
    </TableRow>
  );
}

export function MonthlyReportTable({ rows }: { rows: MonthlyReportRow[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>รายงานรายเดือน</CardTitle>
        <CardDescription>
          ยอดขาย ต้นทุน กำไร และ margin ของแต่ละเดือน
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>เดือน</TableHead>
              <TableHead className="text-right">ออเดอร์</TableHead>
              <TableHead className="text-right">ชิ้น</TableHead>
              <TableHead className="text-right">รายได้</TableHead>
              <TableHead className="text-right">ชำระแล้ว</TableHead>
              <TableHead className="text-right">ต้นทุน</TableHead>
              <TableHead className="text-right">กำไร</TableHead>
              <TableHead className="text-right">Margin</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <EmptyRow colSpan={8} message="ยังไม่มีข้อมูลในช่วงนี้" />
            )}
            {rows.map((row) => (
              <TableRow key={row.month}>
                <TableCell className="whitespace-nowrap font-medium">
                  {formatMonth(row.month)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatCount(row.orders_count)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatCount(row.qty_total)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {formatTHB(row.revenue_satang)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {formatTHB(row.paid_satang)}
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

export function ProductsReportTable({ rows }: { rows: ProductReportRow[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>สินค้าตามหมวดหมู่</CardTitle>
        <CardDescription>
          ยอดขายและกำไรแยกตามหมวดหมู่และแบรนด์
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>หมวดหมู่</TableHead>
              <TableHead>แบรนด์</TableHead>
              <TableHead className="text-right">ออเดอร์</TableHead>
              <TableHead className="text-right">ชิ้น</TableHead>
              <TableHead className="text-right">รายได้</TableHead>
              <TableHead className="text-right">ต้นทุน</TableHead>
              <TableHead className="text-right">กำไร</TableHead>
              <TableHead className="text-right">กำไรตามไฟล์</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <EmptyRow colSpan={8} message="ยังไม่มีข้อมูลสินค้าในช่วงนี้" />
            )}
            {rows.map((row) => (
              <TableRow key={`${row.category}-${row.brand}`}>
                <TableCell className="font-medium">{productCategoryLabel(row.category)}</TableCell>
                <TableCell className="text-muted-foreground">
                  {row.brand || "-"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatCount(row.orders_count)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatCount(row.qty_total)}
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
                <TableCell className="whitespace-nowrap text-right tabular-nums text-muted-foreground">
                  {formatTHB(row.legacy_profit_satang)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

export function ChannelsReportTable({ rows }: { rows: ChannelReportRow[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>ช่องทางจัดส่ง</CardTitle>
        <CardDescription>จำนวนออเดอร์และรายได้แยกตามช่องทางที่ลูกค้าเลือก</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ช่องทาง</TableHead>
              <TableHead className="text-right">ออเดอร์</TableHead>
              <TableHead className="text-right">รายได้</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <EmptyRow colSpan={3} message="ยังไม่มีข้อมูลช่องทางในช่วงนี้" />
            )}
            {rows.map((row) => (
              <TableRow key={row.channel_code}>
                <TableCell className="font-medium">
                  {row.channel_label}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatCount(row.orders_count)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {formatTHB(row.revenue_satang)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

const gradeDimensionLabels: Record<GradeDimension, string> = {
  price: "เกรดราคา",
  urgency: "เกรดความเร่งด่วน",
  talk: "เกรดการคุย",
};

const gradeDimensionOrder: GradeDimension[] = ["price", "urgency", "talk"];

export function GradesReportTables({ rows }: { rows: GradeReportRow[] }) {
  return (
    <div data-testid="reports-report-tables-div-1" className="grid gap-4 lg:grid-cols-3">
      {gradeDimensionOrder.map((dimension) => {
        const dimensionRows = rows.filter(
          (row) => row.dimension === dimension,
        );

        return (
          <Card key={dimension}>
            <CardHeader>
              <CardTitle>{gradeDimensionLabels[dimension]}</CardTitle>
              <CardDescription>
                จำนวนลูกค้าและรายได้ตลอดชีพต่อเกรด
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>เกรด</TableHead>
                    <TableHead className="text-right">ลูกค้า</TableHead>
                    <TableHead className="text-right">รายได้</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dimensionRows.length === 0 && (
                    <EmptyRow colSpan={3} message="ยังไม่มีข้อมูล" />
                  )}
                  {dimensionRows.map((row) => (
                    <TableRow key={`${row.dimension}-${row.grade_code}`}>
                      <TableCell>
                        <div data-testid="reports-report-tables-div-2" className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="font-mono">
                            {row.grade_code}
                          </Badge>
                          <span data-testid="reports-report-tables-span-1" className="text-xs text-muted-foreground">
                            {row.grade_label}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCount(row.customers_count)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        {formatTHB(row.revenue_satang)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

export function TopCustomersTable({
  rows,
}: {
  rows: TopCustomerReportRow[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>ลูกค้ายอดสูงสุด 10 ราย</CardTitle>
        <CardDescription>เรียงตามรายได้ตลอดชีพ</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ลูกค้า</TableHead>
              <TableHead>เกรด</TableHead>
              <TableHead className="text-right">ออเดอร์</TableHead>
              <TableHead className="text-right">รายได้</TableHead>
              <TableHead className="hidden md:table-cell">ซื้อล่าสุด</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <EmptyRow colSpan={5} message="ยังไม่มีข้อมูลลูกค้าในช่วงนี้" />
            )}
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="max-w-[220px] truncate font-medium">
                  <Link
                    href={`/customers/${row.id}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {row.name}
                  </Link>
                </TableCell>
                <TableCell>
                  <div data-testid="reports-report-tables-div-3" className="flex flex-wrap gap-1">
                    {row.price_grade_code && (
                      <Badge variant="outline" className="font-normal">
                        ราคา {row.price_grade_code}
                      </Badge>
                    )}
                    {row.talk_grade_code && (
                      <Badge variant="outline" className="font-normal">
                        คุย {row.talk_grade_code}
                      </Badge>
                    )}
                    {!row.price_grade_code && !row.talk_grade_code && (
                      <span data-testid="reports-report-tables-span-2" className="text-xs text-muted-foreground">-</span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatCount(row.orders_count)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {formatTHB(row.revenue_satang)}
                </TableCell>
                <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
                  {row.last_purchase_on
                    ? formatShortDate(row.last_purchase_on)
                    : "-"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}