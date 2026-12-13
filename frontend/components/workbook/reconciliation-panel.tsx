"use client";

import { useEffect, useState } from "react";
import { RiCheckboxCircleLine, RiShieldCrossLine } from "@remixicon/react";

import { getWorkbookReconciliations } from "@/lib/api/workbook";
import { formatCount, formatDateTime } from "@/lib/format";
import type {
  WorkbookReconciliation,
  WorkbookReconciliationItem,
} from "@/types/api";
import { LoadError } from "@/components/dashboard/load-error";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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

const metricLabels: Record<string, string> = {
  orders_count: "จำนวนออเดอร์",
  qty_total: "จำนวนชิ้น",
  revenue_satang: "รายได้",
  paid_satang: "ชำระแล้ว",
  cost_satang: "ต้นทุน",
  profit_satang: "กำไร",
  customers_count: "จำนวนลูกค้า",
  rows_count: "จำนวนแถว",
};

function metricLabel(metric: string): string {
  return metricLabels[metric] ?? metric;
}

function formatValue(value: number | null): string {
  return value === null ? "-" : formatCount(value);
}

function groupBySheet(
  items: WorkbookReconciliationItem[],
): { sheetName: string; rows: WorkbookReconciliationItem[] }[] {
  const groups = new Map<string, WorkbookReconciliationItem[]>();

  for (const item of items) {
    const rows = groups.get(item.sheet_name);
    if (rows) {
      rows.push(item);
    } else {
      groups.set(item.sheet_name, [item]);
    }
  }

  return Array.from(groups.entries()).map(([sheetName, rows]) => ({
    sheetName,
    rows,
  }));
}

export function ReconciliationPanel({ reloadKey }: { reloadKey: number }) {
  const [data, setData] = useState<WorkbookReconciliation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getWorkbookReconciliations(controller.signal)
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
        setError(
          err instanceof Error
            ? err
            : new Error("ไม่สามารถโหลดผลตรวจสอบความตรงกับสมุดงานได้"),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [reloadKey]);

  const groups = groupBySheet(data?.items ?? []);
  const mismatchCount = (data?.items ?? []).filter(
    (item) => !item.matches,
  ).length;
  const hasImport = (data?.items.length ?? 0) > 0;

  return (
    <Card>
      <CardHeader>
        <div data-testid="workbook-reconciliation-panel-div-1" className="flex flex-wrap items-center gap-2">
          <CardTitle>ตรวจสอบความตรงกับสมุดงาน</CardTitle>
          {hasImport && data && (
            <Badge
              variant={data.all_match ? "success" : "destructive"}
              className="gap-1"
            >
              {data.all_match ? "ตรงกันทั้งหมด" : `${mismatchCount} จุดไม่ตรง`}
            </Badge>
          )}
        </div>
        <CardDescription>
          {hasImport && data
            ? `นำเข้าล่าสุด ${data.source_name} · ${data.created_at ? formatDateTime(data.created_at) : "-"}`
            : "ผลตรวจสอบตัวเลขระหว่างไฟล์ Excel กับฐานข้อมูล"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading && !data && (
          <div data-testid="workbook-reconciliation-panel-div-2" className="space-y-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-8 w-full" />
            ))}
          </div>
        )}

        {error && (
          <LoadError
            error={error}
            notReadyPath="/api/v1/workbook/reconciliations"
          />
        )}

        {hasImport && (
          <>
            {data?.all_match ? (
              <Alert>
                <RiCheckboxCircleLine className="h-4 w-4" />
                <AlertTitle>ตัวเลขตรงกับสมุดงานทุกช่อง</AlertTitle>
                <AlertDescription>
                  ทุกตัวชี้วัดที่ตรวจสอบตรงกับไฟล์ Excel ต้นทาง
                </AlertDescription>
              </Alert>
            ) : (
              <Alert variant="destructive">
                <RiShieldCrossLine className="h-4 w-4" />
                <AlertTitle>พบตัวเลขไม่ตรงกับสมุดงาน</AlertTitle>
                <AlertDescription>
                  ตรวจสอบแถวที่ทำเครื่องหมาย DIFF ก่อนใช้งานรายงานชุดนี้
                </AlertDescription>
              </Alert>
            )}

            {groups.length === 0 ? (
              <p data-testid="workbook-reconciliation-panel-p-1" className="text-sm text-muted-foreground">
                ยังไม่มีผลการตรวจสอบจากรอบนำเข้า
              </p>
            ) : (
              <div data-testid="workbook-reconciliation-panel-div-3" className="space-y-5">
                {groups.map((group) => (
                  <div data-testid="workbook-reconciliation-panel-div-4" key={group.sheetName} className="space-y-2">
                    <p data-testid="workbook-reconciliation-panel-p-2" className="text-sm font-medium">{group.sheetName}</p>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>ตัวชี้วัด</TableHead>
                          <TableHead className="text-right">ใน Excel</TableHead>
                          <TableHead className="text-right">ใน DB</TableHead>
                          <TableHead className="text-right">สถานะ</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {group.rows.map((row) => (
                          <TableRow key={`${row.sheet_name}-${row.metric}`}>
                            <TableCell className="text-muted-foreground">
                              {metricLabel(row.metric)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatValue(row.excel_value)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatValue(row.db_value)}
                            </TableCell>
                            <TableCell className="text-right">
                              <Badge
                                variant={
                                  row.matches ? "success" : "destructive"
                                }
                                className="font-mono"
                              >
                                {row.matches ? "OK" : "DIFF"}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}