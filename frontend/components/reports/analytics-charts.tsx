"use client";

import { useMemo } from "react";

import { BarsChart } from "@/components/charts/bars";
import { DonutShare } from "@/components/charts/donut";
import { GridHeatmap, type HeatCell, type HeatKey } from "@/components/charts/heatmap";
import { AreaTrend } from "@/components/charts/area-trend";
import { ComboChart } from "@/components/charts/combo";
import { Histogram } from "@/components/charts/histogram";
import { LineChartTrend } from "@/components/charts/line-trend";
import { ScatterPlot } from "@/components/charts/scatter";
import { StackedBars } from "@/components/charts/stacked-bars";
import { WaterfallChart } from "@/components/charts/waterfall";
import { formatCount, formatMonth } from "@/lib/format";
import type {
  ActivityDayPoint,
  ChannelReportRow,
  MonthlyReportRow,
  ProductReportRow,
  TopCustomerReportRow,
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

// Every chart in the reports tabs is a thin translation from an API payload to
// one form of the chart kit. No colour, no currency formatting and no card
// chrome lives here (docs/chart-kit.md).

export function ChannelRevenueDonut({ rows }: { rows: ChannelReportRow[] }) {
  return (
    <DonutShare
      title="สัดส่วนรายได้ตามช่องทาง"
      description="นับจากยอดขายหลังต่อรองของช่องทางที่ลูกค้าเลือกตอนสั่ง"
      valueKind="baht"
      rows={rows.map((row) => ({
        label: row.channel_label,
        value: row.revenue_satang,
      }))}
    />
  );
}

export function NewRepeatDonut({ data }: { data: CustomersAnalytics }) {
  return (
    <DonutShare
      title="ลูกค้าซื้อครั้งเดียวเทียบซื้อซ้ำ"
      description="นับจากจำนวนออเดอร์ต่อคนในช่วงที่เลือก"
      rows={[
        { label: "ซื้อครั้งเดียว", value: Number(data.one_time_customers) },
        { label: "ซื้อซ้ำ", value: Number(data.repeat_customers) },
      ]}
    />
  );
}

export function NewVsRepeatChart({ data }: { data: CustomersAnalytics }) {
  const rows = useMemo(
    () =>
      data.new_vs_repeat.map((point) => ({
        label: formatMonth(point.month),
        values: [Number(point.new), Number(point.repeat)],
      })),
    [data.new_vs_repeat],
  );

  return (
    <StackedBars
      title="ลูกค้าใหม่เทียบลูกค้าซื้อซ้ำ"
      description={`ซื้อซ้ำ ${formatCount(data.repeat_customers)} คน · ซื้อครั้งเดียว ${formatCount(data.one_time_customers)} คน`}
      rows={rows}
      series={[
        { label: "ลูกค้าใหม่", valueKind: "count" },
        { label: "ลูกค้าซื้อซ้ำ", valueKind: "count" },
      ]}
    />
  );
}

export function LtvBucketChart({ data }: { data: CustomersAnalytics }) {
  const rows = useMemo(
    () =>
      data.ltv_buckets.map((bucket) => ({
        label: bucket.label,
        values: [Number(bucket.count)],
      })),
    [data.ltv_buckets],
  );

  return (
    <BarsChart
      title="การกระจายมูลค่าลูกค้า"
      description="ยอดซื้อสะสมต่อคนในช่วงที่เลือก แบ่งเป็นชั้นตามที่ API กำหนด (หน่วยบาท)"
      rows={rows}
      series={[{ label: "จำนวนลูกค้า", valueKind: "count" }]}
      sort="none"
      labelWidth={96}
    />
  );
}

export function CumulativeRevenueChart({ days }: { days: ActivityDayPoint[] }) {
  const points = useMemo(() => {
    let running = 0;
    return days.map((day) => {
      running += day.revenue_satang;
      return { x: day.day.slice(5), y: running };
    });
  }, [days]);

  return (
    <AreaTrend
      title="รายได้สะสมตามวัน"
      description="ยอดขายสะสมจากวันแรกของช่วง — เห็นว่าช่วงไหนเร่ง ช่วงไหนแบน"
      points={points}
      label="รายได้สะสม"
      valueKind="baht"
      minPoints={6}
    />
  );
}

export function ProductScatterChart({ rows }: { rows: ProductScatterPoint[] }) {
  const points = useMemo(
    () =>
      rows.slice(0, 60).map((row) => ({
        label: row.name,
        x: Number(row.units),
        y: row.revenue_satang,
        size: row.margin_bp / 100,
      })),
    [rows],
  );

  return (
    <ScatterPlot
      title="ชิ้นที่ขายได้ เทียบรายได้"
      description="จุดขวาสูงคือขายหลายชิ้นและได้เงินมาก"
      rows={points}
      xLabel="ชิ้น"
      yLabel="รายได้"
      xKind="count"
      yKind="baht"
      sizeLabel="margin % ของสินค้า"
      height="lg"
    />
  );
}

export function CostRevenueScatterChart({
  rows,
}: {
  rows: ProductScatterPoint[];
}) {
  const points = useMemo(
    () =>
      rows.slice(0, 80).map((row) => ({
        label: row.name,
        x: row.cost_satang,
        y: row.revenue_satang,
        size: Number(row.units),
      })),
    [rows],
  );

  return (
    <ScatterPlot
      title="ต้นทุนเทียบรายได้ต่อสินค้า"
      description="จุดที่อยู่ใต้เส้นทแยงคือขายได้มากกว่าต้นทุน · ต้นทุนมาจาก order_items"
      rows={points}
      xLabel="ต้นทุน"
      yLabel="รายได้"
      xKind="baht"
      yKind="baht"
      sizeLabel="จำนวนชิ้นที่ขายได้"
      height="lg"
    />
  );
}

export function PaymentMethodChart({ rows }: { rows: PaymentPoint[] }) {
  const bars = useMemo(
    () =>
      rows.map((row) => ({
        label: row.label,
        values: [Number(row.orders_count)],
      })),
    [rows],
  );

  return (
    <BarsChart
      title="เงินเข้าช่องทางไหน"
      description="จำนวนออเดอร์ตามวิธีชำระ"
      rows={bars}
      series={[{ label: "ออเดอร์", valueKind: "count" }]}
      orientation="horizontal"
      labelWidth={120}
    />
  );
}

export function ConversionCard({ data }: { data: ConversionReport }) {
  const rows = useMemo(
    () =>
      data.by_disposition.map((row) => ({
        label: row.label,
        values: [Number(row.count)],
      })),
    [data.by_disposition],
  );

  return (
    <BarsChart
      title="อัตราปิดการขาย"
      description={`ปิดได้ ${formatCount(data.orders)} · ไม่ปิด ${formatCount(
        data.dispositions,
      )} · อัตราปิด ${(data.conversion_bp / 100).toFixed(1)}%`}
      rows={rows}
      series={[{ label: "จำนวนแชท", valueKind: "count" }]}
      orientation="horizontal"
      labelWidth={150}
      emptyMessage="ยังไม่มีเหตุการณ์ที่ไม่ปิดการขายในช่วงนี้"
    />
  );
}

export function MatrixHeatmap({ report }: { report: MatrixReport }) {
  const cells = useMemo<HeatCell[]>(() => {
    const merged = new Map<string, { revenue: number; orders: number }>();
    for (const cell of report.cells) {
      const key = `${cell.row}|${cell.col}`;
      const current = merged.get(key) ?? { revenue: 0, orders: 0 };
      current.revenue += cell.revenue_satang;
      current.orders += cell.orders_count;
      merged.set(key, current);
    }
    return [...merged.entries()].map(([key, value]) => {
      const [row, col] = key.split("|");
      return {
        row,
        col,
        value: value.revenue,
        text: formatCount(value.orders),
        note: `${formatCount(value.orders)} ออเดอร์`,
      };
    });
  }, [report.cells]);

  const rows = useMemo<HeatKey[]>(
    () => report.rows.map((row) => ({ key: row.key, label: row.label })),
    [report.rows],
  );
  const cols = useMemo<HeatKey[]>(
    () => report.cols.map((col) => ({ key: col.key, label: formatMonth(col.key) })),
    [report.cols],
  );

  return (
    <GridHeatmap
      title="เมทริกซ์เงื่อนไข × เดือน"
      description="สีเข้ม = รายได้มากในช่องนั้น · ตัวเลขในช่องคือจำนวนออเดอร์"
      rows={rows}
      cols={cols}
      cells={cells}
      valueKind="baht"
      rowWidth={150}
      emptyMessage="ยังไม่มีข้อมูลพอสำหรับเมทริกซ์"
    />
  );
}

export function TopProductsBarChart({ rows }: { rows: ProductScatterPoint[] }) {
  const bars = useMemo(
    () =>
      [...rows]
        .sort((left, right) => right.revenue_satang - left.revenue_satang)
        .slice(0, 10)
        .map((row) => ({ label: row.name, values: [row.revenue_satang] })),
    [rows],
  );

  return (
    <BarsChart
      title="สินค้าขายดี 10 อันดับ"
      description="เรียงตามรายได้ในช่วงที่เลือก"
      rows={bars}
      series={[{ label: "รายได้", valueKind: "baht" }]}
      orientation="horizontal"
      labelWidth={140}
      height="lg"
    />
  );
}

export function TopCustomersBarChart({
  rows,
}: {
  rows: TopCustomerReportRow[];
}) {
  const bars = useMemo(
    () =>
      [...rows]
        .sort((left, right) => right.revenue_satang - left.revenue_satang)
        .slice(0, 10)
        .map((row) => ({ label: row.name, values: [row.revenue_satang] })),
    [rows],
  );

  return (
    <BarsChart
      title="ลูกค้ายอดสูงสุด 10 ราย"
      description="รายได้ตลอดชีพในช่วงที่เลือก"
      rows={bars}
      series={[{ label: "รายได้", valueKind: "baht" }]}
      orientation="horizontal"
      labelWidth={140}
      height="lg"
    />
  );
}

export function CategoryProfitChart({ rows }: { rows: ProductReportRow[] }) {
  const bars = useMemo(() => {
    const byCategory = new Map<
      string,
      { label: string; revenue: number; profit: number }
    >();
    for (const row of rows) {
      const entry =
        byCategory.get(row.category) ??
        { label: row.category, revenue: 0, profit: 0 };
      entry.revenue += row.revenue_satang;
      entry.profit += row.profit_satang;
      byCategory.set(row.category, entry);
    }
    return [...byCategory.values()].map((entry) => ({
      label: entry.label,
      values: [entry.revenue, entry.profit],
    }));
  }, [rows]);

  return (
    <BarsChart
      title="รายได้และกำไรตามหมวดหมู่"
      description="รวมทุกแบรนด์ในหมวดเดียวกัน"
      rows={bars}
      series={[
        { label: "รายได้", valueKind: "baht" },
        { label: "กำไร", valueKind: "baht" },
      ]}
      height="lg"
      emptyMessage="ยังไม่มีข้อมูลหมวดหมู่ในช่วงนี้"
    />
  );
}

export function CustomersPerMonthChart({ data }: { data: CustomersAnalytics }) {
  const bars = useMemo(
    () =>
      data.new_vs_repeat.map((point) => ({
        label: formatMonth(point.month),
        values: [Number(point.customers)],
      })),
    [data.new_vs_repeat],
  );

  return (
    <BarsChart
      title="จำนวนลูกค้าต่อเดือน"
      description="คนที่มีออเดอร์ในเดือนนั้น (นับคนละครั้งต่อเดือน)"
      rows={bars}
      series={[{ label: "ลูกค้า", valueKind: "count" }]}
      sort="none"
    />
  );
}

const WEEKDAY_SHORT = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];

