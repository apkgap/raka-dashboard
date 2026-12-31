"use client";

import { useMemo, useState, type ReactNode } from "react";
import { RiCalendarLine } from "@remixicon/react";

import {
  ChartCaveat,
  ChartEmpty,
} from "@/components/charts/chart-card";
import {
  ChartPicker,
  type ChartPickerOption,
} from "@/components/charts/chart-picker";
import {
  heatCellStyle,
  heatLevel,
} from "@/components/charts/theme";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
import { cn } from "@/lib/utils";
import { formatCount, formatMonth, formatShortDate, formatTHB } from "@/lib/format";

/**
 * The one heatmap card of the app (docs/chart-kit.md → "HeatmapCard").
 *
 * Header + metric switch + grain switch + a KPI strip + the grid + the legend,
 * all in one card. Every heatmap in the reports tabs is drawn by this file; a
 * page never draws its own grid.
 */
export type HeatmapMetric = "orders" | "revenue" | "profit";

/** What the grid is: the three time layouts, or an explicit two-dimension grid. */
export type HeatmapLayout = "day" | "month" | "year" | "matrix";

/** One period of data. The key is an ISO date, "YYYY-MM" or "YYYY". */
export type HeatmapBuyer = { name: string; orders_count: number };

export type HeatmapPeriod = {
  key: string;
  orders_count: number;
  revenue_satang: number;
  profit_satang?: number;
  units_sold?: number;
  /** Who bought that day, busiest first (day grain only). */
  customers?: HeatmapBuyer[];
};

/** A grid that is not a calendar (weekday × hour) is handed over as-is. */
export type HeatmapMatrix = {
  rows: { key: string; label: string }[];
  cols: { key: string; label: string }[];
  cells: {
    row: string;
    col: string;
    orders_count: number;
    revenue_satang: number;
    profit_satang?: number;
    label?: string;
    from?: string;
    to?: string;
    weekday?: number;
  }[];
};

export type HeatmapCellSelection = {
  key: string;
  label: string;
  from: string;
  to: string;
  orders: number;
  revenue: number;
  profit?: number;
  weekFrom?: string;
  weekTo?: string;
  weekday?: number;
  channel?: string;
  priceGrade?: string;
  talkGrade?: string;
  query?: string;
};

export type HeatmapCardProps = {
  title: string;
  /** One line that says what a cell's value is. */
  description: string;
  icon?: ReactNode;
  /** Finest data available. Coarser layouts are aggregated from it. */
  periods?: HeatmapPeriod[];
  /** The grain of `periods` (default "day": keys are ISO dates). */
  periodGrain?: "day" | "month" | "year";
  /** Used instead of `periods` when `layout` is "matrix". */
  matrix?: HeatmapMatrix;
  /** Overrides the layout that the selected grain would pick. */
  layout?: HeatmapLayout;
  /** Metric switch chips; the card owns which one is active. */
  metricOptions?: ChartPickerOption[];
  defaultMetric?: HeatmapMetric;
  /** Grain switch chips. An empty list hides the switch. */
  grainOptions?: ChartPickerOption[];
  /** The active grain chip (controlled). Omit to let the card remember it. */
  grain?: string;
  onGrainChange?: (grain: string) => void;
  /** "วัน" (default) or "เดือน": the noun used by the KPI labels. */
  periodNoun?: string;
  /** Days outside this window are drawn as empty cells (day layout). */
  range?: { from?: string; to?: string };
  /** Show only the active range (or last 34 days) instead of a full Jan–Dec year. */
  compactDayWindow?: boolean;
  /** Called when a user clicks a cell that has data and a date range. */
  onCellClick?: (cell: HeatmapCellSelection) => void;
  /** Render without the outer Card border/header when nested inside another Card. */
  embedded?: boolean;
  emptyMessage?: string;
  caveat?: string;
};

const WEEKDAY_LABELS = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];
const MONTH_LABELS = [
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];

const DEFAULT_METRIC: ChartPickerOption[] = [
  { id: "orders", label: "ออเดอร์" },
  { id: "revenue", label: "รายได้" },
];

const DEFAULT_GRAINS: ChartPickerOption[] = [
  { id: "day", label: "รายวัน" },
  { id: "month", label: "รายเดือน" },
  { id: "year", label: "รายปี" },
];

type GridCell = {
  row: string;
  col: string;
  orders: number;
  revenue: number;
  profit?: number;
  /** Human label for the tooltip and the "highest" KPI. */
  label: string;
  hasData: boolean;
  inRange: boolean;
  from?: string;
  to?: string;
  weekFrom?: string;
  weekTo?: string;
  weekday?: number;
};

type Grid = {
  rows: { key: string; label: string }[];
  cols: { key: string; label: string; month?: string }[];
  cells: GridCell[];
};

const EMPTY_GRID: Grid = { rows: [], cols: [], cells: [] };

