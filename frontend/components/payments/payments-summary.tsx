"use client";

import { RiArrowLeftDownLine, RiArrowRightUpLine, RiScalesLine } from "@remixicon/react";

import { formatCount, formatTHB } from "@/lib/format";
import type { PaymentsSummary } from "@/types/api";
import { StatCard } from "@/components/dashboard/stat-card";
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

export function PaymentsSummaryCards({
  summary,
  loading,
}: {
  summary: PaymentsSummary | null;
  loading: boolean;
}) {
  if (loading && !summary) {
    return (
      <div id="payments-payments-summary-div-1" data-testid="payments-payments-summary-div-1" className="grid gap-3 sm:grid-cols-3">
        <Skeleton data-testid="payments-payments-summary-Skeleton-1" id="payments-payments-summary-Skeleton-1" className="h-24 w-full" />
        <Skeleton data-testid="payments-payments-summary-Skeleton-2" id="payments-payments-summary-Skeleton-2" className="h-24 w-full" />
        <Skeleton data-testid="payments-payments-summary-Skeleton-3" id="payments-payments-summary-Skeleton-3" className="h-24 w-full" />
      </div>
    );
  }

  return (
    <div id="payments-payments-summary-div-2" data-testid="payments-payments-summary-div-2" className="grid gap-3 sm:grid-cols-3">
      <StatCard
        label="รับเข้า"
        value={summary ? formatTHB(summary.in_satang) : "-"}
        hint="ยอดรับชำระทั้งหมดในช่วงที่เลือก"
        icon={RiArrowLeftDownLine}
      />
      <StatCard
        label="จ่ายออก"
        value={summary ? formatTHB(summary.out_satang) : "-"}
        hint="เงินคืนลูกค้าและการจ่ายออกอื่น ๆ"
        icon={RiArrowRightUpLine}
      />
      <StatCard
        label="สุทธิ"
        value={summary ? formatTHB(summary.net_satang) : "-"}
        hint="รับเข้า ลบ จ่ายออก"
        icon={RiScalesLine}
      />
    </div>
  );
}

