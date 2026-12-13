"use client";

import { useMemo } from "react";

import { ChartCard, type ChartTable } from "@/components/charts/chart-card";
import {
  HEAT_STEPS,
  type ValueKind,
  a11yProps,
  formatValue,
  heatCellStyle,
  heatLevel,
} from "@/components/charts/theme";
import { cn } from "@/lib/utils";

export type HeatCell = {
  row: string;
  col: string;
  value: number;
  /** Extra context for the tooltip, e.g. the calendar date of a cell. */
  note?: string;
  /** Short text drawn inside the cell, e.g. the order count of a matrix cell. */
  text?: string;
};

export type HeatKey = {
  key: string;
  label: string;
};

export type GridHeatmapProps = {
  title: string;
  description?: string;
  caveat?: string;
  rows: HeatKey[];
  cols: HeatKey[];
  cells: HeatCell[];
  valueKind?: ValueKind;
  rowWidth?: number;
  showColLabels?: boolean;
  cellClassName?: string;
  emptyMessage?: string;
};

function HeatLegend({ valueKind }: { valueKind: ValueKind }) {
  return (
    <div id="charts-heatmap-div-1" data-testid="charts-heatmap-div-1" className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span id="charts-heatmap-span-1" className="charts-heatmap-span-1" data-testid="charts-heatmap-span-1">น้อย</span>
      {HEAT_STEPS.map((depth, index) => (
        <span id={`charts-heatmap-span-2-${depth}`} data-testid="charts-heatmap-span-2"
          key={depth}
          aria-hidden
          className="h-3 w-3 rounded-[3px] border border-black/5"
          style={heatCellStyle(index + 1)}
        />
      ))}
      <span id="charts-heatmap-span-3" className="charts-heatmap-span-3" data-testid="charts-heatmap-span-3">มาก</span>
      <span id="charts-heatmap-span-4" data-testid="charts-heatmap-span-4" className="sr-only">
        ระดับสี 5 ระดับของ {valueKind === "baht" ? "รายได้" : "จำนวน"}
      </span>
    </div>
  );
}

/**
 * Form #7 — heatmap. Density over two dimensions (weekday × hour, condition ×
 * month). Always draws the five-level legend and gives every cell its real
 * number through the title attribute and aria-label.
 */
export function GridHeatmap({
  title,
  description,
  caveat,
  rows,
  cols,
  cells,
  valueKind = "count",
  rowWidth = 88,
  showColLabels = true,
  cellClassName,
  emptyMessage = "ยังไม่มีข้อมูลพอสำหรับ heatmap",
}: GridHeatmapProps) {
  const { index, max, total } = useMemo(() => {
    const map = new Map<string, HeatCell>();
    let peak = 0;
    let sum = 0;
    for (const cell of cells) {
      const key = `${cell.row}|${cell.col}`;
      const existing = map.get(key);
      const value = (existing?.value ?? 0) + cell.value;
      map.set(key, { ...cell, value });
      peak = Math.max(peak, value);
      sum += cell.value;
    }
    return { index: map, max: peak, total: sum };
  }, [cells]);

  const table = useMemo<ChartTable>(
    () => ({
      columns: ["แถว", "คอลัมน์", "ค่า"],
      rows: cells
        .filter((cell) => cell.value !== 0)
        .map((cell) => [
          rows.find((row) => row.key === cell.row)?.label ?? cell.row,
          cols.find((col) => col.key === cell.col)?.label ?? cell.col,
          formatValue(valueKind, cell.value),
        ]),
    }),
    [cells, cols, rows, valueKind],
  );

  const busiest = useMemo(() => {
    let best: HeatCell | null = null;
    for (const cell of index.values()) {
      if (best === null || cell.value > best.value) {
        best = cell;
      }
    }
    return best;
  }, [index]);

  const ariaLabel =
    busiest === null || max === 0
      ? `${title}: ยังไม่มีข้อมูล`
      : `${title}: ${rows.length} แถว ${cols.length} คอลัมน์ รวม ${formatValue(
          valueKind,
          total,
        )} สูงสุดที่ ${rows.find((row) => row.key === busiest.row)?.label ?? busiest.row} · ${
          cols.find((col) => col.key === busiest.col)?.label ?? busiest.col
        } ${formatValue(valueKind, busiest.value)}`;

  const hasData = max > 0;

  return (
    <ChartCard
      title={title}
      description={description}
      caveat={caveat}
      empty={hasData ? undefined : emptyMessage}
      table={hasData ? table : undefined}
      headerExtra={<HeatLegend valueKind={valueKind} />}
    >
      {hasData ? (
        <div id="charts-heatmap-div-2" data-testid="charts-heatmap-div-2" className="overflow-x-auto pb-1" {...a11yProps(ariaLabel)}>
          <div id="charts-heatmap-div-3" data-testid="charts-heatmap-div-3"
            className="grid gap-0.5 text-xs text-muted-foreground"
            style={{
              gridTemplateColumns: `${rowWidth}px repeat(${cols.length}, minmax(8px, 1fr))`,
            }}
          >
            {showColLabels ? (
              <>
                <span id="charts-heatmap-span-5" className="charts-heatmap-span-5" data-testid="charts-heatmap-span-5" aria-hidden />
                {cols.map((col) => (
                  <span id={`charts-heatmap-span-6-${col.key}`} data-testid="charts-heatmap-span-6" key={col.key} className="truncate text-center">
                    {col.label}
                  </span>
                ))}
              </>
            ) : null}
            {rows.map((row) => (
              <div id={`charts-heatmap-div-4-${row.key}`} data-testid="charts-heatmap-div-4" key={row.key} className="contents">
                <span id={`charts-heatmap-span-7-${row.key}`} data-testid="charts-heatmap-span-7" className="truncate pr-1 leading-4">{row.label}</span>
                {cols.map((col) => {
                  const cell = index.get(`${row.key}|${col.key}`);
                  const level = heatLevel(cell?.value ?? 0, max);
                  const titleText =
                    cell === undefined
                      ? `${row.label} · ${col.label}: ไม่มีข้อมูล`
                      : `${cell.note ?? `${row.label} · ${col.label}`} · ${formatValue(
                          valueKind,
                          cell.value,
                        )}`;
                  return (
                    <div id={`charts-heatmap-div-5-${col.key}`} data-testid="charts-heatmap-div-5"
                      key={col.key}
                      className={cn(
                        "flex h-4 items-center justify-center rounded-[2px] border border-black/5",
                        cellClassName,
                      )}
                      style={heatCellStyle(level)}
                      title={titleText}
                      aria-label={titleText}
                    >
                      {cell?.text ? (
                        <span id={`charts-heatmap-span-8-${col.key}`} data-testid="charts-heatmap-span-8" className="text-xs leading-none text-foreground/80">
                          {cell.text}
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </ChartCard>
  );
}