function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function parseDate(key: string): Date {
  return new Date(`${key}T00:00:00`);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function mondayOf(date: Date): Date {
  return addDays(date, -((date.getDay() + 6) % 7));
}

function isIsoDate(value: string | undefined): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** Aggregate the finest periods up to the requested layout. */
function aggregatePeriods(
  periods: HeatmapPeriod[],
  from: "day" | "month",
  to: "month" | "year",
): HeatmapPeriod[] {
  const size = from === "day" && to === "month" ? 7 : from === "day" ? 4 : 4;
  const merged = new Map<string, HeatmapPeriod>();
  for (const period of periods) {
    const key = period.key.slice(0, size);
    const current = merged.get(key) ?? {
      key,
      orders_count: 0,
      revenue_satang: 0,
    };
    current.orders_count += period.orders_count;
    current.revenue_satang += period.revenue_satang;
    if (typeof period.profit_satang === "number") {
      current.profit_satang = (current.profit_satang ?? 0) + period.profit_satang;
    }
    merged.set(key, current);
  }
  return [...merged.values()];
}

function buildDayGrid(
  periods: HeatmapPeriod[],
  range?: { from?: string; to?: string },
  compactDayWindow = false,
): Grid {
  const byDate = new Map(periods.map((period) => [period.key, period]));
  const keys = [...byDate.keys()].sort();
  const from = isIsoDate(range?.from) ? range.from : keys[0];
  const to = isIsoDate(range?.to) ? range.to : keys[keys.length - 1];
  if (!from || !to) {
    return EMPTY_GRID;
  }

  let calendarFrom: string;
  let calendarTo: string;
  if (compactDayWindow) {
    const endDate = parseDate(to);
    const startDate = isIsoDate(range?.from) ? parseDate(range.from) : addDays(endDate, -33);
    calendarFrom = isoDate(startDate);
    calendarTo = isoDate(endDate);
  } else {
    // A calendar year is the unit people read: always start at January 1 of the
    // first year in the window and stop at December 31 of the last, so the axis
    // cannot begin in the previous December or end in the next one.
    const firstYear = parseDate(from).getFullYear();
    const lastYear = parseDate(to).getFullYear();
    calendarFrom = `${firstYear}-01-01`;
    calendarTo = `${lastYear}-12-31`;
  }

  const start = mondayOf(parseDate(calendarFrom));
  const lastDay = parseDate(calendarTo);
  const end = addDays(lastDay, 6 - ((lastDay.getDay() + 6) % 7));

  const cols: Grid["cols"] = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    // The label belongs to the month of the first calendar day in that column,
    // so a week that straddles a month boundary is not labelled twice.
    const firstInCalendar = cursor < parseDate(calendarFrom) ? parseDate(calendarFrom) : cursor;
    const month = MONTH_LABELS[firstInCalendar.getMonth()];
    const previous = cols[cols.length - 1];
    cols.push({
      key: isoDate(cursor),
      label: previous?.month === month ? "" : month,
      month,
    });
    cursor.setDate(cursor.getDate() + 7);
  }

  const rows = WEEKDAY_LABELS.map((label, index) => ({
    key: String(index),
    label,
  }));

  const cells: GridCell[] = [];
  for (const col of cols) {
    const weekStart = parseDate(col.key);
    const weekFrom = isoDate(weekStart);
    const weekTo = isoDate(addDays(weekStart, 6));
    for (let weekday = 0; weekday < 7; weekday += 1) {
      const key = isoDate(addDays(weekStart, weekday));
      const period = byDate.get(key);
      cells.push({
        row: String(weekday),
        col: col.key,
        orders: period?.orders_count ?? 0,
        revenue: period?.revenue_satang ?? 0,
        profit: period?.profit_satang,
        label: formatShortDate(key),
        hasData: period !== undefined,
        inRange: key >= calendarFrom && key <= calendarTo,
        from: key,
        to: key,
        weekFrom,
        weekTo,
      });
    }
  }

  return { rows, cols, cells };
}

function buildMonthGrid(periods: HeatmapPeriod[]): Grid {
  const byMonth = new Map(
    periods.map((period) => [period.key.slice(0, 7), period]),
  );
  const years = [...new Set([...byMonth.keys()].map((key) => key.slice(0, 4)))].sort();
  if (years.length === 0) {
    return EMPTY_GRID;
  }

  const rows = years.map((year) => ({ key: year, label: year }));
  const cols = MONTH_LABELS.map((label, index) => ({
    key: String(index + 1).padStart(2, "0"),
    label,
  }));

  const cells: GridCell[] = [];
  for (const year of years) {
    for (const col of cols) {
      const key = `${year}-${col.key}`;
      const period = byMonth.get(key);
      const lastDay = new Date(Number(year), Number(col.key), 0).getDate();
      cells.push({
        row: year,
        col: col.key,
        orders: period?.orders_count ?? 0,
        revenue: period?.revenue_satang ?? 0,
        profit: period?.profit_satang,
        label: formatMonth(key),
        hasData: period !== undefined,
        inRange: true,
        from: `${key}-01`,
        to: `${key}-${String(lastDay).padStart(2, "0")}`,
      });
    }
  }

  return { rows, cols, cells };
}

