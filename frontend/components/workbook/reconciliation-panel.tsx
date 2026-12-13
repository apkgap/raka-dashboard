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
    <Card data-testid="workbook-reconciliation-panel-Card-1" id="workbook-reconciliation-panel-Card-1" className="workbook-reconciliation-panel-Card-1">
      <CardHeader data-testid="workbook-reconciliation-panel-CardHeader-1" id="workbook-reconciliation-panel-CardHeader-1" className="workbook-reconciliation-panel-CardHeader-1">
        <div id="workbook-reconciliation-panel-div-1" data-testid="workbook-reconciliation-panel-div-1" className="flex flex-wrap items-center gap-2">
          <CardTitle data-testid="workbook-reconciliation-panel-CardTitle-1" id="workbook-reconciliation-panel-CardTitle-1" className="workbook-reconciliation-panel-CardTitle-1">ตรวจสอบความตรงกับสมุดงาน</CardTitle>
          {hasImport && data && (
            <Badge data-testid="workbook-reconciliation-panel-Badge-1" id="workbook-reconciliation-panel-Badge-1"
              variant={data.all_match ? "success" : "destructive"}
              className="gap-1"
            >
              {data.all_match ? "ตรงกันทั้งหมด" : `${mismatchCount} จุดไม่ตรง`}
            </Badge>
          )}
        </div>
        <CardDescription data-testid="workbook-reconciliation-panel-CardDescription-1" id="workbook-reconciliation-panel-CardDescription-1" className="workbook-reconciliation-panel-CardDescription-1">
          {hasImport && data
            ? `นำเข้าล่าสุด ${data.source_name} · ${data.created_at ? formatDateTime(data.created_at) : "-"}`
            : "ผลตรวจสอบตัวเลขระหว่างไฟล์ Excel กับฐานข้อมูล"}
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="workbook-reconciliation-panel-CardContent-1" id="workbook-reconciliation-panel-CardContent-1" className="space-y-4">
        {loading && !data && (
          <div id="workbook-reconciliation-panel-div-2" data-testid="workbook-reconciliation-panel-div-2" className="space-y-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton data-testid="workbook-reconciliation-panel-Skeleton-1" id={`workbook-reconciliation-panel-Skeleton-1-${index}`} key={index} className="h-8 w-full" />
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
              <Alert data-testid="workbook-reconciliation-panel-Alert-1" id="workbook-reconciliation-panel-Alert-1" className="workbook-reconciliation-panel-Alert-1">
                <RiCheckboxCircleLine data-testid="workbook-reconciliation-panel-RiCheckboxCircleLine-1" id="workbook-reconciliation-panel-RiCheckboxCircleLine-1" className="h-4 w-4" />
                <AlertTitle data-testid="workbook-reconciliation-panel-AlertTitle-1" id="workbook-reconciliation-panel-AlertTitle-1" className="workbook-reconciliation-panel-AlertTitle-1">ตัวเลขตรงกับสมุดงานทุกช่อง</AlertTitle>
                <AlertDescription data-testid="workbook-reconciliation-panel-AlertDescription-1" id="workbook-reconciliation-panel-AlertDescription-1" className="workbook-reconciliation-panel-AlertDescription-1">
                  ทุกตัวชี้วัดที่ตรวจสอบตรงกับไฟล์ Excel ต้นทาง
                </AlertDescription>
              </Alert>
            ) : (
              <Alert data-testid="workbook-reconciliation-panel-Alert-2" id="workbook-reconciliation-panel-Alert-2" className="workbook-reconciliation-panel-Alert-2" variant="destructive">
                <RiShieldCrossLine data-testid="workbook-reconciliation-panel-RiShieldCrossLine-1" id="workbook-reconciliation-panel-RiShieldCrossLine-1" className="h-4 w-4" />
                <AlertTitle data-testid="workbook-reconciliation-panel-AlertTitle-2" id="workbook-reconciliation-panel-AlertTitle-2" className="workbook-reconciliation-panel-AlertTitle-2">พบตัวเลขไม่ตรงกับสมุดงาน</AlertTitle>
                <AlertDescription data-testid="workbook-reconciliation-panel-AlertDescription-2" id="workbook-reconciliation-panel-AlertDescription-2" className="workbook-reconciliation-panel-AlertDescription-2">
                  ตรวจสอบแถวที่ทำเครื่องหมาย DIFF ก่อนใช้งานรายงานชุดนี้
                </AlertDescription>
              </Alert>
            )}

            {groups.length === 0 ? (
              <p id="workbook-reconciliation-panel-p-1" data-testid="workbook-reconciliation-panel-p-1" className="text-sm text-muted-foreground">
                ยังไม่มีผลการตรวจสอบจากรอบนำเข้า
              </p>
            ) : (
              <div id="workbook-reconciliation-panel-div-3" data-testid="workbook-reconciliation-panel-div-3" className="space-y-5">
                {groups.map((group) => (
                  <div id={`workbook-reconciliation-panel-div-4-${group.sheetName}`} data-testid="workbook-reconciliation-panel-div-4" key={group.sheetName} className="space-y-2">
                    <p id={`workbook-reconciliation-panel-p-2-${group.sheetName}`} data-testid="workbook-reconciliation-panel-p-2" className="text-sm font-medium">{group.sheetName}</p>
                    <Table data-testid="workbook-reconciliation-panel-Table-1" id={`workbook-reconciliation-panel-Table-1-${group.sheetName}`} className="workbook-reconciliation-panel-Table-1">
                      <TableHeader data-testid="workbook-reconciliation-panel-TableHeader-1" id={`workbook-reconciliation-panel-TableHeader-1-${group.sheetName}`} className="workbook-reconciliation-panel-TableHeader-1">
                        <TableRow data-testid="workbook-reconciliation-panel-TableRow-1" id={`workbook-reconciliation-panel-TableRow-1-${group.sheetName}`} className="workbook-reconciliation-panel-TableRow-1">
                          <TableHead data-testid="workbook-reconciliation-panel-TableHead-1" id={`workbook-reconciliation-panel-TableHead-1-${group.sheetName}`} className="workbook-reconciliation-panel-TableHead-1">ตัวชี้วัด</TableHead>
                          <TableHead data-testid="workbook-reconciliation-panel-TableHead-2" id={`workbook-reconciliation-panel-TableHead-2-${group.sheetName}`} className="text-right">ใน Excel</TableHead>
                          <TableHead data-testid="workbook-reconciliation-panel-TableHead-3" id={`workbook-reconciliation-panel-TableHead-3-${group.sheetName}`} className="text-right">ใน DB</TableHead>
                          <TableHead data-testid="workbook-reconciliation-panel-TableHead-4" id={`workbook-reconciliation-panel-TableHead-4-${group.sheetName}`} className="text-right">สถานะ</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody data-testid="workbook-reconciliation-panel-TableBody-1" id={`workbook-reconciliation-panel-TableBody-1-${group.sheetName}`} className="workbook-reconciliation-panel-TableBody-1">
                        {group.rows.map((row) => (
                          <TableRow data-testid="workbook-reconciliation-panel-TableRow-2" id={`workbook-reconciliation-panel-TableRow-2-${`${row.sheet_name}-${row.metric}`}`} className="workbook-reconciliation-panel-TableRow-2" key={`${row.sheet_name}-${row.metric}`}>
                            <TableCell data-testid="workbook-reconciliation-panel-TableCell-1" id={`workbook-reconciliation-panel-TableCell-1-${`${row.sheet_name}-${row.metric}`}`} className="text-muted-foreground">
                              {metricLabel(row.metric)}
                            </TableCell>
                            <TableCell data-testid="workbook-reconciliation-panel-TableCell-2" id={`workbook-reconciliation-panel-TableCell-2-${`${row.sheet_name}-${row.metric}`}`} className="text-right tabular-nums">
                              {formatValue(row.excel_value)}
                            </TableCell>
                            <TableCell data-testid="workbook-reconciliation-panel-TableCell-3" id={`workbook-reconciliation-panel-TableCell-3-${`${row.sheet_name}-${row.metric}`}`} className="text-right tabular-nums">
                              {formatValue(row.db_value)}
                            </TableCell>
                            <TableCell data-testid="workbook-reconciliation-panel-TableCell-4" id={`workbook-reconciliation-panel-TableCell-4-${`${row.sheet_name}-${row.metric}`}`} className="text-right">
                              <Badge data-testid="workbook-reconciliation-panel-Badge-2" id={`workbook-reconciliation-panel-Badge-2-${`${row.sheet_name}-${row.metric}`}`}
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