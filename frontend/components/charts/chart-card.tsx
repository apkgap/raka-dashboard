"use client";

import { useRef, useState, type ReactNode } from "react";
import { RiArrowDownSLine, RiDownload2Line, RiTableLine } from "@remixicon/react";

import { exportElementChartPNG } from "@/lib/chart-export";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * One card per question. The card owns the title, the description, the caveat,
 * the empty state and the `<details>` table of the underlying values, so a chart
 * file only has to draw the picture (docs/chart-kit.md).
 */
export type ChartTable = {
  columns: string[];
  rows: (string | number)[][];
};

export type ChartCardProps = {
  title: string;
  description?: ReactNode;
  caveat?: ReactNode;
  /** When set, the chart area is replaced by this short message. */
  empty?: string;
  table?: ChartTable;
  headerExtra?: ReactNode;
  className?: string;
  children?: ReactNode;
};

export function ChartEmpty({ message }: { message: string }) {
  return (
    <div id="charts-chart-card-div-1" data-testid="charts-chart-card-div-1"
      className="flex h-[200px] items-center justify-center rounded-md border border-dashed px-4 text-center text-sm text-muted-foreground"
      role="status"
    >
      {message}
    </div>
  );
}

export function ChartCaveat({ children }: { children: ReactNode }) {
  return (
    <p id="charts-chart-card-p-1" data-testid="charts-chart-card-p-1" className="mt-3 rounded-md border border-dashed border-border px-2 py-1.5 text-xs leading-relaxed text-muted-foreground">
      {children}
    </p>
  );
}

