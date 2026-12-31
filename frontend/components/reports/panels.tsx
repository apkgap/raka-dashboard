"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { RiCalendarScheduleLine, RiCalendarLine, RiGridLine } from "@remixicon/react";

import { AreaTrend } from "@/components/charts/area-trend";
import { BarsChart } from "@/components/charts/bars";
import { ComboChart } from "@/components/charts/combo";
import { DonutShare } from "@/components/charts/donut";
import {
  HeatmapCard,
  type HeatmapCellSelection,
  type HeatmapMatrix,
  type HeatmapPeriod,
} from "@/components/charts/heatmap-card";
import { HeatmapOrdersSheet } from "@/components/reports/heatmap-orders-sheet";
import {
  KpiDetailSheet,
  type KpiPopupKind,
} from "@/components/reports/kpi-detail-sheet";
import {
  formatThaiShortDate,
  rangeDayCount,
} from "@/components/reports/range-summary";
import { MatrixDayCalendar } from "@/components/reports/matrix-day-calendar";
import { LineChartTrend } from "@/components/charts/line-trend";
import { StackedBars } from "@/components/charts/stacked-bars";
import { StatCard } from "@/components/dashboard/stat-card";
import { OrderCalendar } from "@/components/stats/order-calendar";
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
import {
  CategoryProfitChart,
  ChannelRevenueDonut,
  LtvBucketChart,
  NewVsRepeatChart,
  OrderSizeHistogram,
  PaymentMethodChart,
  ProfitWaterfallChart,
  TopCustomersBarChart,
  TopProductsBarChart,
} from "@/components/reports/analytics-charts";
import { GradeBarChart } from "@/components/reports/charts";
import {
  ChartSection,
  type ChartSectionOption,
} from "@/components/reports/chart-section";
import { ProductRankingTable } from "@/components/reports/product-ranking";
import {
  ChannelsReportTable,
  GradesReportTables,
  MonthlyReportTable,
  ProductsReportTable,
  TopCustomersTable,
} from "@/components/reports/report-tables";
import {
  CaveatNote,
  DatasetBoundary,
  type DatasetState,
  type ReportsDatasetKey,
  type ReportsTabId,
  type SalesHeatmapGrain,
  type SalesHeatmapReport,
} from "@/components/reports/tab-shell";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getMatrixReport, type MatrixGrain } from "@/lib/api/analytics";
import type { MatrixDimension } from "@/types/analytics";
import { formatCount, formatMargin, formatMonth, formatShortDate, formatTHB } from "@/lib/format";
import type {
  ActivityDayPoint,
  ActivityReport,
  ChannelReportRow,
  GradeReportRow,
  MonthlyReportRow,
  ProductReportRow,
  ReportSummary,
  TopCustomerReportRow,
  WeekdayHourPoint,
} from "@/types/api";
import type {
  ConversionReport,
  CustomersAnalytics,
  MatrixReport,
  OrderHistogramReport,
  PaymentPoint,
  ProductScatterPoint,
  ReportSummaryWithCosts,
} from "@/types/analytics";

export type BaseReports = {
  summary: ReportSummaryWithCosts | null;
  monthly: MonthlyReportRow[];
  channels: ChannelReportRow[];
  grades: GradeReportRow[];
};

// Everything below is loaded the first time its section is opened, then reused
// until the date range changes.
export type ReportsExtras = {
  payments: PaymentPoint[];
  activity: ActivityReport | null;
  scatter: ProductScatterPoint[];
  conversion: ConversionReport | null;
  matrixChannel: MatrixReport | null;
  matrixGrade: MatrixReport | null;
  matrixTalk: MatrixReport | null;
  matrixCustomerType: MatrixReport | null;
  matrixCategory: MatrixReport | null;
  customers: CustomersAnalytics | null;
  topCustomers: TopCustomerReportRow[];
  products: ProductReportRow[];
  histogram: OrderHistogramReport | null;
};

export type DatasetStates = Record<ReportsDatasetKey, DatasetState>;

/** The sales heatmap at one time grain, plus the picker that changes it. */
export type SalesHeatmapForPanels = {
  grain: SalesHeatmapGrain;
  state: DatasetState;
  report: SalesHeatmapReport | null;
  onGrainChange: (grain: SalesHeatmapGrain) => void;
  range?: { from?: string; to?: string };
};

export type ReportsPanelProps = {
  base: BaseReports;
  extras: ReportsExtras;
  states: DatasetStates;
  /** The active sub-topic (`?view=`), already resolved by the route. */
  view: string;
  salesHeatmap: SalesHeatmapForPanels;
};

// ---------------------------------------------------------------------------
// Question text. One place per question so the section title, the remembered
// choice and the chart card can never drift apart.
// ---------------------------------------------------------------------------

const MONTHLY_QUESTION = {
  title: "รายได้และกำไรตามเดือน",
  description: "เทียบยอดขายกับกำไรจริงแต่ละเดือน กดที่เดือนเพื่อดูออเดอร์ได้",
};

const CHANNEL_MONTH_QUESTION = {
  title: "ลูกค้าเลือกส่งของทางไหน",
  description: "เทียบยอดขายและจำนวนออเดอร์แยกตามช่องทางส่งในแต่ละเดือน",
};

const PROFIT_BRIDGE_QUESTION = {
  title: "สรุปรายได้ ต้นทุน และกำไร",
  description: "เทียบยอดขายรวม ค่าใช้จ่ายแต่ละก้อน และกำไรจริงที่เหลือเข้ากระเป๋า",
};

const CUMULATIVE_QUESTION = {
  title: "ยอดขายสะสมรวมเรื่อย ๆ",
  description: "ดูว่ายอดขายเร่งขึ้นช่วงไหน และแผ่วลงช่วงไหน",
};

const REVENUE_MARGIN_QUESTION = {
  title: "รายได้ · ต้นทุน · กำไร ต่อเดือน",
  description: "แต่ละเดือนขายได้เท่าไร ทุนเท่าไร เหลือกำไรเท่าไร",
};

const ORDER_SIZE_QUESTION = {
  title: "ช่วงราคาที่คนซื้อบ่อยที่สุด",
  description: "ดูว่าออเดอร์ส่วนใหญ่อยู่ที่ราคาประมาณกี่บาท",
};

const BEST_SELLERS_QUESTION = {
  title: "สินค้าขายดี",
  description: "สินค้าที่ทำรายได้มากที่สุดในช่วงที่เลือก",
};

const MONTH_CATEGORY_QUESTION = {
  title: "หมวดสินค้า × เดือน",
  description: "หมวดสินค้าที่ขายได้ ในแต่ละเดือน",
};

const SALES_TIME_QUESTION = {
  title: "วันไหน เดือนไหน ขายดีสุด",
  description: "กดดูได้ทั้งรายวัน รายเดือน และรายปี สียิ่งเข้มยิ่งขายดี",
};

const PAYMENT_QUESTION = {
  title: "ลูกค้าจ่ายเงินทางไหน",
  description: "จำนวนออเดอร์แยกตามวิธีจ่ายเงิน",
};

const GRADE_COUNT_QUESTION = {
  title: "ลูกค้าของเราเป็นคนแบบไหน",
  description: "นับจำนวนลูกค้าแยกตามนิสัยการต่อราคา การคุย และความรีบ",
};

const PRICE_GRADE_MONTH_QUESTION = {
  title: "คนต่อราคามากหรือน้อยในแต่ละเดือน",
  description: "ดูว่าเดือนไหนเจอคนต่อราคาหนัก เดือนไหนซื้อไวไม่ต่อ",
};

const TALK_GRADE_MONTH_QUESTION = {
  title: "ลูกค้าคุยง่ายแค่ไหนในแต่ละเดือน",
  description: "ดูนิสัยการคุยของลูกค้าที่เข้ามาในแต่ละเดือน",
};

const NEW_REPEAT_QUESTION = {
  title: "ลูกค้าใหม่ vs ลูกค้ากลับมาซื้อซ้ำ",
  description: "เทียบคนที่เพิ่งซื้อครั้งแรกกับคนที่กลับมาอุดหนุนซ้ำ",
};

const CUSTOMER_VALUE_QUESTION = {
  title: "ลูกค้าแต่ละคนซื้อรวมกันกี่บาท",
  description: "แบ่งกลุ่มลูกค้าตามยอดซื้อรวมทั้งหมดในช่วงนี้",
};

const TOP_CUSTOMER_QUESTION = {
  title: "ลูกค้าที่ซื้อเยอะที่สุด",
  description: "10 อันดับลูกค้าที่ทำยอดขายให้ร้านมากที่สุด",
};

const CUSTOMER_GRADE_MONTH_QUESTION = {
  title: "ลูกค้าแต่ละกลุ่มซื้อในเดือนไหน",
  description: "เทียบขาจร รีเซล และขาประจำในแต่ละเดือน",
};

const CATEGORY_PROFIT_QUESTION = {
  title: "หมวดไหนทำกำไรดีสุด",
  description: "เทียบต้นทุนกับกำไรแยกตามหมวดสินค้า (เมาส์ คีย์บอร์ด แผ่นรอง ฯลฯ)",
};

const COST_REVENUE_QUESTION = {
  title: "สินค้าตัวไหนทุนเท่าไร ขายได้เท่าไร",
  description: "เทียบต้นทุนรวมกับยอดขายรวมของสินค้าแต่ละรุ่น",
};

const WEEKDAY_HOUR_QUESTION = {
  title: "วัน × ชั่วโมง",
  description: "จุดต่อชั่วโมง = จำนวนออเดอร์ ยิ่งเข้มยิ่งมาก",
};

const WEEKDAY_LABELS = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];

