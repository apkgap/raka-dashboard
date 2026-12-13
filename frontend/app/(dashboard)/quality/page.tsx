"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RiAlertLine, RiCheckboxCircleLine, RiRefreshLine } from "@remixicon/react";

import { getDataQuality } from "@/lib/api/quality";
import { formatCount } from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type { DataQualityItem, DataQualityResponse } from "@/types/api";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { StatCard } from "@/components/dashboard/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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

const READ_ROLES = ["owner", "admin", "manager", "viewer"];

const issueMeta: Record<string, { label: string; description: string }> = {
  order_without_chat_thread: {
    label: "ออเดอร์ที่ไม่มีแชทเชื่อม",
    description: "ออเดอร์ไม่ได้ผูกกับแชทลูกค้า จึงตามบทสนทนาย้อนหลังไม่ได้",
  },
  chat_thread_without_customer: {
    label: "แชทที่ยังไม่ผูกกับลูกค้า",
    description: "แชทที่ยังไม่ได้เชื่อมกับข้อมูลลูกค้าในระบบ",
  },
  product_unlinked: {
    label: "สินค้าในออเดอร์ที่ไม่มีในคลัง",
    description: "บรรทัดออเดอร์ที่ไม่ได้อ้างถึงสินค้าในแคตตาล็อก",
  },
  order_profit_negative: {
    label: "ออเดอร์ที่ขาดทุน",
    description: "ออเดอร์ที่กำไรติดลบหลังหักต้นทุนและค่าธรรมเนียม",
  },
  legacy_profit_mismatch: {
    label: "กำไรเดิมไม่ตรงกับที่คำนวณ",
    description: "คอลัมน์กำไรจากสมุดงานไม่เท่ากับยอดขายลบต้นทุน",
  },
  customer_without_traits: {
    label: "ลูกค้าที่ยังไม่มีเกรด",
    description: "ลูกค้าที่ยังไม่ได้ระบุเกรดราคา การคุย หรือความเร่งด่วน",
  },
};

function issueLabel(issue: string): string {
  return issueMeta[issue]?.label ?? issue;
}

function issueDescription(issue: string): string {
  return issueMeta[issue]?.description ?? "ตรวจสอบข้อมูลรายการนี้";
}

function entityHref(issue: string, entityId: string): string | null {
  switch (issue) {
    case "order_without_chat_thread":
    case "order_profit_negative":
    case "legacy_profit_mismatch":
      return `/orders/${entityId}`;
    case "customer_without_traits":
      return `/customers/${entityId}`;
    default:
      return null;
  }
}

function groupItems(
  items: DataQualityItem[],
): { issue: string; rows: DataQualityItem[] }[] {
  const groups = new Map<string, DataQualityItem[]>();

  for (const item of items) {
    const rows = groups.get(item.issue);
    if (rows) {
      rows.push(item);
    } else {
      groups.set(item.issue, [item]);
    }
  }

  return Array.from(groups.entries())
    .map(([issue, rows]) => ({ issue, rows }))
    .sort((a, b) => b.rows.length - a.rows.length);
}

function toError(error: unknown, fallback: string): Error {
  return error instanceof Error ? error : new Error(fallback);
}

const VISIBLE_ROWS = 50;

const DETAIL_LABELS: Record<string, string> = {
  "customer has no grade recorded": "ลูกค้ารายนี้ยังไม่มีเกรดบันทึกไว้",
  "order line has no catalog product": "บรรทัดออเดอร์นี้ยังไม่ผูกกับสินค้าในแคตตาล็อก",
  "order lost money after cost and fees": "ออเดอร์นี้ขาดทุนหลังหักต้นทุนและค่าส่ง",
  "source profit column differs from net minus cost":
    "กำไรในไฟล์ต้นทางไม่ตรงกับยอดขายลบต้นทุน (ค่าที่พิมพ์ไว้ในสมุดงาน)",
  "order has no linked chat thread": "ออเดอร์นี้ไม่ได้ผูกกับแชท",
  "chat thread is not linked to a customer": "แชทนี้ยังไม่ผูกกับลูกค้า",
};

