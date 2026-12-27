"use client";

import type { ReactNode } from "react";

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

/** The `<details>` copy of the numbers, so a chart is never the only source. */
export function ChartDataTable({ table }: { table: ChartTable }) {
  if (table.rows.length === 0) {
    return null;
  }
  return (
    <details id="charts-chart-card-details-1" data-testid="charts-chart-card-details-1" className="mt-3 rounded-md border border-border bg-muted/20 px-2 py-1.5 text-xs">
      <summary id="charts-chart-card-summary-1" data-testid="charts-chart-card-summary-1" className="cursor-pointer select-none font-medium text-muted-foreground">
        ตารางข้อมูล ({table.rows.length} แถว)
      </summary>
      <div id="charts-chart-card-div-2" data-testid="charts-chart-card-div-2" className="mt-2 max-h-72 overflow-auto">
        <table id="charts-chart-card-table-1" data-testid="charts-chart-card-table-1" className="w-full min-w-[280px] border-collapse text-left">
          <thead id="charts-chart-card-thead-1" className="charts-chart-card-thead-1" data-testid="charts-chart-card-thead-1">
            <tr id="charts-chart-card-tr-1" className="charts-chart-card-tr-1" data-testid="charts-chart-card-tr-1">
              {table.columns.map((column) => (
                <th id={`charts-chart-card-th-1-${column}`} data-testid="charts-chart-card-th-1"
                  key={column}
                  scope="col"
                  className="whitespace-nowrap border-b border-border pb-1 pr-2 font-medium text-muted-foreground"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody id="charts-chart-card-tbody-1" className="charts-chart-card-tbody-1" data-testid="charts-chart-card-tbody-1">
            {table.rows.map((row, rowIndex) => (
              <tr id={`charts-chart-card-tr-2-${rowIndex}`} className="charts-chart-card-tr-2" data-testid="charts-chart-card-tr-2" key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td id={`charts-chart-card-td-1-${cellIndex}`} data-testid="charts-chart-card-td-1"
                    key={cellIndex}
                    className={cn(
                      "whitespace-nowrap border-b border-border/40 py-1 pr-2",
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
    </details>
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

  return (
    <Card data-testid="charts-chart-card-Card-1" id="charts-chart-card-Card-1" className={cn("flex min-w-0 flex-col overflow-hidden", className)}>
      <CardHeader data-testid="charts-chart-card-CardHeader-1" id="charts-chart-card-CardHeader-1" className="charts-chart-card-CardHeader-1">
        <div id="charts-chart-card-div-3" data-testid="charts-chart-card-div-3" className="flex flex-wrap items-start justify-between gap-2">
          <div id="charts-chart-card-div-4" data-testid="charts-chart-card-div-4" className="min-w-0 space-y-1">
            <CardTitle data-testid="charts-chart-card-CardTitle-1" id="charts-chart-card-CardTitle-1" className="text-base font-semibold">{title}</CardTitle>
            {description ? (
              <CardDescription data-testid="charts-chart-card-CardDescription-1" id="charts-chart-card-CardDescription-1" className="charts-chart-card-CardDescription-1">{description}</CardDescription>
            ) : null}
          </div>
          {headerExtra}
        </div>
      </CardHeader>
      <CardContent data-testid="charts-chart-card-CardContent-1" id="charts-chart-card-CardContent-1" className="min-w-0 flex-1">
        {isEmpty ? <ChartEmpty message={empty} /> : children}
        {caveat ? <ChartCaveat>{caveat}</ChartCaveat> : null}
        {table ? <ChartDataTable table={table} /> : null}
      </CardContent>
    </Card>
  );
}