const MATRIX_GRAIN = [
  { id: "day", label: "รายวัน" },
  { id: "week", label: "รายสัปดาห์" },
  { id: "month", label: "รายเดือน" },
  { id: "year", label: "รายปี" },
];

/** The sales card's grains. */
const SALES_GRAINS = [
  { id: "day", label: "รายวัน" },
  { id: "weekday", label: "วันในสัปดาห์" },
  { id: "month", label: "รายเดือน" },
  { id: "year", label: "รายปี" },
];

// ---------------------------------------------------------------------------
// Small translations from payloads to kit inputs. No colour, no currency
// formatting and no card chrome is decided here (docs/chart-kit.md).
// ---------------------------------------------------------------------------

function monthPoints(
  rows: MonthlyReportRow[],
  pick: (row: MonthlyReportRow) => number,
) {
  return rows.map((row) => ({ x: formatMonth(row.month), y: pick(row) }));
}

function cumulativePoints(days: ActivityDayPoint[]) {
  let running = 0;
  return days.map((day) => {
    running += day.revenue_satang;
    return { x: day.day.slice(5), y: running };
  });
}

/** A matrix report as the HeatmapCard's explicit two-dimension grid. */
function matrixGrid(report: MatrixReport | null): HeatmapMatrix {
  const rows = (report?.rows ?? []).map((row) => ({
    key: row.key,
    label: row.label || row.key,
  }));
  const cols = (report?.cols ?? []).map((col) => ({
    key: col.key,
    label: formatMonth(col.key),
  }));
  const rowLabel = new Map(rows.map((row) => [row.key, row.label]));
  const colLabel = new Map(cols.map((col) => [col.key, col.label]));

  const merged = new Map<
    string,
    { row: string; col: string; orders: number; revenue: number }
  >();
  for (const cell of report?.cells ?? []) {
    const key = `${cell.row}|${cell.col}`;
    const current = merged.get(key) ?? {
      row: cell.row,
      col: cell.col,
      orders: 0,
      revenue: 0,
    };
    current.orders += cell.orders_count;
    current.revenue += cell.revenue_satang;
    merged.set(key, current);
  }

  return {
    rows,
    cols,
    cells: [...merged.values()].map((cell) => ({
      row: cell.row,
      col: cell.col,
      orders_count: cell.orders,
      revenue_satang: cell.revenue,
      label: `${rowLabel.get(cell.row) ?? cell.row} · ${
        colLabel.get(cell.col) ?? cell.col
      }`,
    })),
  };
}

/** The same matrix as stacked bars: months down, one layer per row. */
function matrixStack(report: MatrixReport | null): {
  rows: { label: string; values: number[] }[];
  series: { label: string; valueKind: "baht" }[];
} {
  const rowKeys = (report?.rows ?? []).map((row) => ({
    key: row.key,
    label: row.label || row.key,
  }));
  const totals = new Map<string, Map<string, number>>();
  for (const cell of report?.cells ?? []) {
    const byRow = totals.get(cell.col) ?? new Map<string, number>();
    byRow.set(cell.row, (byRow.get(cell.row) ?? 0) + cell.revenue_satang);
    totals.set(cell.col, byRow);
  }

  return {
    rows: (report?.cols ?? []).map((col) => ({
      label: formatMonth(col.key),
      values: rowKeys.map((row) => totals.get(col.key)?.get(row.key) ?? 0),
    })),
    series: rowKeys.map((row) => ({
      label: row.label,
      valueKind: "baht" as const,
    })),
  };
}

/** The same matrix as stacked bars: a second honest form of the same numbers. */
function matrixStackOption({
  report,
  state,
  stateLabel,
  title,
  description,
}: {
  report: MatrixReport | null;
  state: DatasetState;
  stateLabel: string;
  title: string;
  description: string;
}): ChartSectionOption {
  return {
    id: "stacked",
    label: "Stacked",
    render: () =>
      withDataset(
        state,
        stateLabel,
        <DrilldownStackedBars
          report={report}
          title={title}
          description={description}
        />,
      ),
  };
}

/** A matrix as (row × month) for the standard heatmap card. */
function DrilldownStackedBars({
  report,
  title,
  description,
}: {
  report: MatrixReport | null;
  title: string;
  description: string;
}) {
  const openDrilldown = useReportDrilldown();
  const stack = matrixStack(report);
  const monthMap = buildMonthLabelMap(
    matrixGrid(report).cols.map((col) => col.key),
  );
  return (
    <StackedBars
      title={title}
      description={description}
      rows={stack.rows}
      series={stack.series}
      labelWidth={64}
      height="lg"
      emptyMessage="ยังไม่มีข้อมูลพอสำหรับแท่งซ้อน"
      onSelect={(label) => {
        const target = monthMap.get(label);
        if (target && openDrilldown) {
          openDrilldown({
            key: target.from,
            label: target.label,
            from: target.from,
            to: target.to,
            orders: 0,
            revenue: 0,
          });
        }
      }}
    />
  );
}

function colBoundsForGrain(
  colKey: string,
  grain: MatrixGrain,
): { from: string; to: string } | null {
  if (grain === "day" && /^\d{4}-\d{2}-\d{2}$/.test(colKey)) {
    return { from: colKey, to: colKey };
  }
  if (grain === "week" && /^\d{4}-\d{2}-\d{2}$/.test(colKey)) {
    const start = new Date(`${colKey}T00:00:00`);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    const pad = (n: number) => String(n).padStart(2, "0");
    return {
      from: colKey,
      to: `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`,
    };
  }
  if (grain === "year" && /^\d{4}$/.test(colKey)) {
    return { from: `${colKey}-01-01`, to: `${colKey}-12-31` };
  }
  return monthKeyBounds(colKey);
}

function colLabelForGrain(colKey: string, grain: MatrixGrain): string {
  if (grain === "day" && /^\d{4}-\d{2}-\d{2}$/.test(colKey)) {
    return formatShortDate(colKey);
  }
  if (grain === "week" && /^\d{4}-\d{2}-\d{2}$/.test(colKey)) {
    return `สัปดาห์ ${formatShortDate(colKey)}`;
  }
  if (grain === "year" && /^\d{4}$/.test(colKey)) {
    return colKey;
  }
  return formatMonth(colKey);
}

function DrilldownMatrixHeatmap({
  report,
  title,
  description,
}: {
  report: MatrixReport | null;
  title: string;
  description: string;
}) {
  const drillCtx = useContext(ReportDrilldownContext);
  const openDrilldown = drillCtx?.open ?? null;
  const activeRange = drillCtx?.range;
  const [grain, setGrain] = useState<MatrixGrain>("month");
  const [dayMonth, setDayMonth] = useState<string>("");
  const [grainReport, setGrainReport] = useState<MatrixReport | null>(null);
  const [grainLoading, setGrainLoading] = useState(false);
  const cacheRef = useRef(new Map<string, MatrixReport>());

  const dimension = report?.dimension as MatrixDimension | undefined;
  const rangeFrom = activeRange?.from ?? "";
  const rangeTo = activeRange?.to ?? "";

  useEffect(() => {
    cacheRef.current.clear();
    setGrainReport(null);
    setDayMonth("");
  }, [dimension, rangeFrom, rangeTo]);

  useEffect(() => {
    if (grain === "month" || !dimension) {
      setGrainReport(null);
      setGrainLoading(false);
      return;
    }
    const cacheKey = `${dimension}|${grain}|${rangeFrom}|${rangeTo}`;
    const cached = cacheRef.current.get(cacheKey);
    if (cached) {
      setGrainReport(cached);
      setGrainLoading(false);
      return;
    }
    const controller = new AbortController();
    setGrainLoading(true);
    getMatrixReport(
      dimension,
      { from: rangeFrom || undefined, to: rangeTo || undefined },
      controller.signal,
      grain,
    )
      .then((result) => {
        if (!controller.signal.aborted) {
          cacheRef.current.set(cacheKey, result);
          setGrainReport(result);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setGrainReport(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setGrainLoading(false);
        }
      });
    return () => controller.abort();
  }, [dimension, grain, rangeFrom, rangeTo]);

  const activeReport = grain === "month" ? report : grainReport;
  const baseGrid = matrixGrid(activeReport);

  // Collect available YYYY-MM months for Day view so we paginate one readable
  // month (28-31 columns) at a time instead of squishing 300+ slivers.
  const isoRe = /^\d{4}-\d{2}-\d{2}$/;
  const availableDayMonths =
    grain === "day"
      ? [
          ...new Set(
            baseGrid.cols
              .map((col) => col.key)
              .filter((key) => isoRe.test(key))
              .map((key) => key.slice(0, 7)),
          ),
        ].sort()
      : [];

  const activeDayMonth =
    grain === "day" && availableDayMonths.length > 0
      ? availableDayMonths.includes(dayMonth)
        ? dayMonth
        : availableDayMonths[availableDayMonths.length - 1]
      : "";

  const fullDayCols = (() => {
    if (grain !== "day" || !activeDayMonth) {
      return null;
    }
    const [y, m] = activeDayMonth.split("-").map(Number);
    if (!y || !m) return null;
    const daysInMonth = new Date(y, m, 0).getDate();
    const cols: { key: string; label: string }[] = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      cols.push({
        key: `${activeDayMonth}-${String(day).padStart(2, "0")}`,
        label: String(day),
      });
    }
    return cols;
  })();

  const normalizeRowLabel = (label: string) =>
    label.toLowerCase() === "unknown" ? "ไม่ระบุหมวด" : label;

  const filteredCells =
    grain === "day" && activeDayMonth
      ? baseGrid.cells.filter((cell) => cell.col.startsWith(`${activeDayMonth}-`))
      : baseGrid.cells;

  const enrichedMatrix: HeatmapMatrix = {
    rows: baseGrid.rows.map((row) => ({
      ...row,
      label: normalizeRowLabel(row.label),
    })),
    cols: fullDayCols
      ? fullDayCols
      : baseGrid.cols.map((col) => ({
          key: col.key,
          label: colLabelForGrain(col.key, grain),
        })),
    cells: filteredCells.map((cell) => {
      const bounds = colBoundsForGrain(cell.col, grain);
      const rawRowLabel = baseGrid.rows.find((row) => row.key === cell.row)?.label;
      const rowLabel = rawRowLabel ? normalizeRowLabel(rawRowLabel) : undefined;
      const colLabel = colLabelForGrain(cell.col, grain);
      return {
        ...cell,
        label: rowLabel ? `${rowLabel} (${colLabel})` : colLabel,
        from: bounds?.from,
        to: bounds?.to,
      };
    }),
  };
  const periodNoun =
    grain === "day"
      ? "วัน"
      : grain === "week"
        ? "สัปดาห์"
        : grain === "year"
          ? "ปี"
          : "เดือน";

  if (grain === "day" && activeDayMonth && availableDayMonths.length > 0) {
    return (
      <MatrixDayCalendar
        idPrefix={`reports-matrix-day-${dimension ?? "default"}`}
        title={title}
        description="ปฏิทินรายวันแยกสีตามกลุ่ม — 1 วันแสดงได้หลายสี กดที่กลุ่มเพื่อกรอง หรือกดที่วันเพื่อดูออเดอร์"
        rows={baseGrid.rows.map((row) => ({
          ...row,
          label: normalizeRowLabel(row.label),
        }))}
        cells={baseGrid.cells.map((cell) => ({
          row: cell.row,
          col: cell.col,
          orders_count: cell.orders_count,
          revenue_satang: cell.revenue_satang,
        }))}
        availableMonths={availableDayMonths}
        activeMonth={activeDayMonth}
        onMonthChange={setDayMonth}
        grainOptions={MATRIX_GRAIN}
        grain={grain}
        onGrainChange={(next) => setGrain(next as MatrixGrain)}
        onDayClick={openDrilldown ?? undefined}
        emptyMessage={
          grainLoading ? "กำลังโหลดข้อมูล..." : "ยังไม่มีข้อมูลในเดือนนี้"
        }
      />
    );
  }

  return (
    <HeatmapCard
      title={title}
      description={description}
      icon={<RiGridLine className="h-4 w-4" />}
      layout="matrix"
      matrix={enrichedMatrix}
      grainOptions={MATRIX_GRAIN}
      grain={grain}
      onGrainChange={(next) => setGrain(next as MatrixGrain)}
      periodNoun={periodNoun}
      onCellClick={openDrilldown ?? undefined}
      emptyMessage={
        grainLoading ? "กำลังโหลดข้อมูล..." : "ยังไม่มีข้อมูลพอสำหรับเมทริกซ์"
      }
    />
  );
}