export function WeekdayOrdersChart({ days }: { days: ActivityDayPoint[] }) {
  const bars = useMemo(() => {
    const totals = Array.from({ length: 7 }, () => 0);
    for (const day of days) {
      const date = new Date(`${day.day}T00:00:00`);
      if (Number.isNaN(date.getTime())) {
        continue;
      }
      const index = (date.getDay() + 6) % 7; // Monday first, like the calendar.
      totals[index] += day.orders_count;
    }
    return totals.map((orders, index) => ({
      label: WEEKDAY_SHORT[index],
      values: [orders],
    }));
  }, [days]);

  return (
    <BarsChart
      title="ออเดอร์ตามวันในสัปดาห์"
      description="รวมทั้งช่วงที่เลือก · ใช้ได้แม้ออเดอร์ไม่มีเวลา"
      rows={bars}
      series={[{ label: "ออเดอร์", valueKind: "count" }]}
      sort="none"
    />
  );
}

// ---------------------------------------------------------------------------
// Charts added with the kit: the waterfall, the revenue × margin combo, the
// month-over-month growth line and the order-size histogram.
// ---------------------------------------------------------------------------

export function ProfitWaterfallChart({
  summary,
}: {
  summary: ReportSummaryWithCosts;
}) {
  const steps = useMemo(() => {
    const shipping = summary.shipping_actual_satang;
    const fees = summary.fees_satang;
    return [
      { label: "รายได้", delta: summary.revenue_satang },
      { label: "ค่าส่งที่เก็บลูกค้า", delta: summary.shipping_paid_satang ?? 0 },
      { label: "ต้นทุน", delta: -summary.cost_satang },
      { label: "ค่าส่งจริง", delta: -(shipping ?? 0) },
      { label: "ค่าธรรมเนียม", delta: -(fees ?? 0) },
      { label: "กำไร", delta: 0, total: summary.profit_satang },
    ];
  }, [summary]);

  const missing =
    summary.shipping_actual_satang === undefined ||
    summary.shipping_paid_satang === undefined ||
    summary.fees_satang === undefined;

  return (
    <WaterfallChart
      title="จากรายได้ถึงกำไร"
      description="ไล่บวก/ลบทีละขั้น: รายได้ → ค่าส่งที่เก็บลูกค้า → ต้นทุน → ค่าส่งจริง → ค่าธรรมเนียม → กำไร"
      steps={steps}
      caveat={
        missing
          ? "/reports/summary ยังไม่แยกค่าส่งจริงและค่าธรรมเนียม รวมถึงยอดค่าส่งที่ลูกค้าจ่าย ซึ่งถูกบวกเข้า profit — ถ้าผลรวมไม่เท่ากับกำไร ระบบจะแสดงส่วนต่างไว้ให้เห็น"
          : undefined
      }
    />
  );
}

