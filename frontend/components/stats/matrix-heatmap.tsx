"use client";

import { useMemo } from "react";

import { GridHeatmap, type HeatCell, type HeatKey } from "@/components/charts/heatmap";
import { formatCount, formatMonth } from "@/lib/format";
import type { MatrixCell, MatrixReport } from "@/types/analytics";

export type MatrixMetric = "orders" | "revenue";

/** "ก.พ. 2569" → "ก.พ." so eleven month columns still fit on one card. */
function monthTick(key: string): string {
  return formatMonth(key).replace(/\s*\d{4}$/, "");
}

/** The one number a cell carries, so every page reads the same slice. */
function cellValue(cell: MatrixCell, metric: MatrixMetric): number {
  return metric === "revenue" ? cell.revenue_satang : cell.orders_count;
}

/**
 * `/reports/matrix` drawn as the kit's heatmap: rows are the dimension the page
 * is about, columns are months, and the card states both axes in words so a
 * reader never has to guess what a dark square means.
 */
export function MatrixMonthHeatmap({
  title,
  description,
  caveat,
  matrix,
  metric = "orders",
  labelOf,
  emptyMessage,
}: {
  title: string;
  description?: string;
  caveat?: string;
  matrix: MatrixReport;
  metric?: MatrixMetric;
  /** Turn an API row key into the Thai the screen shows. */
  labelOf?: (row: HeatKey) => string;
  emptyMessage?: string;
}) {
  const rows = useMemo<HeatKey[]>(
    () =>
      matrix.rows.map((row) => ({
        key: row.key,
        label: labelOf ? labelOf(row) : row.label,
      })),
    [labelOf, matrix.rows],
  );

  const cols = useMemo<HeatKey[]>(
    () => matrix.cols.map((col) => ({ key: col.key, label: monthTick(col.key) })),
    [matrix.cols],
  );

  const cells = useMemo<HeatCell[]>(() => {
    const rowLabels = new Map(rows.map((row) => [row.key, row.label]));
    const colLabels = new Map(cols.map((col) => [col.key, col.label]));
    return matrix.cells.map((cell) => ({
      row: cell.row,
      col: cell.col,
      value: cellValue(cell, metric),
      note: `${rowLabels.get(cell.row) ?? cell.row} · ${colLabels.get(cell.col) ?? cell.col} · ${formatCount(
        cell.orders_count,
      )} ออเดอร์`,
      text:
        metric === "orders" && cell.orders_count > 0
          ? String(cell.orders_count)
          : undefined,
    }));
  }, [cols, matrix.cells, metric, rows]);

  return (
    <GridHeatmap
      title={title}
      description={description}
      caveat={caveat}
      rows={rows}
      cols={cols}
      cells={cells}
      valueKind={metric === "revenue" ? "baht" : "count"}
      rowWidth={112}
      cellClassName="h-5"
      emptyMessage={emptyMessage}
    />
  );
}

/**
 * The same matrix read as one bar per row: the form the picker falls back to
 * when a reader wants to compare totals instead of months.
 */
export function matrixRowTotals(
  matrix: MatrixReport,
  metric: MatrixMetric,
  labelOf?: (row: HeatKey) => string,
): { label: string; value: number }[] {
  const totals = new Map<string, number>();
  for (const cell of matrix.cells) {
    totals.set(cell.row, (totals.get(cell.row) ?? 0) + cellValue(cell, metric));
  }
  return matrix.rows
    .map((row) => ({
      label: labelOf ? labelOf(row) : row.label,
      value: totals.get(row.key) ?? 0,
    }))
    .filter((row) => row.value > 0)
    .sort((left, right) => right.value - left.value);
}