function matrixHeatmap({
  report,
  state,
  stateLabel,
  title,
  description,
}: {
  report: MatrixReport | null;
  state: DatasetState;
  stateLabel: string;
  title: string;
  description: string;
}): ChartSectionOption {
  return {
    id: "heatmap",
    label: "Heatmap",
    render: () =>
      withDataset(
        state,
        stateLabel,
        <DrilldownMatrixHeatmap
          report={report}
          title={title}
          description={description}
        />,
      ),
  };
}

/** A chart that needs a lazy dataset keeps its card, and says why it is empty. */
function withDataset(state: DatasetState, label: string, chart: ReactNode) {
  return (
    <DatasetBoundary state={state} label={label}>
      {chart}
    </DatasetBoundary>
  );
}

/**
 * The heatmap form of a two-dimension question plus one other honest form of
 * the same numbers (stacked bars). The heatmap is the default, never the only
 * option.
 */
/**
 * The heatmap form of a two-dimension question plus one other honest form of
 * the same numbers (stacked bars). The heatmap is the default, never the only
 * option.
 */
function monthMatrixOptions({
  report,
  state,
  stateLabel,
  heatmapTitle,
  heatmapDescription,
  stackedTitle,
  stackedDescription,
}: {
  report: MatrixReport | null;
  state: DatasetState;
  stateLabel: string;
  heatmapTitle: string;
  heatmapDescription: string;
  stackedTitle: string;
  stackedDescription: string;
}): ChartSectionOption[] {
  return [
    matrixHeatmap({
      report,
      state,
      stateLabel,
      title: heatmapTitle,
      description: heatmapDescription,
    }),
    matrixStackOption({
      report,
      state,
      stateLabel,
      title: stackedTitle,
      description: stackedDescription,
    }),
  ];
}

function histogramOption(
  report: OrderHistogramReport | null,
  state: DatasetState,
): ChartSectionOption {
  return {
    id: "histogram",
    label: "Histogram",
    render: () => {
      if (state.status === "loading") {
        return <Skeleton data-testid="reports-panels-Skeleton-1" id="reports-panels-Skeleton-1" className="h-72 w-full" />;
      }
      if (state.status === "error") {
        return (
          <OrderSizeHistogram report={null} notReady={state.notReady === true} />
        );
      }
      return <OrderSizeHistogram report={report} />;
    },
  };
}

/** The sales heatmap's periods at the grain the API just returned. */
function salesPeriods(
  report: SalesHeatmapReport | null,
  grain: SalesHeatmapGrain,
): HeatmapPeriod[] {
  const cells = report?.cells ?? [];

  if (grain === "day") {
    return cells
      .filter((cell) => typeof cell.day === "string")
      .map((cell) => ({
        key: cell.day as string,
        orders_count: cell.orders_count,
        revenue_satang: cell.revenue_satang,
        profit_satang: cell.profit_satang,
        customers: cell.customers,
      }));
  }

  if (grain === "month") {
    return cells.map((cell) => ({
      key:
        cell.label ??
        `${cell.year ?? ""}-${String(cell.month ?? 0).padStart(2, "0")}`,
      orders_count: cell.orders_count,
      revenue_satang: cell.revenue_satang,
      profit_satang: cell.profit_satang,
    }));
  }

  return cells.map((cell) => ({
    key: String(cell.year ?? ""),
    orders_count: cell.orders_count,
    revenue_satang: cell.revenue_satang,
    profit_satang: cell.profit_satang,
  }));
}

/** The same grain as bars, for the readers who prefer lengths to colour. */
function salesHeatmapBars(
  report: SalesHeatmapReport | null,
  grain: SalesHeatmapGrain,
) {
  const cells = [...(report?.cells ?? [])];

  if (grain === "weekday") {
    return cells
      .filter((cell) => typeof cell.weekday === "number")
      .sort((left, right) => (left.weekday ?? 0) - (right.weekday ?? 0))
      .map((cell) => ({
        x: cell.label ?? WEEKDAY_LABELS[cell.weekday ?? 0],
        bar: cell.revenue_satang,
        line: cell.orders_count,
      }));
  }

  if (grain === "month") {
    return cells
      .sort(
        (left, right) =>
          (left.year ?? 0) - (right.year ?? 0) ||
          (left.month ?? 0) - (right.month ?? 0),
      )
      .map((cell) => ({
        x: formatMonth(
          cell.label ?? `${cell.year}-${String(cell.month ?? 0).padStart(2, "0")}`,
        ),
        bar: cell.revenue_satang,
        line: cell.orders_count,
      }));
  }

  if (grain === "year") {
    return cells
      .sort((left, right) => (left.year ?? 0) - (right.year ?? 0))
      .map((cell) => ({
        x: String(cell.year ?? ""),
        bar: cell.revenue_satang,
        line: cell.orders_count,
      }));
  }

  // The day grain has one bar per day: a calendar reads better (see below).
  return [];
}

/**
 * ช่วงเวลาขายดี — the standard HeatmapCard with its own grain filter (รายวัน /
 * รายเดือน / รายปี). Changing the grain asks the page for that grain; the card
 * lays it out.
 */
