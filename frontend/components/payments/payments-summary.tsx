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
      <div data-testid="payments-payments-summary-div-1" className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  return (
    <div data-testid="payments-payments-summary-div-2" className="grid gap-3 sm:grid-cols-3">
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
    <Card>
      <CardHeader>
        <div data-testid="payments-payments-summary-div-3" className="flex flex-wrap items-center gap-2">
          <CardTitle>ยอดตามวิธีชำระ</CardTitle>
          {summary && (
            <span data-testid="payments-payments-summary-span-1" className="text-xs text-muted-foreground">
              {formatCount(methods.length)} วิธี
            </span>
          )}
        </div>
        <CardDescription>
          สรุปตามช่วงวันที่เท่านั้น ไม่ขึ้นกับตัวกรองทิศทางหรือวิธีชำระ
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading && !summary ? (
          <Skeleton className="h-24 w-full" />
        ) : methods.length === 0 ? (
          <p data-testid="payments-payments-summary-p-1" className="py-6 text-center text-sm text-muted-foreground">
            ยังไม่มีการชำระเงินในช่วงนี้
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>วิธีชำระ</TableHead>
                <TableHead className="text-right">จำนวนรายการ</TableHead>
                <TableHead className="text-right">ยอดเงิน</TableHead>
                <TableHead className="hidden sm:table-cell">สัดส่วน</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {methods.map((method) => (
                <TableRow key={method.code}>
                  <TableCell>
                    <p data-testid="payments-payments-summary-p-2" className="font-medium">{method.label}</p>
                    <p data-testid="payments-payments-summary-p-3" className="text-xs text-muted-foreground">
                      {method.code}
                    </p>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCount(method.count)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {formatTHB(method.amount_satang)}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <div data-testid="payments-payments-summary-div-4" className="h-2 w-full min-w-[80px] rounded bg-muted">
                      <div data-testid="payments-payments-summary-div-5"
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