function buildYearGrid(periods: HeatmapPeriod[]): Grid {
  const byYear = new Map(
    periods.map((period) => [period.key.slice(0, 4), period]),
  );
  const years = [...byYear.keys()].sort();
  if (years.length === 0) {
    return EMPTY_GRID;
  }

  return {
    rows: [{ key: "year", label: "รายปี" }],
    cols: years.map((year) => ({ key: year, label: year })),
    cells: years.map((year) => {
      const period = byYear.get(year);
      return {
        row: "year",
        col: year,
        orders: period?.orders_count ?? 0,
        revenue: period?.revenue_satang ?? 0,
        profit: period?.profit_satang,
        label: year,
        hasData: period !== undefined,
        inRange: true,
        from: `${year}-01-01`,
        to: `${year}-12-31`,
      };
    }),
  };
}

function buildMatrixGrid(matrix: HeatmapMatrix | undefined): Grid {
  if (!matrix || matrix.rows.length === 0 || matrix.cols.length === 0) {
    return EMPTY_GRID;
  }

  const byCell = new Map(
    matrix.cells.map((cell) => [`${cell.row}|${cell.col}`, cell]),
  );

  const cells: GridCell[] = [];
  for (const row of matrix.rows) {
    for (const col of matrix.cols) {
      const cell = byCell.get(`${row.key}|${col.key}`);
      cells.push({
        row: row.key,
        col: col.key,
        orders: cell?.orders_count ?? 0,
        revenue: cell?.revenue_satang ?? 0,
        profit: cell?.profit_satang,
        label: cell?.label ?? `${row.label} ${col.label}`,
        hasData: cell !== undefined,
        inRange: true,
        from: cell?.from,
        to: cell?.to,
        weekday: cell?.weekday,
      });
    }
  }

  return { rows: matrix.rows, cols: matrix.cols, cells };
}

function layoutForGrain(grain: string): HeatmapLayout {
  if (grain === "day" || grain === "month" || grain === "year") {
    return grain;
  }
  return "matrix";
}

function metricValue(cell: GridCell, metric: HeatmapMetric): number {
  if (metric === "revenue") return cell.revenue;
  if (metric === "profit") return cell.profit ?? 0;
  return cell.orders;
}

function formatMetric(metric: HeatmapMetric, value: number): string {
  return metric === "revenue" || metric === "profit"
    ? formatTHB(value)
    : formatCount(value);
}

function formatCellCompact(metric: HeatmapMetric, value: number): string {
  if (value === 0) return "";
  if (metric === "revenue" || metric === "profit") {
    const absBaht = Math.abs(value) / 100;
    const sign = value < 0 ? "-" : "";
    if (absBaht >= 1000) return `${sign}${(absBaht / 1000).toFixed(1)}k`;
    return `${sign}${Math.round(absBaht).toLocaleString("en-US")}`;
  }
  return value > 0 ? formatCount(value) : "";
}

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div id="charts-heatmap-card-div-1" data-testid="charts-heatmap-card-div-1" className="rounded-md border px-2.5 py-1.5">
      <p id="charts-heatmap-card-p-1" data-testid="charts-heatmap-card-p-1" className="text-xs leading-tight text-muted-foreground">{label}</p>
      <p id="charts-heatmap-card-p-2" data-testid="charts-heatmap-card-p-2" className="truncate text-sm font-semibold tabular-nums">{value}</p>
    </div>
  );
}