export function RevenueMarginComboChart({
  rows,
}: {
  rows: MonthlyReportRow[];
}) {
  const data = useMemo(
    () =>
      rows.map((row) => ({
        x: formatMonth(row.month),
        bar: row.revenue_satang,
        line: row.margin_bp / 100,
      })),
    [rows],
  );

  return (
    <ComboChart
      title="รายได้กับ margin ไปทางเดียวกันไหม"
      description="แท่ง = รายได้ (แกนซ้าย) · เส้น = margin หลังหักค่าส่ง/ค่ากลาง (แกนขวา)"
      rows={data}
      barLabel="รายได้"
      lineLabel="Margin %"
      barKind="baht"
      lineKind="percent"
    />
  );
}

export function GrowthRateLineChart({ rows }: { rows: MonthlyReportRow[] }) {
  const points = useMemo(() => {
    const built: { x: string; y: number }[] = [];
    for (let index = 1; index < rows.length; index += 1) {
      const previous = rows[index - 1].revenue_satang;
      if (previous === 0) {
        continue;
      }
      built.push({
        x: formatMonth(rows[index].month),
        y: Number(
          (((rows[index].revenue_satang - previous) / previous) * 100).toFixed(1),
        ),
      });
    }
    return built;
  }, [rows]);

  return (
    <LineChartTrend
      title="อัตราการเติบโตของรายได้"
      description="เปอร์เซ็นต์เทียบเดือนก่อนหน้า · ค่าติดลบคือรายได้ลดลง"
      points={points}
      label="Δ รายได้"
      valueKind="percent"
      caveat="เดือนแรกของช่วงไม่มีเดือนก่อนหน้า จึงไม่มีการคำนวณอัตราเติบโต"
    />
  );
}

export function OrderSizeHistogram({
  report,
  notReady = false,
}: {
  report: OrderHistogramReport | null;
  notReady?: boolean;
}) {
  return (
    <Histogram
      title="ลูกค้าส่วนใหญ่จ่ายเท่าไรต่อออเดอร์"
      description="การกระจุกตัวของยอดออเดอร์หลังต่อรอง (บวกค่าส่งที่ลูกค้าจ่าย)"
      bins={report?.items}
      binCount={report?.bins ?? 12}
      valueKind="baht"
      emptyMessage={
        notReady ? "endpoint ยังไม่พร้อม" : "ยังไม่มีออเดอร์ในช่วงนี้"
      }
      caveat={
        notReady
          ? "/reports/histogram ยังไม่ถูกเพิ่มใน backend — การ์ดนี้จะแสดงทันทีเมื่อ endpoint พร้อม"
          : undefined
      }
    />
  );
}

