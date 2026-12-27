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
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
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
    <TableRow data-testid="reports-report-tables-TableRow-1" id="reports-report-tables-TableRow-1" className="reports-report-tables-TableRow-1">
      <TableCell data-testid="reports-report-tables-TableCell-1" id="reports-report-tables-TableCell-1"
        colSpan={colSpan}
        className="h-20 text-center text-sm text-muted-foreground"
      >
        {message}
      </TableCell>
    </TableRow>
  );
}

export function MonthlyReportTable({ rows }: { rows: MonthlyReportRow[] }) {
  const canSeeMargin = useCanSeeMargin();
  return (
    <Card data-testid="reports-report-tables-Card-1" id="reports-report-tables-Card-1" className="reports-report-tables-Card-1">
      <CardHeader data-testid="reports-report-tables-CardHeader-1" id="reports-report-tables-CardHeader-1" className="reports-report-tables-CardHeader-1">
        <CardTitle data-testid="reports-report-tables-CardTitle-1" id="reports-report-tables-CardTitle-1" className="reports-report-tables-CardTitle-1">รายงานรายเดือน</CardTitle>
        <CardDescription data-testid="reports-report-tables-CardDescription-1" id="reports-report-tables-CardDescription-1" className="reports-report-tables-CardDescription-1">
          ยอดขาย ต้นทุน กำไร และ margin ของแต่ละเดือน
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="reports-report-tables-CardContent-1" id="reports-report-tables-CardContent-1" className="reports-report-tables-CardContent-1">
        <Table data-testid="reports-report-tables-Table-1" id="reports-report-tables-Table-1" className="reports-report-tables-Table-1">
          <TableHeader data-testid="reports-report-tables-TableHeader-1" id="reports-report-tables-TableHeader-1" className="reports-report-tables-TableHeader-1">
            <TableRow data-testid="reports-report-tables-TableRow-2" id="reports-report-tables-TableRow-2" className="reports-report-tables-TableRow-2">
              <TableHead data-testid="reports-report-tables-TableHead-1" id="reports-report-tables-TableHead-1" className="reports-report-tables-TableHead-1">เดือน</TableHead>
              <TableHead data-testid="reports-report-tables-TableHead-2" id="reports-report-tables-TableHead-2" className="text-right">ออเดอร์</TableHead>
              <TableHead data-testid="reports-report-tables-TableHead-3" id="reports-report-tables-TableHead-3" className="text-right">ชิ้น</TableHead>
              <TableHead data-testid="reports-report-tables-TableHead-4" id="reports-report-tables-TableHead-4" className="text-right">รายได้</TableHead>
              <TableHead data-testid="reports-report-tables-TableHead-5" id="reports-report-tables-TableHead-5" className="text-right">ชำระแล้ว</TableHead>
              {canSeeMargin ? (
                <>
                  <TableHead data-testid="reports-report-tables-TableHead-6" id="reports-report-tables-TableHead-6" className="text-right">ต้นทุน</TableHead>
                  <TableHead data-testid="reports-report-tables-TableHead-7" id="reports-report-tables-TableHead-7" className="text-right">กำไร</TableHead>
                  <TableHead data-testid="reports-report-tables-TableHead-8" id="reports-report-tables-TableHead-8" className="text-right">Margin</TableHead>
                </>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody data-testid="reports-report-tables-TableBody-1" id="reports-report-tables-TableBody-1" className="reports-report-tables-TableBody-1">
            {rows.length === 0 && (
              <EmptyRow colSpan={canSeeMargin ? 8 : 5} message="ยังไม่มีข้อมูลในช่วงนี้" />
            )}
            {rows.map((row) => (
              <TableRow data-testid="reports-report-tables-TableRow-3" id={`reports-report-tables-TableRow-3-${row.month}`} className="reports-report-tables-TableRow-3" key={row.month}>
                <TableCell data-testid="reports-report-tables-TableCell-2" id={`reports-report-tables-TableCell-2-${row.month}`} className="whitespace-nowrap font-medium">
                  {formatMonth(row.month)}
                </TableCell>
                <TableCell data-testid="reports-report-tables-TableCell-3" id={`reports-report-tables-TableCell-3-${row.month}`} className="text-right tabular-nums">
                  {formatCount(row.orders_count)}
                </TableCell>
                <TableCell data-testid="reports-report-tables-TableCell-4" id={`reports-report-tables-TableCell-4-${row.month}`} className="text-right tabular-nums">
                  {formatCount(row.qty_total)}
                </TableCell>
                <TableCell data-testid="reports-report-tables-TableCell-5" id={`reports-report-tables-TableCell-5-${row.month}`} className="whitespace-nowrap text-right tabular-nums">
                  {formatTHB(row.revenue_satang)}
                </TableCell>
                <TableCell data-testid="reports-report-tables-TableCell-6" id={`reports-report-tables-TableCell-6-${row.month}`} className="whitespace-nowrap text-right tabular-nums">
                  {formatTHB(row.paid_satang)}
                </TableCell>
                {canSeeMargin ? (
                  <>
                    <TableCell data-testid="reports-report-tables-TableCell-7" id={`reports-report-tables-TableCell-7-${row.month}`} className="whitespace-nowrap text-right tabular-nums">
                      {formatTHB(row.cost_satang)}
                    </TableCell>
                    <TableCell data-testid="reports-report-tables-TableCell-8" id={`reports-report-tables-TableCell-8-${row.month}`} className="whitespace-nowrap text-right tabular-nums">
                      {formatTHB(row.profit_satang)}
                    </TableCell>
                    <TableCell data-testid="reports-report-tables-TableCell-9" id={`reports-report-tables-TableCell-9-${row.month}`} className="text-right tabular-nums">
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

export function ProductsReportTable({ rows }: { rows: ProductReportRow[] }) {
  const canSeeMargin = useCanSeeMargin();
  return (
    <Card data-testid="reports-report-tables-Card-2" id="reports-report-tables-Card-2" className="reports-report-tables-Card-2">
      <CardHeader data-testid="reports-report-tables-CardHeader-2" id="reports-report-tables-CardHeader-2" className="reports-report-tables-CardHeader-2">
        <CardTitle data-testid="reports-report-tables-CardTitle-2" id="reports-report-tables-CardTitle-2" className="reports-report-tables-CardTitle-2">สินค้าตามหมวดหมู่</CardTitle>
        <CardDescription data-testid="reports-report-tables-CardDescription-2" id="reports-report-tables-CardDescription-2" className="reports-report-tables-CardDescription-2">
          ยอดขายและกำไรแยกตามหมวดหมู่และแบรนด์
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="reports-report-tables-CardContent-2" id="reports-report-tables-CardContent-2" className="reports-report-tables-CardContent-2">
        <Table data-testid="reports-report-tables-Table-2" id="reports-report-tables-Table-2" className="reports-report-tables-Table-2">
          <TableHeader data-testid="reports-report-tables-TableHeader-2" id="reports-report-tables-TableHeader-2" className="reports-report-tables-TableHeader-2">
            <TableRow data-testid="reports-report-tables-TableRow-4" id="reports-report-tables-TableRow-4" className="reports-report-tables-TableRow-4">
              <TableHead data-testid="reports-report-tables-TableHead-9" id="reports-report-tables-TableHead-9" className="reports-report-tables-TableHead-9">หมวดหมู่</TableHead>
              <TableHead data-testid="reports-report-tables-TableHead-10" id="reports-report-tables-TableHead-10" className="reports-report-tables-TableHead-10">แบรนด์</TableHead>
              <TableHead data-testid="reports-report-tables-TableHead-11" id="reports-report-tables-TableHead-11" className="text-right">ออเดอร์</TableHead>
              <TableHead data-testid="reports-report-tables-TableHead-12" id="reports-report-tables-TableHead-12" className="text-right">ชิ้น</TableHead>
              <TableHead data-testid="reports-report-tables-TableHead-13" id="reports-report-tables-TableHead-13" className="text-right">รายได้</TableHead>
              {canSeeMargin ? (
                <>
                  <TableHead data-testid="reports-report-tables-TableHead-14" id="reports-report-tables-TableHead-14" className="text-right">ต้นทุน</TableHead>
                  <TableHead data-testid="reports-report-tables-TableHead-15" id="reports-report-tables-TableHead-15" className="text-right">กำไร</TableHead>
                  <TableHead data-testid="reports-report-tables-TableHead-16" id="reports-report-tables-TableHead-16" className="text-right">กำไรตามไฟล์</TableHead>
                </>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody data-testid="reports-report-tables-TableBody-2" id="reports-report-tables-TableBody-2" className="reports-report-tables-TableBody-2">
            {rows.length === 0 && (
              <EmptyRow colSpan={canSeeMargin ? 8 : 5} message="ยังไม่มีข้อมูลสินค้าในช่วงนี้" />
            )}
            {rows.map((row) => (
              <TableRow data-testid="reports-report-tables-TableRow-5" id={`reports-report-tables-TableRow-5-${`${row.category}-${row.brand}`}`} className="reports-report-tables-TableRow-5" key={`${row.category}-${row.brand}`}>
                <TableCell data-testid="reports-report-tables-TableCell-10" id={`reports-report-tables-TableCell-10-${`${row.category}-${row.brand}`}`} className="font-medium">{productCategoryLabel(row.category)}</TableCell>
                <TableCell data-testid="reports-report-tables-TableCell-11" id={`reports-report-tables-TableCell-11-${`${row.category}-${row.brand}`}`} className="text-muted-foreground">
                  {row.brand || "-"}
                </TableCell>
                <TableCell data-testid="reports-report-tables-TableCell-12" id={`reports-report-tables-TableCell-12-${`${row.category}-${row.brand}`}`} className="text-right tabular-nums">
                  {formatCount(row.orders_count)}
                </TableCell>
                <TableCell data-testid="reports-report-tables-TableCell-13" id={`reports-report-tables-TableCell-13-${`${row.category}-${row.brand}`}`} className="text-right tabular-nums">
                  {formatCount(row.qty_total)}
                </TableCell>
                <TableCell data-testid="reports-report-tables-TableCell-14" id={`reports-report-tables-TableCell-14-${`${row.category}-${row.brand}`}`} className="whitespace-nowrap text-right tabular-nums">
                  {formatTHB(row.revenue_satang)}
                </TableCell>
                {canSeeMargin ? (
                  <>
                    <TableCell data-testid="reports-report-tables-TableCell-15" id={`reports-report-tables-TableCell-15-${`${row.category}-${row.brand}`}`} className="whitespace-nowrap text-right tabular-nums">
                      {formatTHB(row.cost_satang)}
                    </TableCell>
                    <TableCell data-testid="reports-report-tables-TableCell-16" id={`reports-report-tables-TableCell-16-${`${row.category}-${row.brand}`}`} className="whitespace-nowrap text-right tabular-nums">
                      {formatTHB(row.profit_satang)}
                    </TableCell>
                    <TableCell data-testid="reports-report-tables-TableCell-17" id={`reports-report-tables-TableCell-17-${`${row.category}-${row.brand}`}`} className="whitespace-nowrap text-right tabular-nums text-muted-foreground">
                      {formatTHB(row.legacy_profit_satang)}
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

export function ChannelsReportTable({ rows }: { rows: ChannelReportRow[] }) {
  return (
    <Card data-testid="reports-report-tables-Card-3" id="reports-report-tables-Card-3" className="reports-report-tables-Card-3">
      <CardHeader data-testid="reports-report-tables-CardHeader-3" id="reports-report-tables-CardHeader-3" className="reports-report-tables-CardHeader-3">
        <CardTitle data-testid="reports-report-tables-CardTitle-3" id="reports-report-tables-CardTitle-3" className="reports-report-tables-CardTitle-3">ช่องทางจัดส่ง</CardTitle>
        <CardDescription data-testid="reports-report-tables-CardDescription-3" id="reports-report-tables-CardDescription-3" className="reports-report-tables-CardDescription-3">จำนวนออเดอร์และรายได้แยกตามช่องทางที่ลูกค้าเลือก</CardDescription>
      </CardHeader>
      <CardContent data-testid="reports-report-tables-CardContent-3" id="reports-report-tables-CardContent-3" className="reports-report-tables-CardContent-3">
        <Table data-testid="reports-report-tables-Table-3" id="reports-report-tables-Table-3" className="reports-report-tables-Table-3">
          <TableHeader data-testid="reports-report-tables-TableHeader-3" id="reports-report-tables-TableHeader-3" className="reports-report-tables-TableHeader-3">
            <TableRow data-testid="reports-report-tables-TableRow-6" id="reports-report-tables-TableRow-6" className="reports-report-tables-TableRow-6">
              <TableHead data-testid="reports-report-tables-TableHead-17" id="reports-report-tables-TableHead-17" className="reports-report-tables-TableHead-17">ช่องทาง</TableHead>
              <TableHead data-testid="reports-report-tables-TableHead-18" id="reports-report-tables-TableHead-18" className="text-right">ออเดอร์</TableHead>
              <TableHead data-testid="reports-report-tables-TableHead-19" id="reports-report-tables-TableHead-19" className="text-right">รายได้</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody data-testid="reports-report-tables-TableBody-3" id="reports-report-tables-TableBody-3" className="reports-report-tables-TableBody-3">
            {rows.length === 0 && (
              <EmptyRow colSpan={3} message="ยังไม่มีข้อมูลช่องทางในช่วงนี้" />
            )}
            {rows.map((row) => (
              <TableRow data-testid="reports-report-tables-TableRow-7" id={`reports-report-tables-TableRow-7-${row.channel_code}`} className="reports-report-tables-TableRow-7" key={row.channel_code}>
                <TableCell data-testid="reports-report-tables-TableCell-18" id={`reports-report-tables-TableCell-18-${row.channel_code}`} className="font-medium">
                  {row.channel_label}
                </TableCell>
                <TableCell data-testid="reports-report-tables-TableCell-19" id={`reports-report-tables-TableCell-19-${row.channel_code}`} className="text-right tabular-nums">
                  {formatCount(row.orders_count)}
                </TableCell>
                <TableCell data-testid="reports-report-tables-TableCell-20" id={`reports-report-tables-TableCell-20-${row.channel_code}`} className="whitespace-nowrap text-right tabular-nums">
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
    <div id="reports-report-tables-div-1" data-testid="reports-report-tables-div-1" className="grid gap-4 lg:grid-cols-3">
      {gradeDimensionOrder.map((dimension) => {
        const dimensionRows = rows.filter(
          (row) => row.dimension === dimension,
        );

        return (
          <Card data-testid="reports-report-tables-Card-4" id={`reports-report-tables-Card-4-${dimension}`} className="reports-report-tables-Card-4" key={dimension}>
            <CardHeader data-testid="reports-report-tables-CardHeader-4" id={`reports-report-tables-CardHeader-4-${dimension}`} className="reports-report-tables-CardHeader-4">
              <CardTitle data-testid="reports-report-tables-CardTitle-4" id={`reports-report-tables-CardTitle-4-${dimension}`} className="reports-report-tables-CardTitle-4">{gradeDimensionLabels[dimension]}</CardTitle>
              <CardDescription data-testid="reports-report-tables-CardDescription-4" id={`reports-report-tables-CardDescription-4-${dimension}`} className="reports-report-tables-CardDescription-4">
                จำนวนลูกค้าและรายได้ตลอดชีพต่อเกรด
              </CardDescription>
            </CardHeader>
            <CardContent data-testid="reports-report-tables-CardContent-4" id={`reports-report-tables-CardContent-4-${dimension}`} className="reports-report-tables-CardContent-4">
              <Table data-testid="reports-report-tables-Table-4" id={`reports-report-tables-Table-4-${dimension}`} className="reports-report-tables-Table-4">
                <TableHeader data-testid="reports-report-tables-TableHeader-4" id={`reports-report-tables-TableHeader-4-${dimension}`} className="reports-report-tables-TableHeader-4">
                  <TableRow data-testid="reports-report-tables-TableRow-8" id={`reports-report-tables-TableRow-8-${dimension}`} className="reports-report-tables-TableRow-8">
                    <TableHead data-testid="reports-report-tables-TableHead-20" id={`reports-report-tables-TableHead-20-${dimension}`} className="reports-report-tables-TableHead-20">เกรด</TableHead>
                    <TableHead data-testid="reports-report-tables-TableHead-21" id={`reports-report-tables-TableHead-21-${dimension}`} className="text-right">ลูกค้า</TableHead>
                    <TableHead data-testid="reports-report-tables-TableHead-22" id={`reports-report-tables-TableHead-22-${dimension}`} className="text-right">รายได้</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody data-testid="reports-report-tables-TableBody-4" id={`reports-report-tables-TableBody-4-${dimension}`} className="reports-report-tables-TableBody-4">
                  {dimensionRows.length === 0 && (
                    <EmptyRow colSpan={3} message="ยังไม่มีข้อมูล" />
                  )}
                  {dimensionRows.map((row) => (
                    <TableRow data-testid="reports-report-tables-TableRow-9" id={`reports-report-tables-TableRow-9-${`${row.dimension}-${row.grade_code}`}`} className="reports-report-tables-TableRow-9" key={`${row.dimension}-${row.grade_code}`}>
                      <TableCell data-testid="reports-report-tables-TableCell-21" id={`reports-report-tables-TableCell-21-${`${row.dimension}-${row.grade_code}`}`} className="reports-report-tables-TableCell-21">
                        <div id={`reports-report-tables-div-2-${`${row.dimension}-${row.grade_code}`}`} data-testid="reports-report-tables-div-2" className="flex flex-wrap items-center gap-2">
                          <Badge data-testid="reports-report-tables-Badge-1" id={`reports-report-tables-Badge-1-${`${row.dimension}-${row.grade_code}`}`} variant="outline" className="font-mono">
                            {row.grade_code}
                          </Badge>
                          <span id={`reports-report-tables-span-1-${`${row.dimension}-${row.grade_code}`}`} data-testid="reports-report-tables-span-1" className="text-xs text-muted-foreground">
                            {row.grade_label}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell data-testid="reports-report-tables-TableCell-22" id={`reports-report-tables-TableCell-22-${`${row.dimension}-${row.grade_code}`}`} className="text-right tabular-nums">
                        {formatCount(row.customers_count)}
                      </TableCell>
                      <TableCell data-testid="reports-report-tables-TableCell-23" id={`reports-report-tables-TableCell-23-${`${row.dimension}-${row.grade_code}`}`} className="whitespace-nowrap text-right tabular-nums">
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
    <Card data-testid="reports-report-tables-Card-5" id="reports-report-tables-Card-5" className="reports-report-tables-Card-5">
      <CardHeader data-testid="reports-report-tables-CardHeader-5" id="reports-report-tables-CardHeader-5" className="reports-report-tables-CardHeader-5">
        <CardTitle data-testid="reports-report-tables-CardTitle-5" id="reports-report-tables-CardTitle-5" className="reports-report-tables-CardTitle-5">ลูกค้ายอดสูงสุด 10 ราย</CardTitle>
        <CardDescription data-testid="reports-report-tables-CardDescription-5" id="reports-report-tables-CardDescription-5" className="reports-report-tables-CardDescription-5">เรียงตามรายได้ตลอดชีพ</CardDescription>
      </CardHeader>
      <CardContent data-testid="reports-report-tables-CardContent-5" id="reports-report-tables-CardContent-5" className="reports-report-tables-CardContent-5">
        <Table data-testid="reports-report-tables-Table-5" id="reports-report-tables-Table-5" className="reports-report-tables-Table-5">
          <TableHeader data-testid="reports-report-tables-TableHeader-5" id="reports-report-tables-TableHeader-5" className="reports-report-tables-TableHeader-5">
            <TableRow data-testid="reports-report-tables-TableRow-10" id="reports-report-tables-TableRow-10" className="reports-report-tables-TableRow-10">
              <TableHead data-testid="reports-report-tables-TableHead-23" id="reports-report-tables-TableHead-23" className="reports-report-tables-TableHead-23">ลูกค้า</TableHead>
              <TableHead data-testid="reports-report-tables-TableHead-24" id="reports-report-tables-TableHead-24" className="reports-report-tables-TableHead-24">เกรด</TableHead>
              <TableHead data-testid="reports-report-tables-TableHead-25" id="reports-report-tables-TableHead-25" className="text-right">ออเดอร์</TableHead>
              <TableHead data-testid="reports-report-tables-TableHead-26" id="reports-report-tables-TableHead-26" className="text-right">รายได้</TableHead>
              <TableHead data-testid="reports-report-tables-TableHead-27" id="reports-report-tables-TableHead-27" className="hidden md:table-cell">ซื้อล่าสุด</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody data-testid="reports-report-tables-TableBody-5" id="reports-report-tables-TableBody-5" className="reports-report-tables-TableBody-5">
            {rows.length === 0 && (
              <EmptyRow colSpan={5} message="ยังไม่มีข้อมูลลูกค้าในช่วงนี้" />
            )}
            {rows.map((row) => (
              <TableRow data-testid="reports-report-tables-TableRow-11" id={`reports-report-tables-TableRow-11-${row.id}`} className="reports-report-tables-TableRow-11" key={row.id}>
                <TableCell data-testid="reports-report-tables-TableCell-24" id={`reports-report-tables-TableCell-24-${row.id}`} className="max-w-[220px] truncate font-medium">
                  <Link data-testid="reports-report-tables-Link-1" id={`reports-report-tables-Link-1-${row.id}`}
                    href={`/customers/${row.slug}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {row.name}
                  </Link>
                </TableCell>
                <TableCell data-testid="reports-report-tables-TableCell-25" id={`reports-report-tables-TableCell-25-${row.id}`} className="reports-report-tables-TableCell-25">
                  <div id={`reports-report-tables-div-3-${row.id}`} data-testid="reports-report-tables-div-3" className="flex flex-wrap gap-1">
                    {row.price_grade_code && (
                      <Badge data-testid="reports-report-tables-Badge-2" id={`reports-report-tables-Badge-2-${row.id}`} variant="outline" className="font-normal">
                        ราคา {row.price_grade_code}
                      </Badge>
                    )}
                    {row.talk_grade_code && (
                      <Badge data-testid="reports-report-tables-Badge-3" id={`reports-report-tables-Badge-3-${row.id}`} variant="outline" className="font-normal">
                        คุย {row.talk_grade_code}
                      </Badge>
                    )}
                    {!row.price_grade_code && !row.talk_grade_code && (
                      <span id={`reports-report-tables-span-2-${row.id}`} data-testid="reports-report-tables-span-2" className="text-xs text-muted-foreground">-</span>
                    )}
                  </div>
                </TableCell>
                <TableCell data-testid="reports-report-tables-TableCell-26" id={`reports-report-tables-TableCell-26-${row.id}`} className="text-right tabular-nums">
                  {formatCount(row.orders_count)}
                </TableCell>
                <TableCell data-testid="reports-report-tables-TableCell-27" id={`reports-report-tables-TableCell-27-${row.id}`} className="whitespace-nowrap text-right tabular-nums">
                  {formatTHB(row.revenue_satang)}
                </TableCell>
                <TableCell data-testid="reports-report-tables-TableCell-28" id={`reports-report-tables-TableCell-28-${row.id}`} className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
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