export function HeatmapCard({
  title,
  description,
  icon,
  periods,
  periodGrain = "day",
  matrix,
  layout,
  metricOptions = DEFAULT_METRIC,
  defaultMetric = "orders",
  grainOptions = DEFAULT_GRAINS,
  grain,
  onGrainChange,
  periodNoun = "วัน",
  range,
  compactDayWindow = false,
  onCellClick,
  embedded = false,
  emptyMessage = "ยังไม่มีข้อมูลในช่วงนี้",
  caveat,
}: HeatmapCardProps) {
  const canSeeMargin = useCanSeeMargin();
  const [metric, setMetric] = useState<HeatmapMetric>(defaultMetric);
  const [innerGrain, setInnerGrain] = useState(
    grainOptions[0]?.id ?? grain ?? "day",
  );
  const [hovered, setHovered] = useState<{
    cell: GridCell;
    buyers: HeatmapBuyer[];
    x: number;
    y: number;
  } | null>(null);

  const showTooltip = (
    event: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>,
    cell: GridCell,
  ) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const clampedX = Math.max(120, Math.min(window.innerWidth - 120, rect.left + rect.width / 2));
    setHovered({
      cell,
      buyers: buyerIndex.get(cell.col)?.get(cell.row) ?? [],
      x: clampedX,
      y: rect.top,
    });
  };
  const hideTooltip = () => setHovered(null);

  const grainId = grain ?? innerGrain;
  const activeLayout = layout ?? layoutForGrain(grainId);

  const grid = useMemo<Grid>(() => {
    const source = periods ?? [];
    if (activeLayout === "matrix") {
      return buildMatrixGrid(matrix);
    }

    let scaled = source;
    if (periodGrain === "day" && activeLayout === "month") {
      scaled = aggregatePeriods(source, "day", "month");
    } else if (periodGrain === "day" && activeLayout === "year") {
      scaled = aggregatePeriods(
        aggregatePeriods(source, "day", "month"),
        "month",
        "year",
      );
    } else if (periodGrain === "month" && activeLayout === "year") {
      scaled = aggregatePeriods(source, "month", "year");
    }

    if (scaled.length === 0) {
      return EMPTY_GRID;
    }
    if (activeLayout === "day") {
      return buildDayGrid(scaled, range, compactDayWindow);
    }
    if (activeLayout === "month") {
      return buildMonthGrid(scaled);
    }
    return buildYearGrid(scaled);
  }, [activeLayout, compactDayWindow, matrix, periodGrain, periods, range]);

  // A calendar labels only the first week of each month, so the label has to
  // span the weeks it covers. Truncating it into a single 16px column is what
  // cut month names off.
  // day -> (row key) -> buyers, so a tooltip costs one lookup
  const buyerIndex = useMemo(() => {
    const byDay = new Map<string, HeatmapBuyer[]>();
    for (const period of periods ?? []) {
      if (period.customers?.length) {
        byDay.set(period.key, period.customers);
      }
    }
    const byCell = new Map<string, Map<string, HeatmapBuyer[]>>();
    if (byDay.size === 0 || activeLayout !== "day") {
      return byCell;
    }
    for (const col of grid.cols) {
      if (!isIsoDate(col.key)) {
        continue;
      }
      const weekStart = new Date(`${col.key}T00:00:00`);
      if (Number.isNaN(weekStart.getTime())) {
        continue;
      }
      for (let weekday = 0; weekday < 7; weekday += 1) {
        const day = new Date(weekStart);
        day.setDate(day.getDate() + weekday);
        const key = isoDate(day);
        const buyers = byDay.get(key);
        if (!buyers) {
          continue;
        }
        if (!byCell.has(col.key)) {
          byCell.set(col.key, new Map());
        }
        byCell.get(col.key)?.set(String(weekday), buyers);
      }
    }
    return byCell;
  }, [activeLayout, grid.cols, periods]);

  const cellIndex = useMemo(
    () => new Map(grid.cells.map((cell) => [`${cell.row}|${cell.col}`, cell])),
    [grid.cells],
  );

  const isWideMatrix = activeLayout === "matrix" && grid.cols.length > 20;
  const hasSparseMonthLabels =
    isWideMatrix && grid.cols.some((col) => !col.label);
  const colMinPx =
    activeLayout === "matrix"
      ? isWideMatrix
        ? 18
        : 72
      : 14;
  const maxRowLabelLen = useMemo(
    () => grid.rows.reduce((longest, row) => Math.max(longest, row.label.length), 0),
    [grid.rows],
  );
  const labelWidthPx =
    activeLayout === "matrix"
      ? maxRowLabelLen <= 6
        ? 48
        : 156
      : 56;
  const labelWidthCss =
    activeLayout === "matrix"
      ? maxRowLabelLen <= 6
        ? "3rem"
        : "9.75rem"
      : "3.5rem";

  const columnLabels = useMemo(() => {
    const nodes: ReactNode[] = [];
    if (isWideMatrix && !hasSparseMonthLabels) {
      // Skip labels so adjacent date ticks never collide or overlap.
      const step = Math.max(1, Math.ceil(44 / colMinPx));
      for (let index = 0; index < grid.cols.length; index += 1) {
        const col = grid.cols[index];
        const show = index % step === 0;
        if (!show || !col.label) {
          nodes.push(
            <span className="charts-heatmap-card-span-3"
              id={`charts-heatmap-card-span-3-${col.key}`}
              data-testid="charts-heatmap-card-span-3"
              key={col.key}
              aria-hidden
            />,
          );
          continue;
        }
        nodes.push(
          <span
            id={`charts-heatmap-card-span-3-${col.key}`}
            data-testid="charts-heatmap-card-span-3"
            key={col.key}
            className="overflow-visible whitespace-nowrap text-left text-[10px] leading-none text-muted-foreground"
            title={col.label}
          >
            {col.label}
          </span>,
        );
      }
      return nodes;
    }

    for (let index = 0; index < grid.cols.length; index += 1) {
      const col = grid.cols[index];
      if (!col.label) {
        continue;
      }
      let span = 1;
      while (
        index + span < grid.cols.length &&
        !grid.cols[index + span].label
      ) {
        span += 1;
      }
      nodes.push(
        <span id={`charts-heatmap-card-span-3-${col.key}`}
          data-testid="charts-heatmap-card-span-3"
          key={col.key}
          style={{ gridColumn: `span ${span}` }}
          className="truncate whitespace-nowrap text-left text-xs leading-none text-muted-foreground"
          title={col.label}
        >
          {col.label}
        </span>,
      );
    }
    return nodes;
  }, [colMinPx, grid.cols, hasSparseMonthLabels, isWideMatrix]);

  const showMatrixTotals = activeLayout === "matrix" && !isWideMatrix;
  const labelPlusColumns = showMatrixTotals
    ? `${labelWidthCss} repeat(${Math.max(grid.cols.length, 1)}, minmax(0, 1fr)) 4.5rem`
    : `${labelWidthCss} repeat(${Math.max(grid.cols.length, 1)}, minmax(${isWideMatrix ? `${colMinPx}px` : "0"}, 1fr))`;
  const cellHeightClass =
    activeLayout === "year"
      ? "h-7"
      : activeLayout === "month"
        ? "h-5"
        : activeLayout === "matrix"
          ? "h-8"
          : "h-4";

  const hasProfitData = useMemo(
    () =>
      canSeeMargin &&
      grid.cells.some((cell) => cell.hasData && typeof cell.profit === "number"),
    [canSeeMargin, grid.cells],
  );
  const resolvedMetricOptions = useMemo(() => {
    if (metricOptions !== DEFAULT_METRIC || !hasProfitData) {
      return metricOptions;
    }
    return [...DEFAULT_METRIC, { id: "profit", label: "กำไร" }];
  }, [hasProfitData, metricOptions]);
  const activeMetric: HeatmapMetric =
    metric === "profit" && !hasProfitData ? "orders" : metric;

  const stats = useMemo(() => {
    const filled = grid.cells.filter((cell) => cell.hasData);
    const total = filled.reduce(
      (sum, cell) => sum + metricValue(cell, activeMetric),
      0,
    );
    let peak: GridCell | null = null;
    for (const cell of filled) {
      if (
        peak === null ||
        metricValue(cell, activeMetric) > metricValue(peak, activeMetric)
      ) {
        peak = cell;
      }
    }
    return {
      total,
      filled: filled.length,
      average: filled.length > 0 ? total / filled.length : 0,
      peak,
    };
  }, [grid, activeMetric]);

  const max = useMemo(
    () =>
      grid.cells.reduce(
        (top, cell) =>
          cell.hasData ? Math.max(top, metricValue(cell, activeMetric)) : top,
        0,
      ),
    [grid, activeMetric],
  );

  const { rowTotals, colTotals, grandTotal, bestRowKey, bestColKey } = useMemo(() => {
    const rTotals = new Map<string, number>();
    const cTotals = new Map<string, number>();
    let total = 0;
    for (const cell of grid.cells) {
      if (!cell.hasData) continue;
      const val = metricValue(cell, activeMetric);
      rTotals.set(cell.row, (rTotals.get(cell.row) ?? 0) + val);
      cTotals.set(cell.col, (cTotals.get(cell.col) ?? 0) + val);
      total += val;
    }
    let bRow = "";
    let bRowVal = 0;
    rTotals.forEach((v, k) => {
      if (v > bRowVal) {
        bRowVal = v;
        bRow = k;
      }
    });
    let bCol = "";
    let bColVal = 0;
    cTotals.forEach((v, k) => {
      if (v > bColVal) {
        bColVal = v;
        bCol = k;
      }
    });
    return {
      rowTotals: rTotals,
      colTotals: cTotals,
      grandTotal: total,
      bestRowKey: bRow,
      bestColKey: bCol,
    };
  }, [grid.cells, activeMetric]);

  const cellTitle = (cell: GridCell) => {
    const profitPart =
      canSeeMargin && typeof cell.profit === "number"
        ? ` · กำไร ${formatTHB(cell.profit)}`
        : "";
    const base = `${cell.label} · ${formatCount(cell.orders)} ออเดอร์ · ${formatTHB(cell.revenue)}${profitPart}`;
    const buyers = buyerIndex.get(cell.col)?.get(cell.row);
    if (!buyers || buyers.length === 0) {
      return base;
    }
    const names = buyers.slice(0, 4).map((buyer) => buyer.name).join(", ");
    return `${base} · ผู้ซื้อ: ${names}${buyers.length > 4 ? " …" : ""}`;
  };

  const changeGrain = (id: string) => {
    setInnerGrain(id);
    onGrainChange?.(id);
  };

  const hasGrid = grid.rows.length > 0 && grid.cols.length > 0;
  const Outer = embedded ? "div" : Card;
  const Body = embedded ? "div" : CardContent;

  return (
    <Outer data-testid="charts-heatmap-card-Card-1" id="charts-heatmap-card-Card-1" className={embedded ? "space-y-3" : "flex flex-col"}>
      {!embedded && (
        <CardHeader data-testid="charts-heatmap-card-CardHeader-1" id="charts-heatmap-card-CardHeader-1" className="charts-heatmap-card-CardHeader-1">
          <div id="charts-heatmap-card-div-2" data-testid="charts-heatmap-card-div-2" className="flex flex-wrap items-start justify-between gap-3">
            <div id="charts-heatmap-card-div-3" data-testid="charts-heatmap-card-div-3" className="flex min-w-0 gap-2">
              <span id="charts-heatmap-card-span-1" data-testid="charts-heatmap-card-span-1" className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center self-start rounded-md border bg-muted/40 text-muted-foreground">
                {icon ?? <RiCalendarLine data-testid="charts-heatmap-card-RiCalendarLine-1" id="charts-heatmap-card-RiCalendarLine-1" className="h-4 w-4" />}
              </span>
              <div id="charts-heatmap-card-div-4" data-testid="charts-heatmap-card-div-4" className="min-w-0 space-y-1">
                <CardTitle data-testid="charts-heatmap-card-CardTitle-1" id="charts-heatmap-card-CardTitle-1" className="text-base font-semibold">{title}</CardTitle>
                <CardDescription data-testid="charts-heatmap-card-CardDescription-1" id="charts-heatmap-card-CardDescription-1" className="charts-heatmap-card-CardDescription-1">{description}</CardDescription>
              </div>
            </div>
            <div id="charts-heatmap-card-div-5" data-testid="charts-heatmap-card-div-5" className="flex w-full flex-col items-stretch gap-1.5 sm:w-auto sm:items-end">
              <ChartPicker
                options={resolvedMetricOptions}
                value={activeMetric}
                onChange={(id) =>
                  setMetric(
                    id === "revenue"
                      ? "revenue"
                      : id === "profit" && hasProfitData
                        ? "profit"
                        : "orders",
                  )
                }
                label={`หน่วยวัดของ${title}`}
              />
              {grainOptions.length > 0 ? (
                <ChartPicker
                  options={grainOptions}
                  value={grainId}
                  onChange={changeGrain}
                  label={`หน่วยเวลาของ${title}`}
                />
              ) : null}
            </div>
          </div>
        </CardHeader>
      )}
      <Body data-testid="charts-heatmap-card-CardContent-1" id="charts-heatmap-card-CardContent-1" className="space-y-3">
        <div id="charts-heatmap-card-div-6" data-testid="charts-heatmap-card-div-6" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <KpiCard label="ยอดรวม" value={formatMetric(activeMetric, stats.total)} />
          <KpiCard
            label={`ค่าเฉลี่ยต่อ${periodNoun}ที่มีข้อมูล`}
            value={formatMetric(activeMetric, stats.average)}
          />
          <KpiCard
            label={`${periodNoun}ที่สูงสุด`}
            value={
              stats.peak
                ? `${formatMetric(activeMetric, metricValue(stats.peak, activeMetric))} · ${stats.peak.label}`
                : "—"
            }
          />
          <KpiCard
            label={`จำนวน${periodNoun}ที่มีข้อมูล`}
            value={formatCount(stats.filled)}
          />
        </div>

        {hasGrid ? (
          // Day view: one thin frame per month, empty days stay blank so the
          // shape of the data reads. Other grains keep a filled grid because
          // there every cell is a real bucket.
          <div id="charts-heatmap-card-div-7" data-testid="charts-heatmap-card-div-7" className="w-full overflow-x-auto pb-1">
            <div id="charts-heatmap-card-div-8"
              data-testid="charts-heatmap-card-div-8"
              className="flex w-full items-stretch gap-2"
              style={{ minWidth: Math.max(320, grid.cols.length * (colMinPx + 3) + labelWidthPx + 24) }}
            >
              <span id="charts-heatmap-card-span-10"
                data-testid="charts-heatmap-card-span-10"
                aria-hidden
                className="flex w-4 shrink-0 items-center justify-center text-xs text-muted-foreground"
                style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
              >
                {activeLayout === "day"
                  ? grid.cols[grid.cols.length - 1]?.key.slice(0, 4) ?? ""
                  : ""}
              </span>

              <div id="charts-heatmap-card-div-12" data-testid="charts-heatmap-card-div-12" className="min-w-0 flex-1">
                <div id="charts-heatmap-card-div-9"
                  data-testid="charts-heatmap-card-div-9"
                  className="grid items-center gap-[3px] pb-1"
                  style={{ gridTemplateColumns: labelPlusColumns }}
                >
                  <span id="charts-heatmap-card-span-2" className="sticky left-0 z-10 bg-card pr-2" data-testid="charts-heatmap-card-span-2" aria-hidden />
                  {columnLabels}
                  {showMatrixTotals && (
                    <span
                      id="charts-heatmap-card-total-col-head"
                      data-testid="charts-heatmap-card-total-col-head"
                      className="text-right text-xs font-medium leading-none text-muted-foreground"
                    >
                      รวม
                    </span>
                  )}
                </div>

                {grid.rows.map((row) => {
                  const rowTotal = rowTotals.get(row.key) ?? 0;
                  const isBestRow = row.key === bestRowKey && rowTotal > 0;
                  return (
                  <div id={`charts-heatmap-card-div-10-${row.key}`}
                    data-testid="charts-heatmap-card-div-10"
                    key={row.key}
                    className="grid items-center gap-[3px]"
                    style={{ gridTemplateColumns: labelPlusColumns }}
                  >
                    <span id={`charts-heatmap-card-span-4-${row.key}`}
                      data-testid="charts-heatmap-card-span-4"
                      className={cn(
                        "sticky left-0 z-10 truncate bg-card pr-2 text-xs leading-none",
                        isBestRow ? "font-semibold text-foreground" : "text-muted-foreground",
                      )}
                      title={row.label}
                    >
                      {row.label}
                    </span>
                    {grid.cols.map((col, index) => {
                      const cell = cellIndex.get(`${row.key}|${col.key}`);
                      const value = cell ? metricValue(cell, activeMetric) : 0;
                      const level = cell?.hasData ? heatLevel(value, max) : 0;
                      const framed = activeLayout === "day";
                      const isFirst = framed && Boolean(col.label);
                      const isLast =
                        framed &&
                        (index === grid.cols.length - 1 || Boolean(grid.cols[index + 1].label));
                      const clickable = Boolean(
                        onCellClick && cell?.hasData && cell.from && cell.to,
                      );
                      const isMonthStart = hasSparseMonthLabels && Boolean(col.label) && index > 0;
                      const showCellText = activeLayout === "matrix" && !isWideMatrix && value !== 0;
                      const cellTextColor =
                        level >= 4
                          ? "text-[#F0E3C2] dark:text-[#121211]"
                          : level === 3
                            ? "text-[#F0E3C2] dark:text-[#EFECE4]"
                            : "text-foreground dark:text-[#EFECE4]";
                      const cellClassName = cn(
                        "flex w-full items-center justify-center rounded-[3px] text-[11px] font-medium tabular-nums",
                        cellHeightClass,
                        !cell?.hasData && "bg-muted/60",
                        showCellText && cellTextColor,
                        framed && "border-y border-border/70",
                        isFirst && "border-l border-border/70",
                        isLast && "border-r border-border/70",
                        isMonthStart && "border-l-2 border-border",
                        clickable &&
                          "cursor-pointer transition hover:ring-2 hover:ring-ring hover:ring-offset-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      );
                      if (clickable && cell && cell.from && cell.to && onCellClick) {
                        const cellFrom = cell.from;
                        const cellTo = cell.to;
                        return (
                          <button
                            id={`charts-heatmap-card-button-1-${`${row.key}-${col.key}`}`}
                            data-testid="charts-heatmap-card-button-1"
                            key={`${row.key}-${col.key}`}
                            type="button"
                            aria-label={`${cellTitle(cell)} — กดเพื่อดูออเดอร์`}
                            onMouseEnter={(e) => showTooltip(e, cell)}
                            onMouseLeave={hideTooltip}
                            onFocus={(e) => showTooltip(e, cell)}
                            onBlur={hideTooltip}
                            onClick={() =>
                              onCellClick({
                                key: `${row.key}-${col.key}`,
                                label: cell.label,
                                from: cellFrom,
                                to: cellTo,
                                orders: cell.orders,
                                revenue: cell.revenue,
                                profit: canSeeMargin ? cell.profit : undefined,
                                weekFrom: cell.weekFrom,
                                weekTo: cell.weekTo,
                                weekday: cell.weekday,
                              })
                            }
                            className={cellClassName}
                            style={heatCellStyle(level)}
                          >
                            {showCellText ? formatCellCompact(activeMetric, value) : null}
                          </button>
                        );
                      }
                      return (
                        <span id={`charts-heatmap-card-span-5-${`${row.key}-${col.key}`}`}
                          data-testid="charts-heatmap-card-span-5"
                          key={`${row.key}-${col.key}`}
                          role="img"
                          aria-label={cell ? cellTitle(cell) : `${row.label} ${col.label}`}
                          onMouseEnter={cell ? (e) => showTooltip(e, cell) : undefined}
                          onMouseLeave={hideTooltip}
                          className={cellClassName}
                          style={cell?.hasData ? heatCellStyle(level) : undefined}
                        >
                          {showCellText ? formatCellCompact(activeMetric, value) : null}
                        </span>
                      );
                    })}
                    {showMatrixTotals && (
                      <span
                        id={`charts-heatmap-card-row-total-${row.key}`}
                        data-testid="charts-heatmap-card-row-total"
                        className={cn(
                          "text-right text-xs tabular-nums",
                          isBestRow ? "font-semibold text-foreground" : "text-muted-foreground",
                        )}
                      >
                        {rowTotal !== 0 ? formatCellCompact(activeMetric, rowTotal) : "—"}
                      </span>
                    )}
                  </div>
                  );
                })}
                {showMatrixTotals && (
                  <div
                    id="charts-heatmap-card-total-row"
                    data-testid="charts-heatmap-card-total-row"
                    className="mt-1 grid items-center gap-[3px] border-t border-border/70 pt-1.5"
                    style={{ gridTemplateColumns: labelPlusColumns }}
                  >
                    <span
                      id="charts-heatmap-card-total-row-label"
                      data-testid="charts-heatmap-card-total-row-label"
                      className="sticky left-0 z-10 bg-card pr-2 text-xs font-medium text-muted-foreground"
                    >
                      รวม
                    </span>
                    {grid.cols.map((col) => {
                      const colTotal = colTotals.get(col.key) ?? 0;
                      const isBestCol = col.key === bestColKey && colTotal > 0;
                      return (
                        <span
                          id={`charts-heatmap-card-col-total-${col.key}`}
                          data-testid="charts-heatmap-card-col-total"
                          key={col.key}
                          className={cn(
                            "text-center text-xs tabular-nums",
                            isBestCol ? "font-semibold text-foreground" : "text-muted-foreground",
                          )}
                        >
                          {colTotal !== 0 ? formatCellCompact(activeMetric, colTotal) : "—"}
                        </span>
                      );
                    })}
                    <span
                      id="charts-heatmap-card-grand-total"
                      data-testid="charts-heatmap-card-grand-total"
                      className="text-right text-xs font-semibold tabular-nums text-foreground"
                    >
                      {formatCellCompact(activeMetric, grandTotal)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <ChartEmpty message={emptyMessage} />
        )}

        <div id="charts-heatmap-card-div-11"
          data-testid="charts-heatmap-card-div-11"
          className="flex items-center justify-center gap-2 pt-1 text-xs text-muted-foreground"
        >
          <span id="charts-heatmap-card-span-6" className="charts-heatmap-card-span-6" data-testid="charts-heatmap-card-span-6">{formatMetric(activeMetric, 0)}</span>
          <span id="charts-heatmap-card-span-12"
            data-testid="charts-heatmap-card-span-12"
            aria-hidden
            className="h-2.5 w-40 rounded-full"
            style={{
              background:
                "linear-gradient(90deg, hsl(var(--heat-0)), hsl(var(--heat-2)) 35%, hsl(var(--heat-4)) 70%, hsl(var(--heat-5)))",
            }}
          />
          <span id="charts-heatmap-card-span-8" className="charts-heatmap-card-span-8" data-testid="charts-heatmap-card-span-8">{formatMetric(activeMetric, max)}</span>
          <span id="charts-heatmap-card-span-9" className="charts-heatmap-card-span-9" data-testid="charts-heatmap-card-span-9">
            ·{" "}
            {activeMetric === "revenue"
              ? "รายได้ (บาท)"
              : activeMetric === "profit"
                ? "กำไร (บาท)"
                : "จำนวนออเดอร์"}
          </span>
        </div>

        {caveat ? <ChartCaveat>{caveat}</ChartCaveat> : null}

        {hovered && (
          <div
            id="charts-heatmap-card-tooltip"
            data-testid="charts-heatmap-card-tooltip"
            role="tooltip"
            className="pointer-events-none fixed z-50 w-56 max-w-[calc(100vw-1rem)] -translate-x-1/2 -translate-y-full rounded-lg border border-border bg-popover p-2.5 text-xs text-popover-foreground shadow-lg"
            style={{ left: hovered.x, top: Math.max(12, hovered.y - 8) }}
          >
            <div data-testid="charts-heatmap-card-div-1" id="charts-heatmap-card-div-1" className="mb-1 flex items-center justify-between border-b border-border/60 pb-1 font-semibold">
              <span data-testid="charts-heatmap-card-span-1" id="charts-heatmap-card-span-1" className="charts-heatmap-card-span-1">{hovered.cell.label}</span>
              <span data-testid="charts-heatmap-card-span-2" id="charts-heatmap-card-span-2" className="tabular-nums text-muted-foreground">
                {formatCount(hovered.cell.orders)} ออเดอร์
              </span>
            </div>
            <div data-testid="charts-heatmap-card-div-2" id="charts-heatmap-card-div-2" className="flex items-center justify-between">
              <span data-testid="charts-heatmap-card-span-3" id="charts-heatmap-card-span-3" className="text-muted-foreground">ยอดขาย</span>
              <span data-testid="charts-heatmap-card-span-4" id="charts-heatmap-card-span-4" className="font-medium tabular-nums">
                {formatTHB(hovered.cell.revenue)}
              </span>
            </div>
            {canSeeMargin && typeof hovered.cell.profit === "number" && (
              <div
                id="charts-heatmap-card-tooltip-profit"
                data-testid="charts-heatmap-card-tooltip-profit"
                className="mt-0.5 flex items-center justify-between"
              >
                <span
                  id="charts-heatmap-card-tooltip-profit-label"
                  className="text-muted-foreground"
                >
                  กำไร
                </span>
                <span
                  id="charts-heatmap-card-tooltip-profit-value"
                  className={cn(
                    "font-medium tabular-nums",
                    hovered.cell.profit < 0
                      ? "text-destructive"
                      : "text-foreground",
                  )}
                >
                  {formatTHB(hovered.cell.profit)}
                </span>
              </div>
            )}
            {hovered.buyers.length > 0 && (
              <p data-testid="charts-heatmap-card-p-1" id="charts-heatmap-card-p-1" className="mt-1 border-t border-border/60 pt-1 text-[11px] text-muted-foreground">
                ผู้ซื้อ:{" "}
                {hovered.buyers
                  .slice(0, 4)
                  .map((b) => b.name)
                  .join(", ")}
                {hovered.buyers.length > 4 ? " …" : ""}
              </p>
            )}
          </div>
        )}
      </Body>
    </Outer>
  );
}