function buildMonthWeekdayMatrix(
  days: ActivityDayPoint[],
): HeatmapMatrix | undefined {
  if (days.length === 0) {
    return undefined;
  }
  const monthSet = new Set<string>();
  const buckets = new Map<
    string,
    { month: string; weekday: number; orders: number; revenue: number; profit?: number }
  >();

  for (const point of days) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(point.day)) {
      continue;
    }
    const month = point.day.slice(0, 7);
    const weekday = (new Date(`${point.day}T00:00:00`).getDay() + 6) % 7;
    monthSet.add(month);
    const key = `${month}|${weekday}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.orders += point.orders_count;
      existing.revenue += point.revenue_satang;
      if (typeof point.profit_satang === "number") {
        existing.profit = (existing.profit ?? 0) + point.profit_satang;
      }
    } else {
      buckets.set(key, {
        month,
        weekday,
        orders: point.orders_count,
        revenue: point.revenue_satang,
        profit: point.profit_satang,
      });
    }
  }

  const months = [...monthSet].sort();
  if (months.length === 0) {
    return undefined;
  }

  return {
    rows: months.map((month) => ({ key: month, label: formatMonth(month) })),
    cols: WEEKDAY_LABELS.map((label, index) => ({
      key: String(index),
      label,
    })),
    cells: [...buckets.values()].map((bucket) => {
      const [y, m] = bucket.month.split("-").map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      return {
        row: bucket.month,
        col: String(bucket.weekday),
        orders_count: bucket.orders,
        revenue_satang: bucket.revenue,
        profit_satang: bucket.profit,
        label: `${WEEKDAY_LABELS[bucket.weekday]} (${formatMonth(bucket.month)})`,
        from: `${bucket.month}-01`,
        to: `${bucket.month}-${String(lastDay).padStart(2, "0")}`,
        weekday: bucket.weekday,
      };
    }),
  };
}

function SalesTimeSection({
  heatmap,
  activityDays,
}: {
  heatmap: SalesHeatmapForPanels;
  activityDays?: ActivityDayPoint[];
}) {
  const canSeeMargin = useCanSeeMargin();
  const { grain, state, report, onGrainChange, range } = heatmap;
  const [selectedCell, setSelectedCell] = useState<HeatmapCellSelection | null>(
    null,
  );
  const periods = salesPeriods(report, grain);
  const bars = salesHeatmapBars(report, grain);
  const weekdayMatrix: HeatmapMatrix | undefined =
    grain === "weekday"
      ? (buildMonthWeekdayMatrix(activityDays ?? []) ?? {
          rows: [{ key: "weekday", label: "รวม" }],
          cols: WEEKDAY_LABELS.map((label, index) => ({
            key: String(index),
            label,
          })),
          cells: (report?.cells ?? [])
            .filter((cell) => typeof cell.weekday === "number")
            .map((cell) => ({
              row: "weekday",
              col: String(cell.weekday),
              orders_count: cell.orders_count,
              revenue_satang: cell.revenue_satang,
              profit_satang: cell.profit_satang,
              label: cell.label ?? WEEKDAY_LABELS[cell.weekday ?? 0],
              from: range?.from,
              to: range?.to,
              weekday: cell.weekday,
            })),
        })
      : undefined;
  const notReady = state.status === "error" && state.notReady === true;
  const emptyMessage = notReady
    ? "endpoint ยังไม่พร้อม"
    : "ยังไม่มีข้อมูลในช่วงนี้";
  const caveat = notReady
    ? "/reports/sales-heatmap ยังไม่พร้อมใน backend — การ์ดนี้จะแสดงทันทีเมื่อ endpoint พร้อม"
    : undefined;

  const barSelections = new Map<string, HeatmapCellSelection>();
  for (const cell of report?.cells ?? []) {
    if (grain === "weekday" && typeof cell.weekday === "number" && range?.from && range?.to) {
      const label = cell.label ?? WEEKDAY_LABELS[cell.weekday];
      barSelections.set(label, {
        key: `weekday-${cell.weekday}`,
        label,
        from: range.from,
        to: range.to,
        orders: cell.orders_count,
        revenue: cell.revenue_satang,
        weekday: cell.weekday,
      });
    } else if (grain === "month") {
      const key =
        cell.label ??
        `${cell.year ?? ""}-${String(cell.month ?? 0).padStart(2, "0")}`;
      const [y, m] = key.split("-").map(Number);
      if (y && m) {
        const lastDay = new Date(y, m, 0).getDate();
        barSelections.set(formatMonth(key), {
          key,
          label: formatMonth(key),
          from: `${key}-01`,
          to: `${key}-${String(lastDay).padStart(2, "0")}`,
          orders: cell.orders_count,
          revenue: cell.revenue_satang,
        });
      }
    } else if (grain === "year" && cell.year) {
      const label = String(cell.year);
      barSelections.set(label, {
        key: label,
        label,
        from: `${label}-01-01`,
        to: `${label}-12-31`,
        orders: cell.orders_count,
        revenue: cell.revenue_satang,
      });
    }
  }

  const spanDays = rangeDayCount(range);
  const isShortDayRange = grain === "day" && spanDays !== null && spanDays <= 10;
  const isMonthDayRange =
    grain === "day" && spanDays !== null && spanDays > 10 && spanDays <= 62;

  const shortDayBars = isShortDayRange
    ? [...periods]
        .sort((a, b) => a.key.localeCompare(b.key))
        .map((period) => ({
          label: formatThaiShortDate(period.key),
          values: [period.revenue_satang],
        }))
    : [];

  const shortDaySelections = new Map<string, HeatmapCellSelection>();
  if (isShortDayRange) {
    for (const period of periods) {
      const label = formatThaiShortDate(period.key);
      shortDaySelections.set(label, {
        key: period.key,
        label,
        from: period.key,
        to: period.key,
        orders: period.orders_count,
        revenue: period.revenue_satang,
      });
    }
  }

  const primaryDayChart = () => {
    if (isShortDayRange) {
      return (
        <BarsChart
          title="ยอดขายรายวัน (กราฟแท่ง)"
          description={`ช่วง ${spanDays} วัน — แท่งแสดงรายได้ต่อวัน กดแท่งเพื่อดูออเดอร์ได้`}
          rows={shortDayBars}
          series={[{ label: "รายได้", valueKind: "baht" }]}
          sort="none"
          height="lg"
          emptyMessage={emptyMessage}
          onRowClick={(label) => {
            const target = shortDaySelections.get(label);
            if (target) setSelectedCell(target);
          }}
        />
      );
    }
    if (isMonthDayRange) {
      return (
        <OrderCalendar
          periods={periods}
          range={{ from: range?.from, to: range?.to }}
          hideMetricSwitch={false}
          defaultMetric="revenue"
        />
      );
    }
    return (
      <HeatmapCard
        title={SALES_TIME_QUESTION.title}
        description={
          canSeeMargin
            ? "จุดต่อช่วง = จำนวนออเดอร์ รายได้ หรือกำไร ยิ่งเข้มยิ่งมาก"
            : "จุดต่อวัน = จำนวนออเดอร์หรือรายได้ ยิ่งเข้มยิ่งมาก"
        }
        icon={<RiCalendarLine className="h-4 w-4" />}
        layout={
          grain === "day"
            ? "day"
            : grain === "year"
              ? "year"
              : grain === "weekday"
                ? "matrix"
                : "month"
        }
        periods={grain === "weekday" ? undefined : periods}
        matrix={weekdayMatrix}
        periodGrain={grain === "day" ? "day" : grain === "year" ? "year" : "month"}
        grainOptions={SALES_GRAINS}
        grain={grain}
        onGrainChange={(id) => onGrainChange(id as SalesHeatmapGrain)}
        range={range}
        onCellClick={setSelectedCell}
        periodNoun={grain === "year" ? "ปี" : grain === "month" ? "เดือน" : "วัน"}
        emptyMessage={emptyMessage}
        caveat={caveat}
      />
    );
  };

  const options: ChartSectionOption[] = [
    {
      id: "heatmap",
      label: isShortDayRange ? "กราฟแท่ง" : isMonthDayRange ? "ปฏิทิน" : "Heatmap",
      render: () => withDataset(state, "ช่วงเวลาขายดี", primaryDayChart()),
    },
    grain === "day" && !isShortDayRange
      ? {
          id: "bar",
          label: "Bar",
          disabled: true,
          reason:
            "ช่วงยาวเกิน 10 วันแสดงเป็นปฏิทินหรือ Heatmap จะอ่านง่ายกว่า",
        }
      : isShortDayRange
        ? {
            id: "calendar",
            label: "ปฏิทิน",
            render: () =>
              withDataset(
                state,
                "ช่วงเวลาขายดี",
                <OrderCalendar
                  periods={periods}
                  range={{ from: range?.from, to: range?.to }}
                  defaultMetric="revenue"
                />,
              ),
          }
        : {
            id: "bar",
            label: "กราฟแท่ง",
            render: () =>
              withDataset(
                state,
                "ช่วงเวลาขายดี",
                <ComboChart
                  title={`${SALES_TIME_QUESTION.title} (รายได้ + จำนวนออเดอร์)`}
                  description="แท่งแสดงรายได้ (บาท) · เส้นแสดงจำนวนออเดอร์ — เรียงตามลำดับเวลา"
                  rows={bars}
                  barLabel="รายได้"
                  lineLabel="จำนวนออเดอร์"
                  barKind="baht"
                  lineKind="count"
                  height="lg"
                  emptyMessage={emptyMessage}
                  onSelect={(label) => {
                    const target = barSelections.get(label);
                    if (target) {
                      setSelectedCell(target);
                    }
                  }}
                />,
              ),
          },
  ];

  const defaultOptionId = grain === "weekday" ? "bar" : "heatmap";
  const sectionKey = `${grain}-${isShortDayRange ? "short" : isMonthDayRange ? "mid" : "long"}`;

  return (
    <>
      <ChartSection
        key={sectionKey}
        title={SALES_TIME_QUESTION.title}
        description={SALES_TIME_QUESTION.description}
        options={options}
        defaultId={defaultOptionId}
      />
      <HeatmapOrdersSheet
        selection={selectedCell}
        onClose={() => setSelectedCell(null)}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// KPI cards. The sparkline in each card reads the very same monthly series the
// section already has, so a KPI card never triggers another request.
// ---------------------------------------------------------------------------

function SummaryCards({
  summary,
  monthly,
  range,
}: {
  summary: ReportSummary;
  monthly: MonthlyReportRow[];
  range?: { from?: string; to?: string };
}) {
  const canSeeMargin = useCanSeeMargin();
  const openDrilldown = useReportDrilldown();
  const [kpiPopup, setKpiPopup] = useState<KpiPopupKind | null>(null);
  const hasSpark = monthly.length >= 3;
  const spark = (pick: (row: MonthlyReportRow) => number, valueKind?: "baht" | "bp") =>
    hasSpark ? { values: monthly.map(pick), ...(valueKind ? { valueKind } : {}) } : undefined;
  const btnClass =
    "block w-full rounded-xl text-left transition hover:ring-1 hover:ring-ring/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  const activeRange = (() => {
    if (range?.from && range?.to) return range;
    const months = monthly.map((r) => r.month).sort();
    const from = months[0] ? `${months[0]}-01` : undefined;
    const to = months[months.length - 1]
      ? (() => {
          const [y, m] = months[months.length - 1].split("-").map(Number);
          const last = new Date(y, m, 0).getDate();
          return `${y}-${String(m).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
        })()
      : undefined;
    return from && to ? { from, to } : undefined;
  })();

  const openOrdersPopup = () => {
    if (!openDrilldown || !activeRange?.from || !activeRange?.to) return;
    openDrilldown({
      key: "kpi-orders",
      label: "ทั้งหมดในช่วงนี้",
      from: activeRange.from,
      to: activeRange.to,
      orders: summary.orders_count,
      revenue: summary.revenue_satang,
    });
  };

  return (
    <>
      <div id="reports-panels-div-1" data-testid="reports-panels-div-1" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button type="button" id="reports-panels-kpi-orders" data-testid="reports-panels-kpi-orders" onClick={openOrdersPopup} className={btnClass} title="กดเพื่อดูรายการออเดอร์">
          <StatCard
            label="จำนวนออเดอร์"
            value={formatCount(summary.orders_count)}
            hint="ไม่นับออเดอร์ที่ยกเลิกหรือคืนเงิน · กดดู"
            sparkline={spark((row) => row.orders_count)}
          />
        </button>
        <button type="button" id="reports-panels-kpi-qty" data-testid="reports-panels-kpi-qty" onClick={() => setKpiPopup("qty")} className={btnClass} title="กดเพื่อดูสินค้าที่ขายไป">
          <StatCard
            label="จำนวนสินค้า"
            value={formatCount(summary.qty_total)}
            hint="รวมทุกบรรทัดของออเดอร์ · กดดูสินค้า"
            sparkline={spark((row) => row.qty_total)}
          />
        </button>
        <button type="button" id="reports-panels-kpi-revenue" data-testid="reports-panels-kpi-revenue" onClick={() => setKpiPopup("revenue")} className={btnClass} title="กดเพื่อดูรายได้ต่อออเดอร์">
          <StatCard
            label="รายได้"
            value={formatTHB(summary.revenue_satang)}
            hint="ยอดขายหลังต่อรอง · กดดูรายละเอียด"
            sparkline={spark((row) => row.revenue_satang, "baht")}
          />
        </button>
        {canSeeMargin ? (
          <>
            <button type="button" id="reports-panels-kpi-cost" data-testid="reports-panels-kpi-cost" onClick={() => setKpiPopup("cost")} className={btnClass} title="กดเพื่อดูต้นทุนสินค้าต่อออเดอร์">
              <StatCard
                label="ต้นทุน"
                value={formatTHB(summary.cost_satang)}
                hint="ต้นทุนสินค้าตาม snapshot · กดดู"
                sparkline={spark((row) => row.cost_satang, "baht")}
              />
            </button>
            <button type="button" id="reports-panels-kpi-profit" data-testid="reports-panels-kpi-profit" onClick={() => setKpiPopup("profit")} className={btnClass} title="กดเพื่อดูกราฟเทียบกำไรและต้นทุน">
              <StatCard
                label="กำไร"
                value={formatTHB(summary.profit_satang)}
                hint={
                  summary.legacy_profit_satang === null
                    ? "กดดูกราฟเทียบกำไรกับต้นทุน"
                    : `กำไรเดิมจากสมุดงาน ${formatTHB(summary.legacy_profit_satang)}`
                }
                sparkline={spark((row) => row.profit_satang, "baht")}
              />
            </button>
            <button type="button" id="reports-panels-kpi-margin" data-testid="reports-panels-kpi-margin" onClick={() => setKpiPopup("margin")} className={btnClass} title="กดเพื่อดู Margin แต่ละออเดอร์">
              <StatCard
                label="Margin"
                value={formatMargin(summary.margin_bp)}
                hint={`หลังหักค่าส่ง/ค่ากลางแล้ว · ตามไฟล์ ${formatMargin(summary.legacy_margin_bp)}`}
                sparkline={spark((row) => row.margin_bp, "bp")}
              />
            </button>
          </>
        ) : null}
        <button type="button" id="reports-panels-kpi-customers" data-testid="reports-panels-kpi-customers" onClick={() => setKpiPopup("customers")} className={btnClass} title="กดเพื่อดูลูกค้าใหม่/เก่า/ซื้อซ้ำ">
          <StatCard
            label="จำนวนลูกค้า"
            value={formatCount(summary.customers_count)}
            hint="ลูกค้าที่มีออเดอร์ในช่วงนี้ · กดดูสรุป"
          />
        </button>
      </div>
      <KpiDetailSheet
        kind={kpiPopup}
        summary={summary}
        range={activeRange}
        onClose={() => setKpiPopup(null)}
      />
    </>
  );
}