/** Collapsible accordion copy of the numbers, so a chart is never the only source. */
export function ChartDataTable({ table }: { table: ChartTable }) {
  const [open, setOpen] = useState(false);

  if (table.rows.length === 0) {
    return null;
  }

  return (
    <div
      id="charts-chart-card-details-1"
      data-testid="charts-chart-card-details-1"
      className="mt-3 overflow-hidden rounded-lg border border-border bg-muted/20"
    >
      <button
        id="charts-chart-card-summary-1"
        data-testid="charts-chart-card-summary-1"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          "flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-medium transition-colors",
          "hover:bg-muted/60 active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          open ? "bg-muted/50 text-foreground" : "text-muted-foreground",
        )}
      >
        <span data-testid="charts-chart-card-span-1" id="charts-chart-card-span-1" className="flex min-w-0 items-center gap-2">
          <RiTableLine data-testid="charts-chart-card-RiTableLine-1" id="charts-chart-card-RiTableLine-1" className="size-3.5 shrink-0" />
          <span data-testid="charts-chart-card-span-2" id="charts-chart-card-span-2" className="truncate">ตารางข้อมูล</span>
          <Badge data-testid="charts-chart-card-Badge-1" id="charts-chart-card-Badge-1" variant="secondary" className="px-1.5 py-0 text-[10px] font-medium tabular-nums">
            {table.rows.length} แถว
          </Badge>
        </span>
        <span data-testid="charts-chart-card-span-3" id="charts-chart-card-span-3" className="flex shrink-0 items-center gap-1 text-[11px] font-normal text-muted-foreground">
          {open ? "ซ่อน" : "ดูข้อมูล"}
          <RiArrowDownSLine data-testid="charts-chart-card-RiArrowDownSLine-1" id="charts-chart-card-RiArrowDownSLine-1"
            className={cn(
              "size-4 shrink-0 transition-transform duration-200",
              open && "rotate-180",
            )}
          />
        </span>
      </button>

      {open && (
        <div
          id="charts-chart-card-div-2"
          data-testid="charts-chart-card-div-2"
          className="max-h-72 overflow-auto border-t border-border bg-background px-3 py-2 text-xs"
        >
          <table
            id="charts-chart-card-table-1"
            data-testid="charts-chart-card-table-1"
            className="w-full min-w-[280px] border-collapse text-left"
          >
            <thead
              id="charts-chart-card-thead-1"
              className="charts-chart-card-thead-1"
              data-testid="charts-chart-card-thead-1"
            >
              <tr
                id="charts-chart-card-tr-1"
                className="charts-chart-card-tr-1"
                data-testid="charts-chart-card-tr-1"
              >
                {table.columns.map((column) => (
                  <th
                    id={`charts-chart-card-th-1-${column}`}
                    data-testid="charts-chart-card-th-1"
                    key={column}
                    scope="col"
                    className="whitespace-nowrap border-b border-border pb-1.5 pr-2 font-medium text-muted-foreground"
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody
              id="charts-chart-card-tbody-1"
              className="charts-chart-card-tbody-1"
              data-testid="charts-chart-card-tbody-1"
            >
              {table.rows.map((row, rowIndex) => (
                <tr
                  id={`charts-chart-card-tr-2-${rowIndex}`}
                  className="charts-chart-card-tr-2"
                  data-testid="charts-chart-card-tr-2"
                  key={rowIndex}
                >
                  {row.map((cell, cellIndex) => (
                    <td
                      id={`charts-chart-card-td-1-${cellIndex}`}
                      data-testid="charts-chart-card-td-1"
                      key={cellIndex}
                      className={cn(
                        "whitespace-nowrap border-b border-border/40 py-1.5 pr-2 last:border-b-0",
                        cellIndex === 0 ? "text-left" : "text-right tabular-nums",
                      )}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function ChartCard({
  title,
  description,
  caveat,
  empty,
  table,
  headerExtra,
  className,
  children,
}: ChartCardProps) {
  const isEmpty = typeof empty === "string" && empty.length > 0;
  const chartWrapRef = useRef<HTMLDivElement | null>(null);
  const [exporting, setExporting] = useState(false);

  async function handleExportPng() {
    if (exporting || isEmpty) return;
    setExporting(true);
    try {
      await exportElementChartPNG(chartWrapRef.current, title);
    } finally {
      setExporting(false);
    }
  }

  return (
    <Card data-testid="charts-chart-card-Card-1" id="charts-chart-card-Card-1" className={cn("flex min-w-0 flex-col overflow-hidden", className)}>
      <CardHeader data-testid="charts-chart-card-CardHeader-1" id="charts-chart-card-CardHeader-1" className="charts-chart-card-CardHeader-1">
        <div id="charts-chart-card-div-3" data-testid="charts-chart-card-div-3" className="flex flex-wrap items-start justify-between gap-2">
          <div id="charts-chart-card-div-4" data-testid="charts-chart-card-div-4" className="min-w-0 flex-1 space-y-1">
            <CardTitle data-testid="charts-chart-card-CardTitle-1" id="charts-chart-card-CardTitle-1" className="text-base font-semibold">{title}</CardTitle>
            {description ? (
              <CardDescription data-testid="charts-chart-card-CardDescription-1" id="charts-chart-card-CardDescription-1" className="charts-chart-card-CardDescription-1">{description}</CardDescription>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {headerExtra}
            {!isEmpty ? (
              <button
                type="button"
                onClick={handleExportPng}
                disabled={exporting}
                title="บันทึกรูปกราฟ (PNG)"
                aria-label={`บันทึกรูปกราฟ ${title} เป็น PNG`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
              >
                <RiDownload2Line className="h-3.5 w-3.5" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>
      </CardHeader>
      <CardContent data-testid="charts-chart-card-CardContent-1" id="charts-chart-card-CardContent-1" className="min-w-0 flex-1">
        {isEmpty ? (
          <ChartEmpty message={empty} />
        ) : (
          <div ref={chartWrapRef} className="min-w-0 bg-card">
            {children}
          </div>
        )}
        {caveat ? <ChartCaveat>{caveat}</ChartCaveat> : null}
        {table ? <ChartDataTable table={table} /> : null}
      </CardContent>
    </Card>
  );
}