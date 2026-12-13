"use client";

import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";

import { formatCount } from "@/lib/format";
import type {
  WorkbookCellValue,
  WorkbookSheetDetail,
} from "@/types/api";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const PAGE_SIZES = ["25", "50", "100"] as const;

const numberFormatter = new Intl.NumberFormat("th-TH", {
  maximumFractionDigits: 6,
});

function formatCellValue(value: WorkbookCellValue): string {
  if (value === null || value === undefined) {
    return "—";
  }
  if (typeof value === "boolean") {
    return value ? "ใช่" : "ไม่ใช่";
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? numberFormatter.format(value) : String(value);
  }
  if (typeof value !== "string") {
    return JSON.stringify(value);
  }
  return value === "" ? "—" : value;
}

export function WorkbookTable({
  detail,
  loading,
  limit,
  onLimitChange,
  onPageChange,
}: {
  detail: WorkbookSheetDetail | null;
  loading: boolean;
  limit: number;
  onLimitChange: (limit: number) => void;
  onPageChange: (page: number) => void;
}) {
  const columns = detail?.columns ?? [];
  const colSpan = columns.length + 1;
  const totalPages = detail ? Math.max(1, Math.ceil(detail.total / detail.limit)) : 1;
  const rangeStart =
    detail && detail.total > 0 ? (detail.page - 1) * detail.limit + 1 : 0;
  const rangeEnd = detail
    ? Math.min(detail.page * detail.limit, detail.total)
    : 0;

  return (
    <div id="workbook-workbook-table-div-1" data-testid="workbook-workbook-table-div-1" className="space-y-3">
      <Table data-testid="workbook-workbook-table-Table-1" id="workbook-workbook-table-Table-1" className="min-w-[720px]">
        <TableHeader data-testid="workbook-workbook-table-TableHeader-1" id="workbook-workbook-table-TableHeader-1" className="workbook-workbook-table-TableHeader-1">
          <TableRow data-testid="workbook-workbook-table-TableRow-1" id="workbook-workbook-table-TableRow-1" className="workbook-workbook-table-TableRow-1">
            <TableHead data-testid="workbook-workbook-table-TableHead-1" id="workbook-workbook-table-TableHead-1" className="w-14 text-right">#</TableHead>
            {columns.map((column) => (
              <TableHead data-testid="workbook-workbook-table-TableHead-2" id={`workbook-workbook-table-TableHead-2-${column.key}`} key={column.key} className="whitespace-nowrap">
                {column.label || column.key}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody data-testid="workbook-workbook-table-TableBody-1" id="workbook-workbook-table-TableBody-1" className="workbook-workbook-table-TableBody-1">
          {loading &&
            Array.from({ length: 8 }).map((_, index) => (
              <TableRow data-testid="workbook-workbook-table-TableRow-2" id={`workbook-workbook-table-TableRow-2-${`skeleton-${index}`}`} className="workbook-workbook-table-TableRow-2" key={`skeleton-${index}`}>
                <TableCell data-testid="workbook-workbook-table-TableCell-1" id={`workbook-workbook-table-TableCell-1-${`skeleton-${index}`}`} className="workbook-workbook-table-TableCell-1" colSpan={Math.max(colSpan, 1)}>
                  <Skeleton data-testid="workbook-workbook-table-Skeleton-1" id={`workbook-workbook-table-Skeleton-1-${`skeleton-${index}`}`} className="h-6 w-full" />
                </TableCell>
              </TableRow>
            ))}

          {!loading && !detail && (
            <TableRow data-testid="workbook-workbook-table-TableRow-3" id="workbook-workbook-table-TableRow-3" className="workbook-workbook-table-TableRow-3">
              <TableCell data-testid="workbook-workbook-table-TableCell-2" id="workbook-workbook-table-TableCell-2"
                colSpan={1}
                className="h-24 text-center text-sm text-muted-foreground"
              >
                เลือกแท็บจากรายการด้านบนเพื่อดูข้อมูลย้อนหลัง
              </TableCell>
            </TableRow>
          )}

          {!loading && detail && detail.rows.length === 0 && (
            <TableRow data-testid="workbook-workbook-table-TableRow-4" id="workbook-workbook-table-TableRow-4" className="workbook-workbook-table-TableRow-4">
              <TableCell data-testid="workbook-workbook-table-TableCell-3" id="workbook-workbook-table-TableCell-3"
                colSpan={Math.max(colSpan, 1)}
                className="h-24 text-center text-sm text-muted-foreground"
              >
                แท็บนี้ยังไม่มีการบันทึกข้อมูล
              </TableCell>
            </TableRow>
          )}

          {!loading &&
            detail?.rows.map((row) => (
              <TableRow data-testid="workbook-workbook-table-TableRow-5" id={`workbook-workbook-table-TableRow-5-${row.row_number}`} className="workbook-workbook-table-TableRow-5" key={row.row_number}>
                <TableCell data-testid="workbook-workbook-table-TableCell-4" id={`workbook-workbook-table-TableCell-4-${row.row_number}`} className="whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground">
                  {formatCount(row.row_number)}
                </TableCell>
                {columns.map((column) => {
                  const text = formatCellValue(row.values[column.key] ?? null);

                  return (
                    <TableCell data-testid="workbook-workbook-table-TableCell-5" id={`workbook-workbook-table-TableCell-5-${column.key}`}
                      key={column.key}
                      className="max-w-[280px] whitespace-nowrap"
                      title={text}
                    >
                      {text}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
        </TableBody>
      </Table>

      {!loading && detail && (
        <div id="workbook-workbook-table-div-2" data-testid="workbook-workbook-table-div-2" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p id="workbook-workbook-table-p-1" data-testid="workbook-workbook-table-p-1" className="text-xs text-muted-foreground">
            หน้า {formatCount(detail.page)} จาก {formatCount(totalPages)}
            {detail.total > 0 && (
              <>
                {" • "}
                แสดงแถว {formatCount(rangeStart)}-{formatCount(rangeEnd)}
              </>
            )}
            {" • "}
            ทั้งหมด {formatCount(detail.total)} แถว
          </p>

          <div id="workbook-workbook-table-div-3" data-testid="workbook-workbook-table-div-3" className="flex flex-wrap items-center gap-2">
            <Select
              value={String(limit)}
              onValueChange={(value) => onLimitChange(Number(value))}
            >
              <SelectTrigger data-testid="workbook-workbook-table-SelectTrigger-1" id="workbook-workbook-table-SelectTrigger-1" className="h-8 w-[130px]" aria-label="จำนวนแถวต่อหน้า">
                <SelectValue data-testid="workbook-workbook-table-SelectValue-1" id="workbook-workbook-table-SelectValue-1" className="workbook-workbook-table-SelectValue-1" />
              </SelectTrigger>
              <SelectContent data-testid="workbook-workbook-table-SelectContent-1" id="workbook-workbook-table-SelectContent-1" className="workbook-workbook-table-SelectContent-1">
                {PAGE_SIZES.map((size) => (
                  <SelectItem data-testid="workbook-workbook-table-SelectItem-1" id={`workbook-workbook-table-SelectItem-1-${size}`} className="workbook-workbook-table-SelectItem-1" key={size} value={size}>
                    {size} แถว/หน้า
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button data-testid="workbook-workbook-table-Button-1" id="workbook-workbook-table-Button-1" className="workbook-workbook-table-Button-1"
              variant="outline"
              size="sm"
              onClick={() => onPageChange(detail.page - 1)}
              disabled={detail.page <= 1}
            >
              <RiArrowLeftSLine data-testid="workbook-workbook-table-RiArrowLeftSLine-1" id="workbook-workbook-table-RiArrowLeftSLine-1" className="h-4 w-4" />
              ก่อนหน้า
            </Button>
            <Button data-testid="workbook-workbook-table-Button-2" id="workbook-workbook-table-Button-2" className="workbook-workbook-table-Button-2"
              variant="outline"
              size="sm"
              onClick={() => onPageChange(detail.page + 1)}
              disabled={detail.page >= totalPages}
            >
              ถัดไป
              <RiArrowRightSLine data-testid="workbook-workbook-table-RiArrowRightSLine-1" id="workbook-workbook-table-RiArrowRightSLine-1" className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}