function SummaryFallback() {
  return (
    <Card data-testid="reports-panels-Card-1" id="reports-panels-Card-1" className="reports-panels-Card-1">
      <CardHeader data-testid="reports-panels-CardHeader-1" id="reports-panels-CardHeader-1" className="reports-panels-CardHeader-1">
        <CardTitle data-testid="reports-panels-CardTitle-1" id="reports-panels-CardTitle-1" className="reports-panels-CardTitle-1">การ์ดสรุปยังโหลดไม่ได้</CardTitle>
        <CardDescription data-testid="reports-panels-CardDescription-1" id="reports-panels-CardDescription-1" className="reports-panels-CardDescription-1">
          กราฟด้านล่างยังใช้ได้ กดปุ่มรีเฟรชด้านบนเพื่อลองใหม่
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="reports-panels-CardContent-1" id="reports-panels-CardContent-1" className="reports-panels-CardContent-1">
        <p id="reports-panels-p-1" data-testid="reports-panels-p-1" className="text-xs text-muted-foreground">
          /reports/summary ไม่ตอบกลับในช่วงนี้
        </p>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// ภาพรวม
// ---------------------------------------------------------------------------

function OverviewPanel({ base, view, salesHeatmap }: ReportsPanelProps) {
  const canSeeMargin = useCanSeeMargin();
  const openDrilldown = useReportDrilldown();
  const monthMap = buildMonthLabelMap(base.monthly.map((row) => row.month));
  const selectMonth = (label: string) => {
    const target = monthMap.get(label);
    if (target && openDrilldown) {
      openDrilldown({
        key: target.from,
        label: target.label,
        from: target.from,
        to: target.to,
        orders: 0,
        revenue: 0,
      });
    }
  };
  const monthlyOptions: ChartSectionOption[] = [
    {
      id: "area",
      label: "Area",
      render: () => (
        <AreaTrend
          {...MONTHLY_QUESTION}
          points={monthPoints(base.monthly, (row) => row.revenue_satang)}
          compare={{
            label: "กำไร",
            points: monthPoints(base.monthly, (row) => row.profit_satang),
          }}
          label="รายได้"
          valueKind="baht"
          height="lg"
          onSelect={selectMonth}
        />
      ),
    },
    {
      id: "line",
      label: "Line",
      render: () => (
        <LineChartTrend
          {...MONTHLY_QUESTION}
          points={monthPoints(base.monthly, (row) => row.revenue_satang)}
          compare={{
            label: "กำไร",
            points: monthPoints(base.monthly, (row) => row.profit_satang),
          }}
          label="รายได้"
          valueKind="baht"
          height="lg"
          onSelect={selectMonth}
        />
      ),
    },
    {
      id: "combo",
      label: "Combo",
      render: () => (
        <ComboChart
          title="รายได้เทียบกำไร (%)"
          description="แท่ง = ยอดขาย (บาท) · เส้น = ขาย 100 บาท เหลือกำไรกี่บาท"
          rows={base.monthly.map((row) => ({
            x: formatMonth(row.month),
            bar: row.revenue_satang,
            line: row.margin_bp / 100,
          }))}
          barLabel="รายได้"
          lineLabel="กำไร %"
          barKind="baht"
          lineKind="percent"
          height="lg"
          onSelect={selectMonth}
        />
      ),
    },
    {
      id: "bar",
      label: "Bar",
      render: () => (
        <BarsChart
          {...MONTHLY_QUESTION}
          rows={base.monthly.map((row) => ({
            label: formatMonth(row.month),
            values: [row.revenue_satang, row.profit_satang],
          }))}
          series={[
            { label: "รายได้", valueKind: "baht" },
            { label: "กำไร", valueKind: "baht" },
          ]}
          sort="none"
          height="lg"
          onRowClick={(label) => selectMonth(label)}
        />
      ),
    },
  ];

  const channelOptions: ChartSectionOption[] = [
    {
      id: "donut",
      label: "Donut",
      render: () => <ChannelRevenueDonut rows={base.channels} />,
    },
    {
      id: "bar",
      label: "Bar",
      render: () => (
        <BarsChart
          title="รายได้ตามช่องทาง"
          description="เรียงจากมากไปน้อย · แท่งเดียวต่อช่องทาง"
          rows={base.channels.map((row) => ({
            label: row.channel_label,
            values: [row.revenue_satang],
          }))}
          series={[{ label: "รายได้", valueKind: "baht" }]}
          orientation="horizontal"
          labelWidth={150}
          height="lg"
          emptyMessage="ยังไม่มีข้อมูลช่องทางในช่วงนี้"
        />
      ),
    },
  ];

  if (view === "table") {
    return <MonthlyReportTable rows={base.monthly} />;
  }

  return (
    <>
      {base.summary ? (
        <SummaryCards summary={base.summary} monthly={base.monthly} range={salesHeatmap.range} />
      ) : (
        <SummaryFallback />
      )}

      <ChartSection
        title={MONTHLY_QUESTION.title}
        description={MONTHLY_QUESTION.description}
        options={monthlyOptions}
        defaultId="area"
      />

      <ChartSection
        title={CHANNEL_MONTH_QUESTION.title}
        description={CHANNEL_MONTH_QUESTION.description}
        options={channelOptions}
        defaultId="donut"
      />

      {base.summary && canSeeMargin ? (
        <ChartSection
          title={PROFIT_BRIDGE_QUESTION.title}
          description={PROFIT_BRIDGE_QUESTION.description}
          options={[
            {
              id: "bars",
              label: "แท่งเทียบยอดจริง",
              render: () => <ProfitWaterfallChart summary={base.summary!} />,
            },
          ]}
        />
      ) : null}

      <CaveatNote>
        ตอนนี้ดูยอดขายแยกตามหมวดสินค้า × เดือนได้ที่แท็บ &ldquo;สินค้า&rdquo; (ยังไม่มีกราฟแยกตามชื่อสินค้าทีละรุ่นรายเดือน)
      </CaveatNote>
    </>
  );
}

// ---------------------------------------------------------------------------
// ยอดขาย
// ---------------------------------------------------------------------------

function SalesPanel({ base, extras, states, view, salesHeatmap }: ReportsPanelProps) {
  const canSeeMargin = useCanSeeMargin();
  const openDrilldown = useReportDrilldown();
  const monthMap = buildMonthLabelMap(base.monthly.map((row) => row.month));
  const selectMonth = (label: string) => {
    const target = monthMap.get(label);
    if (target && openDrilldown) {
      openDrilldown({
        key: target.from,
        label: target.label,
        from: target.from,
        to: target.to,
        orders: 0,
        revenue: 0,
      });
    }
  };
  const days = extras.activity?.by_day ?? [];
  const cumulative = cumulativePoints(days);

  const cumulativeOptions: ChartSectionOption[] = [
    {
      id: "area",
      label: "Area",
      render: () =>
        withDataset(
          states.activity,
          "รายได้สะสม",
          <AreaTrend
            {...CUMULATIVE_QUESTION}
            points={cumulative}
            label="รายได้สะสม"
            valueKind="baht"
            height="lg"
            minPoints={6}
            onSelect={selectMonth}
          />,
        ),
    },
    {
      id: "line",
      label: "Line",
      render: () =>
        withDataset(
          states.activity,
          "รายได้สะสม",
          <LineChartTrend
            {...CUMULATIVE_QUESTION}
            points={cumulative}
            label="รายได้สะสม"
            valueKind="baht"
            height="lg"
            onSelect={selectMonth}
          />,
        ),
    },
  ];

  const revenueMarginOptions: ChartSectionOption[] = [
    {
      id: "cost-profit",
      label: "ต้นทุน vs กำไร",
      render: () => (
        <StackedBars
          title="ต้นทุนกับกำไรในแต่ละเดือน"
          description="ความสูงแท่ง = รายได้รวม · สีหนึ่งคือต้นทุน อีกสีคือกำไรที่เหลือจริง"
          rows={base.monthly.map((row) => ({
            label: formatMonth(row.month),
            values: [row.cost_satang, row.profit_satang],
          }))}
          series={[
            { label: "ต้นทุน", valueKind: "baht" },
            { label: "กำไร", valueKind: "baht" },
          ]}
          height="lg"
          onSelect={selectMonth}
        />
      ),
    },
    {
      id: "combo",
      label: "รายได้ + กำไร %",
      render: () => (
        <ComboChart
          title="รายได้เทียบกำไร (%)"
          description="แท่ง = ยอดขาย (บาท) · เส้น = ขาย 100 บาท เหลือกำไรกี่บาท"
          rows={base.monthly.map((row) => ({
            x: formatMonth(row.month),
            bar: row.revenue_satang,
            line: row.margin_bp / 100,
          }))}
          barLabel="รายได้"
          lineLabel="กำไร %"
          barKind="baht"
          lineKind="percent"
          height="lg"
          onSelect={selectMonth}
        />
      ),
    },
    {
      id: "line",
      label: "กำไร % รายเดือน",
      render: () => (
        <LineChartTrend
          title="กำไร % ในแต่ละเดือน"
          description="ขาย 100 บาท เหลือกำไรกี่บาท"
          points={monthPoints(base.monthly, (row) => row.margin_bp)}
          label="กำไร %"
          valueKind="bp"
          height="lg"
          onSelect={selectMonth}
        />
      ),
    },
  ];

  if (view === "table") {
    return <MonthlyReportTable rows={base.monthly} />;
  }

  if (view === "time") {
    return (
      <>
        {base.summary ? (
          <SummaryCards summary={base.summary} monthly={base.monthly} range={salesHeatmap.range} />
        ) : null}
        <SalesTimeSection heatmap={salesHeatmap} activityDays={extras.activity?.by_day} />
        <TimePanel
          base={base}
          extras={extras}
          states={states}
          view={view}
          salesHeatmap={salesHeatmap}
        />
      </>
    );
  }

  return (
    <>
      {base.summary ? (
        <SummaryCards summary={base.summary} monthly={base.monthly} range={salesHeatmap.range} />
      ) : null}
      <SalesTimeSection heatmap={salesHeatmap} activityDays={extras.activity?.by_day} />

      <ChartSection
        title={CUMULATIVE_QUESTION.title}
        description={CUMULATIVE_QUESTION.description}
        options={cumulativeOptions}
        defaultId="area"
      />

      {canSeeMargin ? (
        <ChartSection
          title={REVENUE_MARGIN_QUESTION.title}
          description={REVENUE_MARGIN_QUESTION.description}
          options={revenueMarginOptions}
          defaultId="cost-profit"
        />
      ) : null}

      <ChartSection
        title={ORDER_SIZE_QUESTION.title}
        description={ORDER_SIZE_QUESTION.description}
        options={[histogramOption(extras.histogram, states.histogram)]}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// ช่องทาง
// ---------------------------------------------------------------------------

function ChannelsPanel({ base, extras, states, view }: ReportsPanelProps) {
  const channelMonthOptions: ChartSectionOption[] = [
    matrixStackOption({
      report: extras.matrixChannel,
      state: states.matrixChannel,
      stateLabel: "เมทริกซ์ช่องทาง",
      title: "รายได้ตามช่องทางในแต่ละเดือน",
      description: "แท่งซ้อนต่อเดือน · แต่ละชั้นคือช่องทางส่ง",
    }),
    {
      id: "donut",
      label: "Donut",
      render: () => <ChannelRevenueDonut rows={base.channels} />,
    },
  ];

  const paymentOptions: ChartSectionOption[] = [
    {
      id: "bar",
      label: "Bar",
      render: () => <PaymentMethodChart rows={extras.payments} />,
    },
    {
      id: "donut",
      label: "Donut",
      render: () => (
        <DonutShare
          title="สัดส่วนจำนวนออเดอร์ตามวิธีชำระ"
          description="นับเป็นจำนวนออเดอร์ ไม่ใช่จำนวนเงิน"
          rows={extras.payments.map((row) => ({
            label: row.label,
            value: Number(row.orders_count),
          }))}
          valueKind="count"
          height="md"
          emptyMessage="ยังไม่มีข้อมูลวิธีชำระในช่วงนี้"
        />
      ),
    },
    {
      id: "heatmap",
      label: "Heatmap",
      disabled: true,
      reason:
        "heatmap ต้องมีสองมิติ แต่ /reports/payment-methods คืนเฉพาะยอดรวมต่อวิธีชำระ — ถ้าต้องการสองมิติใช้เมทริกซ์ช่องทางหรือแท็บเวลา (วัน × ชั่วโมง)",
    },
  ];

  if (view === "table") {
    return <ChannelsReportTable rows={base.channels} />;
  }

  return (
    <>
      <ChartSection
        title={CHANNEL_MONTH_QUESTION.title}
        description={CHANNEL_MONTH_QUESTION.description}
        options={channelMonthOptions}
        defaultId="stacked"
      />

      <ChartSection
        title={PAYMENT_QUESTION.title}
        description={PAYMENT_QUESTION.description}
        options={paymentOptions}
        defaultId="bar"
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// เงื่อนไขลูกค้า
// ---------------------------------------------------------------------------

function gradeStack(rows: GradeReportRow[]): {
  rows: { label: string; values: number[] }[];
  series: { label: string; valueKind: "count" }[];
} {
  const byGrade = new Map<
    string,
    { label: string; price: number; talk: number; urgency: number }
  >();
  for (const row of rows) {
    const entry =
      byGrade.get(row.grade_code) ??
      {
        label: row.grade_label || row.grade_code,
        price: 0,
        talk: 0,
        urgency: 0,
      };
    const count = Number(row.customers_count);
    if (row.dimension === "price") entry.price = count;
    if (row.dimension === "talk") entry.talk = count;
    if (row.dimension === "urgency") entry.urgency = count;
    byGrade.set(row.grade_code, entry);
  }

  const ordered = [...byGrade.entries()].sort(([left], [right]) =>
    left.localeCompare(right),
  );

  return {
    rows: ordered.map(([, entry]) => ({
      label: entry.label,
      values: [entry.price, entry.talk, entry.urgency],
    })),
    series: [
      { label: "ต่อราคา", valueKind: "count" as const },
      { label: "คุยง่าย", valueKind: "count" as const },
      { label: "ใจร้อน", valueKind: "count" as const },
    ],
  };
}

function ConditionsPanel({ base, extras, states, view }: ReportsPanelProps) {
  const stack = gradeStack(base.grades);

  const gradeOptions: ChartSectionOption[] = [
    {
      id: "bar",
      label: "Bar",
      render: () => <GradeBarChart rows={base.grades} />,
    },
    {
      id: "stacked",
      label: "Stacked",
      render: () => (
        <StackedBars
          {...GRADE_COUNT_QUESTION}
          rows={stack.rows}
          series={stack.series}
          labelWidth={150}
          height="lg"
          emptyMessage="ยังไม่มีข้อมูลเกรดในช่วงนี้"
        />
      ),
    },
  ];

  if (view === "table") {
    return <GradesReportTables rows={base.grades} />;
  }

  return (
    <>
      <ChartSection
        title={GRADE_COUNT_QUESTION.title}
        description={GRADE_COUNT_QUESTION.description}
        options={gradeOptions}
        defaultId="bar"
      />

      <ChartSection
        title={PRICE_GRADE_MONTH_QUESTION.title}
        description={PRICE_GRADE_MONTH_QUESTION.description}
        options={monthMatrixOptions({
          report: extras.matrixGrade,
          state: states.matrixGrade,
          stateLabel: "เมทริกซ์เกรดราคา",
          heatmapTitle: "เกรดราคา × เดือน",
          heatmapDescription:
            "จุดต่อเดือน = จำนวนออเดอร์หรือรายได้ของเกรดต่อราคานั้น",
          stackedTitle: "รายได้ตามเกรดราคาในแต่ละเดือน",
          stackedDescription: "แท่งซ้อนต่อเดือน · แต่ละชั้นคือเกรดต่อราคา",
        })}
        defaultId="heatmap"
      />

      <ChartSection
        title={TALK_GRADE_MONTH_QUESTION.title}
        description={TALK_GRADE_MONTH_QUESTION.description}
        options={monthMatrixOptions({
          report: extras.matrixTalk,
          state: states.matrixTalk,
          stateLabel: "เมทริกซ์เกรดคุยง่าย",
          heatmapTitle: "เกรดคุยง่าย × เดือน",
          heatmapDescription:
            "จุดต่อเดือน = จำนวนออเดอร์หรือรายได้ของเกรดการคุยนั้น",
          stackedTitle: "รายได้ตามเกรดคุยง่ายในแต่ละเดือน",
          stackedDescription: "แท่งซ้อนต่อเดือน · แต่ละชั้นคือเกรดการคุย",
        })}
        defaultId="heatmap"
      />

      <CaveatNote>
        จำนวนลูกค้าตามเกรดนับจากลูกค้าทั้งหมดในร้าน ส่วนตารางสีด้านบนคำนวณจากออเดอร์ในช่วงวันที่ที่เลือก
      </CaveatNote>
    </>
  );
}

// ---------------------------------------------------------------------------
// ลูกค้า
// ---------------------------------------------------------------------------

function newRepeatPoints(
  data: CustomersAnalytics,
  pick: (point: CustomersAnalytics["new_vs_repeat"][number]) => number,
) {
  return data.new_vs_repeat.map((point) => ({
    x: formatMonth(point.month),
    y: Number(pick(point)),
  }));
}

function CustomersPanel({
  base,
  extras,
  states,
  view,
  salesHeatmap,
}: ReportsPanelProps) {
  const data = extras.customers;

  const newRepeatOptions: ChartSectionOption[] = data
    ? [
        {
          id: "stacked",
          label: "Stacked",
          render: () => <NewVsRepeatChart data={data} />,
        },
        {
          id: "line",
          label: "Line",
          render: () => (
            <LineChartTrend
              title="ลูกค้าใหม่เทียบซื้อซ้ำตามเดือน"
              description="เส้นหนึ่งคือลูกค้าใหม่ อีกเส้นคือลูกค้าที่กลับมาซื้อซ้ำ"
              points={newRepeatPoints(data, (point) => point.new)}
              compare={{
                label: "ซื้อซ้ำ",
                points: newRepeatPoints(data, (point) => point.repeat),
              }}
              label="ลูกค้าใหม่"
              valueKind="count"
              height="lg"
            />
          ),
        },
        {
          id: "bar",
          label: "Bar",
          render: () => (
            <BarsChart
              title="ลูกค้าใหม่เทียบซื้อซ้ำตามเดือน"
              description="สองแท่งต่อเดือน · เรียงตามเดือน ไม่ใช่ตามจำนวน"
              rows={data.new_vs_repeat.map((point) => ({
                label: formatMonth(point.month),
                values: [Number(point.new), Number(point.repeat)],
              }))}
              series={[
                { label: "ลูกค้าใหม่", valueKind: "count" },
                { label: "ซื้อซ้ำ", valueKind: "count" },
              ]}
              sort="none"
              height="lg"
            />
          ),
        },
      ]
    : [];

  const topCustomerOptions: ChartSectionOption[] = [
    {
      id: "bar",
      label: "Bar",
      render: () => <TopCustomersBarChart rows={extras.topCustomers} />,
    },
    {
      id: "donut",
      label: "Donut",
      render: () => (
        <DonutShare
          title="สัดส่วนรายได้ของลูกค้ายอดสูงสุด"
          description="ลูกค้าที่ทำรายได้มากที่สุด · ที่เหลือถูกรวมเป็น อื่น ๆ"
          rows={extras.topCustomers.map((row) => ({
            label: row.name,
            value: row.revenue_satang,
          }))}
          valueKind="baht"
          height="md"
          emptyMessage="ยังไม่มีข้อมูลลูกค้าในช่วงนี้"
        />
      ),
    },
  ];

  if (view === "conditions") {
    return (
      <ConditionsPanel
        base={base}
        extras={extras}
        states={states}
        view="chart"
        salesHeatmap={salesHeatmap}
      />
    );
  }

  if (view === "list") {
    return (
      <>
        <DatasetBoundary state={states.topCustomers} label="ลูกค้ายอดสูงสุด">
          <ChartSection
            title={TOP_CUSTOMER_QUESTION.title}
            description={TOP_CUSTOMER_QUESTION.description}
            options={topCustomerOptions}
            defaultId="bar"
          />
        </DatasetBoundary>
        <DatasetBoundary state={states.topCustomers} label="ลูกค้ายอดสูงสุด">
          <TopCustomersTable rows={extras.topCustomers} />
        </DatasetBoundary>
      </>
    );
  }

  return (
    <>
      <DatasetBoundary state={states.customers} label="ข้อมูลลูกค้า">
        {data ? (
          <ChartSection
            title={NEW_REPEAT_QUESTION.title}
            description={NEW_REPEAT_QUESTION.description}
            options={newRepeatOptions}
            defaultId="stacked"
          />
        ) : null}
      </DatasetBoundary>

      <DatasetBoundary state={states.customers} label="มูลค่าลูกค้า">
        {data ? (
          <ChartSection
            title={CUSTOMER_VALUE_QUESTION.title}
            description={CUSTOMER_VALUE_QUESTION.description}
            options={[
              {
                id: "bar",
                label: "Bar",
                render: () => <LtvBucketChart data={data} />,
              },
              {
                id: "histogram",
                label: "Histogram",
                disabled: true,
                reason:
                  "API คืนชั้นสำเร็จรูปเป็นข้อความ (0–1,000 … 10,000+) ไม่มีขอบตัวเลขให้กำหนด bin — แท่งที่เรียงตามชั้นคือการกระจายชุดเดียวกัน",
              },
            ]}
            defaultId="bar"
          />
        ) : null}
      </DatasetBoundary>

      <ChartSection
        title={CUSTOMER_GRADE_MONTH_QUESTION.title}
        description={CUSTOMER_GRADE_MONTH_QUESTION.description}
        options={monthMatrixOptions({
          report: extras.matrixCustomerType,
          state: states.matrixCustomerType,
          stateLabel: "เมทริกซ์ประเภทลูกค้า",
          heatmapTitle: "เกรดลูกค้า × เดือน",
          heatmapDescription:
            "จุดต่อเดือน = จำนวนออเดอร์หรือรายได้ของประเภทลูกค้านั้น",
          stackedTitle: "รายได้ตามประเภทลูกค้าในแต่ละเดือน",
          stackedDescription: "แท่งซ้อนต่อเดือน · แต่ละชั้นคือประเภทลูกค้า",
        })}
        defaultId="heatmap"
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// สินค้า
// ---------------------------------------------------------------------------

function categoryStack(rows: ProductReportRow[]): {
  rows: { label: string; values: number[] }[];
  series: { label: string; valueKind: "baht" }[];
} {
  const byCategory = new Map<string, { label: string; profit: number; cost: number }>();
  for (const row of rows) {
    const rawKey = (row.category || "unknown").toLowerCase();
    const displayLabel =
      rawKey === "unknown"
        ? "ไม่ระบุ"
        : rawKey === "mouse"
          ? "เมาส์"
          : rawKey === "keyboard"
            ? "คีย์บอร์ด"
            : rawKey === "headset"
              ? "หูฟัง"
              : rawKey === "keycap"
                ? "คีย์แคป"
                : rawKey === "mousepad"
                  ? "แผ่นรองเมาส์"
                  : rawKey === "accessory"
                    ? "จอ / สาย / อุปกรณ์เสริม"
                    : row.category;
    const entry = byCategory.get(rawKey) ?? { label: displayLabel, profit: 0, cost: 0 };
    entry.profit += row.profit_satang;
    entry.cost += row.cost_satang;
    byCategory.set(rawKey, entry);
  }

  const ordered = [...byCategory.entries()].sort(
    (left, right) =>
      right[1].profit + right[1].cost - (left[1].profit + left[1].cost),
  );

  return {
    rows: ordered.map(([, entry]) => ({
      label: entry.label,
      values: [entry.profit, entry.cost],
    })),
    series: [
      { label: "กำไร", valueKind: "baht" as const },
      { label: "ต้นทุน", valueKind: "baht" as const },
    ],
  };
}

function ProductsPanel({ extras, states, view }: ReportsPanelProps) {
  const canSeeMargin = useCanSeeMargin();
  const stack = categoryStack(extras.products);

  const topByRevenue = [...extras.scatter]
    .sort((left, right) => right.revenue_satang - left.revenue_satang)
    .slice(0, 10);

  if (view === "ranking") {
    return (
      <DatasetBoundary state={states.scatter} label="อันดับสินค้า">
        <ProductRankingTable rows={extras.scatter} />
      </DatasetBoundary>
    );
  }

  if (view === "table") {
    return (
      <DatasetBoundary state={states.products} label="หมวดหมู่สินค้า">
        <ProductsReportTable rows={extras.products} />
      </DatasetBoundary>
    );
  }

  return (
    <>
      <CaveatNote>
        กำไรในหน้านี้คิดจากต้นทุนจริงที่บันทึกไว้ในแต่ละออเดอร์ (ไม่ใช้ต้นทุนจากหน้าแคตตาล็อกสินค้าที่บางตัวยังเป็น 0)
      </CaveatNote>

      {canSeeMargin ? (
      <DatasetBoundary state={states.products} label="หมวดหมู่สินค้า">
        <ChartSection
          title={CATEGORY_PROFIT_QUESTION.title}
          description={CATEGORY_PROFIT_QUESTION.description}
          options={[
            {
              id: "bar",
              label: "Bar",
              render: () => <CategoryProfitChart rows={extras.products} />,
            },
            {
              id: "stacked",
              label: "Stacked",
              render: () => (
                <StackedBars
                  {...CATEGORY_PROFIT_QUESTION}
                  rows={stack.rows}
                  series={stack.series}
                  labelWidth={110}
                  height="lg"
                  emptyMessage="ยังไม่มีข้อมูลหมวดหมู่ในช่วงนี้"
                />
              ),
            },
          ]}
          defaultId="bar"
        />
      </DatasetBoundary>
      ) : null}

      <ChartSection
        title={BEST_SELLERS_QUESTION.title}
        description={BEST_SELLERS_QUESTION.description}
        options={[
          {
            id: "bar",
            label: "Bar",
            render: () =>
              withDataset(
                states.scatter,
                "สินค้าขายดี",
                <TopProductsBarChart rows={extras.scatter} />,
              ),
          },
        ]}
      />

      {canSeeMargin ? (
      <DatasetBoundary state={states.scatter} label="สินค้า">
        <ChartSection
          title={COST_REVENUE_QUESTION.title}
          description={COST_REVENUE_QUESTION.description}
          options={[
            {
              id: "bar",
              label: "Bar",
              render: () => (
                <BarsChart
                  title="ต้นทุนเทียบรายได้ต่อสินค้า"
                  description="10 สินค้าที่ทำรายได้สูงสุด · ต้นทุนมาจาก order_items"
                  rows={topByRevenue.map((row) => ({
                    label: row.name,
                    values: [row.revenue_satang, row.cost_satang],
                  }))}
                  series={[
                    { label: "รายได้", valueKind: "baht" },
                    { label: "ต้นทุน", valueKind: "baht" },
                  ]}
                  orientation="horizontal"
                  labelWidth={140}
                  height="lg"
                  emptyMessage="ยังไม่มีข้อมูลสินค้าในช่วงนี้"
                />
              ),
            },
          ]}
        />
      </DatasetBoundary>
      ) : null}

      <ChartSection
        title={MONTH_CATEGORY_QUESTION.title}
        description={MONTH_CATEGORY_QUESTION.description}
        options={monthMatrixOptions({
          report: extras.matrixCategory,
          state: states.matrixCategory,
          stateLabel: "หมวดสินค้า × เดือน",
          heatmapTitle: "หมวดสินค้า × เดือน",
          heatmapDescription:
            "จุดต่อเดือน = จำนวนออเดอร์หรือรายได้ของหมวดสินค้านั้น",
          stackedTitle: "รายได้ตามหมวดในแต่ละเดือน",
          stackedDescription: "แท่งซ้อนต่อเดือน · แต่ละชั้นคือหมวดสินค้า",
        })}
        defaultId="heatmap"
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// เวลา
// ---------------------------------------------------------------------------

function weekdayHourMatrix(buckets: WeekdayHourPoint[]): HeatmapMatrix {
  const rows = WEEKDAY_LABELS.map((label, index) => ({
    key: String(index),
    label,
  }));
  const cols = Array.from({ length: 24 }, (_, hour) => ({
    key: String(hour),
    label: hour % 3 === 0 ? String(hour) : "",
  }));

  return {
    rows,
    cols,
    cells: buckets
      .filter((bucket) => bucket.weekday >= 0 && bucket.weekday <= 6)
      .filter((bucket) => bucket.hour >= 0 && bucket.hour <= 23)
      .map((bucket) => ({
        row: String(bucket.weekday),
        col: String(bucket.hour),
        orders_count: bucket.orders_count,
        revenue_satang: bucket.revenue_satang,
        label: `${WEEKDAY_LABELS[bucket.weekday]} ${bucket.hour}:00`,
      })),
  };
}

function TimePanel({ extras, states }: ReportsPanelProps) {
  const activity = extras.activity;

  return (
    <>
      <DatasetBoundary state={states.activity} label="ช่วงเวลาที่ปิดการขาย">
        {activity ? (
          activity.has_time_data ? (
            <ChartSection
              title={WEEKDAY_HOUR_QUESTION.title}
              description={WEEKDAY_HOUR_QUESTION.description}
              options={[
                {
                  id: "heatmap",
                  label: "Heatmap",
                  render: () => (
                    <HeatmapCard
                      title={WEEKDAY_HOUR_QUESTION.title}
                      description={WEEKDAY_HOUR_QUESTION.description}
                      icon={<RiCalendarScheduleLine className="h-4 w-4" />}
                      layout="matrix"
                      matrix={weekdayHourMatrix(activity.by_weekday_hour)}
                      grainOptions={[
                        {
                          id: "hours",
                          label: "Day × Hour",
                          disabled: true,
                          reason: "การ์ดนี้ตรึงที่ วัน × ชั่วโมง",
                        },
                      ]}
                      grain="hours"
                      periodNoun="ชั่วโมง"
                      emptyMessage="ยังไม่มีข้อมูลเพียงพอสำหรับ heatmap"
                    />
                  ),
                },
              ]}
            />
          ) : (
            <Card data-testid="reports-panels-Card-2" id="reports-panels-Card-2" className="reports-panels-Card-2">
              <CardHeader data-testid="reports-panels-CardHeader-2" id="reports-panels-CardHeader-2" className="reports-panels-CardHeader-2">
                <CardTitle data-testid="reports-panels-CardTitle-2" id="reports-panels-CardTitle-2" className="reports-panels-CardTitle-2">ช่วงเวลาที่ปิดการขาย</CardTitle>
                <CardDescription data-testid="reports-panels-CardDescription-2" id="reports-panels-CardDescription-2" className="reports-panels-CardDescription-2">
                  ยังวาด heatmap รายชั่วโมงไม่ได้ เพราะออเดอร์ที่นำเข้าจาก
                  Excel ไม่มีเวลาขาย บันทึกเป็นวันเท่านั้น
                </CardDescription>
              </CardHeader>
              <CardContent data-testid="reports-panels-CardContent-2" id="reports-panels-CardContent-2" className="reports-panels-CardContent-2">
                <p id="reports-panels-p-2" data-testid="reports-panels-p-2" className="text-sm text-muted-foreground">
                  heatmap รายชั่วโมงจะเริ่มแสดงเมื่อมีออเดอร์ที่บันทึกผ่าน POS
                  ซึ่งเก็บเวลาไว้
                </p>
              </CardContent>
            </Card>
          )
        ) : null}
      </DatasetBoundary>

      <CaveatNote>
        ออเดอร์เก่าที่นำเข้าจาก Excel ไม่มีเวลาซื้อ (เก็บมาแค่วันที่) เลยยังดูช่วงเวลาขายดีรายชั่วโมงไม่ได้
      </CaveatNote>
    </>
  );
}

const ReportDrilldownContext = createContext<{
  open: (selection: HeatmapCellSelection) => void;
  range?: { from?: string; to?: string };
} | null>(null);

function useReportDrilldown() {
  return useContext(ReportDrilldownContext)?.open ?? null;
}

function monthKeyBounds(monthKey: string): { from: string; to: string } | null {
  const match = /^(\d{4})-(\d{2})/.exec(monthKey);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const lastDay = new Date(year, month, 0).getDate();
  return {
    from: `${year}-${String(month).padStart(2, "0")}-01`,
    to: `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`,
  };
}

function buildMonthLabelMap(
  months: string[],
): Map<string, { from: string; to: string; label: string }> {
  const map = new Map<string, { from: string; to: string; label: string }>();
  for (const month of months) {
    const bounds = monthKeyBounds(month);
    if (!bounds) {
      continue;
    }
    const label = formatMonth(month);
    map.set(label, { ...bounds, label });
  }
  return map;
}

export function ReportsPanel({
  tab,
  ...props
}: ReportsPanelProps & { tab: ReportsTabId }) {
  const [drilldown, setDrilldown] = useState<HeatmapCellSelection | null>(null);

  const content = (() => {
    switch (tab) {
      case "overview":
        return <OverviewPanel {...props} />;
      case "sales":
        return <SalesPanel {...props} />;
      case "products":
        return <ProductsPanel {...props} />;
      case "customers":
        return <CustomersPanel {...props} />;
      case "channels":
        return <ChannelsPanel {...props} />;
      default:
        return <OverviewPanel {...props} />;
    }
  })();

  return (
    <ReportDrilldownContext.Provider
      value={{ open: setDrilldown, range: props.salesHeatmap.range }}
    >
      {content}
      <HeatmapOrdersSheet
        selection={drilldown}
        onClose={() => setDrilldown(null)}
      />
    </ReportDrilldownContext.Provider>
  );
}