export function PaymentsMethodBreakdown({
  summary,
  loading,
}: {
  summary: PaymentsSummary | null;
  loading: boolean;
}) {
  const methods = summary?.by_method ?? [];
  const maxAmount = Math.max(
    1,
    ...methods.map((method) => Math.abs(method.amount_satang)),
  );

  return (
    <Card data-testid="payments-payments-summary-Card-1" id="payments-payments-summary-Card-1" className="payments-payments-summary-Card-1">
      <CardHeader data-testid="payments-payments-summary-CardHeader-1" id="payments-payments-summary-CardHeader-1" className="payments-payments-summary-CardHeader-1">
        <div id="payments-payments-summary-div-3" data-testid="payments-payments-summary-div-3" className="flex flex-wrap items-center gap-2">
          <CardTitle data-testid="payments-payments-summary-CardTitle-1" id="payments-payments-summary-CardTitle-1" className="payments-payments-summary-CardTitle-1">ยอดตามวิธีชำระ</CardTitle>
          {summary && (
            <span id="payments-payments-summary-span-1" data-testid="payments-payments-summary-span-1" className="text-xs text-muted-foreground">
              {formatCount(methods.length)} วิธี
            </span>
          )}
        </div>
        <CardDescription data-testid="payments-payments-summary-CardDescription-1" id="payments-payments-summary-CardDescription-1" className="payments-payments-summary-CardDescription-1">
          สรุปตามช่วงวันที่เท่านั้น ไม่ขึ้นกับตัวกรองทิศทางหรือวิธีชำระ
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="payments-payments-summary-CardContent-1" id="payments-payments-summary-CardContent-1" className="payments-payments-summary-CardContent-1">
        {loading && !summary ? (
          <Skeleton data-testid="payments-payments-summary-Skeleton-4" id="payments-payments-summary-Skeleton-4" className="h-24 w-full" />
        ) : methods.length === 0 ? (
          <p id="payments-payments-summary-p-1" data-testid="payments-payments-summary-p-1" className="py-6 text-center text-sm text-muted-foreground">
            ยังไม่มีการชำระเงินในช่วงนี้
          </p>
        ) : (
          <Table data-testid="payments-payments-summary-Table-1" id="payments-payments-summary-Table-1" className="payments-payments-summary-Table-1">
            <TableHeader data-testid="payments-payments-summary-TableHeader-1" id="payments-payments-summary-TableHeader-1" className="payments-payments-summary-TableHeader-1">
              <TableRow data-testid="payments-payments-summary-TableRow-1" id="payments-payments-summary-TableRow-1" className="payments-payments-summary-TableRow-1">
                <TableHead data-testid="payments-payments-summary-TableHead-1" id="payments-payments-summary-TableHead-1" className="payments-payments-summary-TableHead-1">วิธีชำระ</TableHead>
                <TableHead data-testid="payments-payments-summary-TableHead-2" id="payments-payments-summary-TableHead-2" className="text-right">จำนวนรายการ</TableHead>
                <TableHead data-testid="payments-payments-summary-TableHead-3" id="payments-payments-summary-TableHead-3" className="text-right">ยอดเงิน</TableHead>
                <TableHead data-testid="payments-payments-summary-TableHead-4" id="payments-payments-summary-TableHead-4" className="hidden sm:table-cell">สัดส่วน</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody data-testid="payments-payments-summary-TableBody-1" id="payments-payments-summary-TableBody-1" className="payments-payments-summary-TableBody-1">
              {methods.map((method) => (
                <TableRow data-testid="payments-payments-summary-TableRow-2" id={`payments-payments-summary-TableRow-2-${method.code}`} className="payments-payments-summary-TableRow-2" key={method.code}>
                  <TableCell data-testid="payments-payments-summary-TableCell-1" id={`payments-payments-summary-TableCell-1-${method.code}`} className="payments-payments-summary-TableCell-1">
                    <p id={`payments-payments-summary-p-2-${method.code}`} data-testid="payments-payments-summary-p-2" className="font-medium">
                      {({
                        cash: "เงินสด",
                        transfer: "โอนเงิน",
                        scb: "SCB",
                        kbank: "KBank",
                        krungsri: "Krungsri",
                        slip: "ตามสลิป",
                        deposit: "มัดจำ",
                        admin_group: "กลางแอดมินกลุ่ม",
                        other: "อื่นๆ",
                      } as Record<string, string>)[method.label.toLowerCase()] ?? method.label}
                    </p>
                    <p id={`payments-payments-summary-p-3-${method.code}`} data-testid="payments-payments-summary-p-3" className="text-xs text-muted-foreground">
                      {method.code}
                    </p>
                  </TableCell>
                  <TableCell data-testid="payments-payments-summary-TableCell-2" id={`payments-payments-summary-TableCell-2-${method.code}`} className="text-right tabular-nums">
                    {formatCount(method.count)}
                  </TableCell>
                  <TableCell data-testid="payments-payments-summary-TableCell-3" id={`payments-payments-summary-TableCell-3-${method.code}`} className="whitespace-nowrap text-right tabular-nums">
                    {formatTHB(method.amount_satang)}
                  </TableCell>
                  <TableCell data-testid="payments-payments-summary-TableCell-4" id={`payments-payments-summary-TableCell-4-${method.code}`} className="hidden sm:table-cell">
                    <div id={`payments-payments-summary-div-4-${method.code}`} data-testid="payments-payments-summary-div-4" className="h-2 w-full min-w-[80px] rounded bg-muted">
                      <div id={`payments-payments-summary-div-5-${method.code}`} data-testid="payments-payments-summary-div-5"
                        className="h-2 rounded bg-primary/70"
                        style={{
                          width: `${Math.max(
                            2,
                            (Math.abs(method.amount_satang) / maxAmount) * 100,
                          )}%`,
                        }}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}