function detailLabel(detail: string | null): string {
  if (!detail) {
    return "-";
  }
  return DETAIL_LABELS[detail] ?? detail;
}

export default function QualityPage() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && READ_ROLES.includes(role);

  const [data, setData] = useState<DataQualityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!allowed) {
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getDataQuality(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setData(null);
        setError(toError(err, "ไม่สามารถโหลดรายงานคุณภาพข้อมูลได้"));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [allowed, reloadKey]);

  if (!allowed) {
    return (
      <div data-testid="quality-div-1" className="space-y-4">
        <PageHeader
          title="คุณภาพข้อมูล"
          description="ตรวจความถูกต้องของข้อมูลสำหรับ owner, admin, manager และ viewer"
        />
        <NoAccess
          title="ไม่มีสิทธิ์ดูคุณภาพข้อมูล"
          description="หน้าตรวจคุณภาพข้อมูลเปิดให้ owner, admin, manager และ viewer"
        />
      </div>
    );
  }

  const groups = groupItems(data?.items ?? []);
  const totalIssues = data?.items.length ?? 0;
  const countEntries = Object.entries(data?.counts ?? {}).filter(
    ([, count]) => count > 0,
  );

  return (
    <div data-testid="quality-div-2" className="space-y-4">
      <PageHeader
        title="คุณภาพข้อมูล"
        description="รวมทุกความไม่สอดคล้องที่พบในฐานข้อมูล แยกตามรหัสปัญหา"
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => setReloadKey((value) => value + 1)}
            disabled={loading}
          >
            <RiRefreshLine
              className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"}
            />
            รีเฟรช
          </Button>
        }
      />

      {error && (
        <LoadError
          error={error}
          notReadyPath="/api/v1/data-quality"
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      )}

      {loading && !data && (
        <div data-testid="quality-div-3" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
      )}

      {data && totalIssues === 0 && (
        <Alert>
          <RiCheckboxCircleLine className="h-4 w-4" />
          <AlertTitle>ไม่พบปัญหาในข้อมูล</AlertTitle>
          <AlertDescription>
            ทุกออเดอร์ แชท ลูกค้า และสินค้าเชื่อมโยงกันครบถ้วน
          </AlertDescription>
        </Alert>
      )}

      {countEntries.length > 0 && (
        <div data-testid="quality-div-4" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {countEntries.map(([issue, count]) => (
            <StatCard
              key={issue}
              label={issueLabel(issue)}
              value={formatCount(count)}
              hint={issueDescription(issue)}
              icon={RiAlertLine}
            />
          ))}
        </div>
      )}

      {groups.map((group) => (
        <Card key={group.issue}>
          <CardHeader>
            <div data-testid="quality-div-5" className="flex flex-wrap items-center gap-2">
              <CardTitle>{issueLabel(group.issue)}</CardTitle>
              <Badge variant="destructive">
                {formatCount(group.rows.length)} รายการ
              </Badge>
              <Badge variant="outline" className="max-w-full truncate font-mono text-xs">
                {group.issue}
              </Badge>
            </div>
            <CardDescription>{issueDescription(group.issue)}</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>รหัสอ้างอิง</TableHead>
                  <TableHead>เอกสาร</TableHead>
                  <TableHead>รายละเอียด</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {group.rows.slice(0, VISIBLE_ROWS).map((row) => {
                  const href = entityHref(group.issue, row.entity_id ?? "");

                  return (
                    <TableRow key={`${group.issue}-${row.entity_id}`}>
                      <TableCell className="whitespace-nowrap font-mono text-xs">
                        {href ? (
                          <Link
                            href={href}
                            className="underline-offset-4 hover:underline"
                          >
                            {row.entity_id}
                          </Link>
                        ) : (
                          row.entity_id ?? "-"
                        )}
                      </TableCell>
                      <TableCell className="max-w-[240px] truncate">
                        {row.reference ?? "-"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {detailLabel(row.detail)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            {group.rows.length > VISIBLE_ROWS && (
              <p data-testid="quality-p-1" className="px-2 py-3 text-xs text-muted-foreground">
                แสดง {formatCount(VISIBLE_ROWS)} จาก{" "}
                {formatCount(group.rows.length)} รายการ
              </p>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}