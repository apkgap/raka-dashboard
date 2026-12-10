"use client";

import {
  formatCount,
  formatMargin,
  formatTHB,
} from "@/lib/format";
import type {
  ActivityReport,
  ChannelReportRow,
  GradeReportRow,
  MonthlyReportRow,
  ProductReportRow,
  ReportSummary,
  TopCustomerReportRow,
} from "@/types/api";
import type {
  ConversionReport,
  CustomersAnalytics,
  MatrixReport,
  PaymentPoint,
  ProductScatterPoint,
} from "@/types/analytics";
import { StatCard } from "@/components/dashboard/stat-card";
import {
  ChannelBarChart,
  GradeBarChart,
  MonthlyTrendChart,
} from "@/components/reports/charts";
import {
  CategoryProfitChart,
  ChannelRevenueDonut,
  ConversionCard,
  CostRevenueScatterChart,
  CumulativeRevenueChart,
  CustomersPerMonthChart,
  LtvHistogram,
  MatrixHeatmap,
  MonthlyDeltaChart,
  NewRepeatDonut,
  NewVsRepeatChart,
  PaymentMethodChart,
  ProductScatterChart,
  TopCustomersBarChart,
  TopProductsBarChart,
  WeekdayOrdersChart,
} from "@/components/reports/analytics-charts";
import {
  ActivityCalendarHeatmap,
  WeekdayHourHeatmap,
} from "@/components/reports/heatmap";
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
} from "@/components/reports/tab-shell";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export type BaseReports = {
  summary: ReportSummary | null;
  monthly: MonthlyReportRow[];
  channels: ChannelReportRow[];
  grades: GradeReportRow[];
};

// Everything below is loaded the first time its tab is opened, then reused
// until the date range changes.
export type ReportsExtras = {
  payments: PaymentPoint[];
  activity: ActivityReport | null;
  scatter: ProductScatterPoint[];
  conversion: ConversionReport | null;
  matrixChannel: MatrixReport | null;
  matrixGrade: MatrixReport | null;
  customers: CustomersAnalytics | null;
  topCustomers: TopCustomerReportRow[];
  products: ProductReportRow[];
};

export type DatasetStates = Record<ReportsDatasetKey, DatasetState>;

export type ReportsPanelProps = {
  base: BaseReports;
  extras: ReportsExtras;
  states: DatasetStates;
};

function SummaryCards({ summary }: { summary: ReportSummary }) {
  return (
    <div data-testid="reports-panels-div-1" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="จำนวนออเดอร์"
        value={formatCount(summary.orders_count)}
        hint="ไม่นับออเดอร์ที่ยกเลิกหรือคืนเงิน"
      />
      <StatCard
        label="จำนวนสินค้า"
        value={formatCount(summary.qty_total)}
        hint="รวมทุกบรรทัดของออเดอร์"
      />
      <StatCard
        label="รายได้"
        value={formatTHB(summary.revenue_satang)}
        hint="ยอดขายหลังต่อรอง"
      />
      <StatCard
        label="ชำระแล้ว"
        value={formatTHB(summary.paid_satang)}
        hint="ยอดรับชำระจริง"
      />
      <StatCard
        label="ต้นทุน"
        value={formatTHB(summary.cost_satang)}
        hint="ต้นทุนสินค้าตาม snapshot"
      />
      <StatCard
        label="กำไร"
        value={formatTHB(summary.profit_satang)}
        hint={
          summary.legacy_profit_satang === null
            ? undefined
            : `กำไรเดิมจากสมุดงาน ${formatTHB(summary.legacy_profit_satang)}`
        }
      />
      <StatCard
        label="Margin"
        value={formatMargin(summary.margin_bp)}
        hint={`หลังหักค่าส่ง/ค่ากลางแล้ว · ตามไฟล์ ${formatMargin(summary.legacy_margin_bp)}`}
      />
      <StatCard
        label="จำนวนลูกค้า"
        value={formatCount(summary.customers_count)}
        hint="ลูกค้าที่มีออเดอร์ในช่วงนี้"
      />
    </div>
  );
}

function SummaryFallback() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>การ์ดสรุปยังโหลดไม่ได้</CardTitle>
        <CardDescription>
          กราฟด้านล่างยังใช้ได้ กดปุ่มรีเฟรชด้านบนเพื่อลองใหม่
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p data-testid="reports-panels-p-1" className="text-xs text-muted-foreground">
          /reports/summary ไม่ตอบกลับในช่วงนี้
        </p>
      </CardContent>
    </Card>
  );
}

function OverviewPanel({ base, extras, states }: ReportsPanelProps) {
  return (
    <>
      {base.summary ? <SummaryCards summary={base.summary} /> : <SummaryFallback />}

      <div data-testid="reports-panels-div-2" className="grid gap-4 xl:grid-cols-2">
        <MonthlyTrendChart rows={base.monthly} />
        <ChannelRevenueDonut rows={base.channels} />
      </div>

      <DatasetBoundary state={states.payments} label="วิธีชำระเงิน">
        <PaymentMethodChart rows={extras.payments} />
      </DatasetBoundary>

      <CaveatNote>
        heatmap สินค้า × เดือน ที่แผนข้อ 4 ระบุไว้ยังแสดงไม่ได้ เพราะ
        /reports/matrix รองรับเฉพาะเกรด ช่องทาง และประเภทลูกค้า
      </CaveatNote>
    </>
  );
}

function SalesPanel({ base, extras, states }: ReportsPanelProps) {
  return (
    <>
      <div data-testid="reports-panels-div-4" className="grid gap-4 xl:grid-cols-2">
        <DatasetBoundary state={states.activity} label="รายได้สะสม">
          {extras.activity ? (
            <CumulativeRevenueChart days={extras.activity.by_day} />
          ) : null}
        </DatasetBoundary>
        <MonthlyDeltaChart rows={base.monthly} />
        <DatasetBoundary state={states.scatter} label="สินค้าขายดี">
          <TopProductsBarChart rows={extras.scatter} />
        </DatasetBoundary>
        <DatasetBoundary state={states.scatter} label="สินค้า">
          <ProductScatterChart rows={extras.scatter} />
        </DatasetBoundary>
      </div>

      <DatasetBoundary state={states.conversion} label="อัตราปิดการขาย">
        {extras.conversion ? <ConversionCard data={extras.conversion} /> : null}
      </DatasetBoundary>

      <MonthlyReportTable rows={base.monthly} />
    </>
  );
}

function ChannelsPanel({ base, extras, states }: ReportsPanelProps) {
  return (
    <>
      <div data-testid="reports-panels-div-5" className="grid gap-4 xl:grid-cols-2">
        <ChannelBarChart rows={base.channels} />
        <ChannelRevenueDonut rows={base.channels} />
      </div>

      <div data-testid="reports-panels-div-6" className="grid gap-4 xl:grid-cols-2">
        <DatasetBoundary state={states.matrixChannel} label="เมทริกซ์ช่องทาง">
          {extras.matrixChannel ? (
            <MatrixHeatmap report={extras.matrixChannel} />
          ) : null}
        </DatasetBoundary>
        <DatasetBoundary state={states.payments} label="วิธีชำระเงิน">
          <PaymentMethodChart rows={extras.payments} />
        </DatasetBoundary>
      </div>

      <ChannelsReportTable rows={base.channels} />
    </>
  );
}

function ConditionsPanel({ base, extras, states }: ReportsPanelProps) {
  return (
    <>
      <GradeBarChart rows={base.grades} />

      <DatasetBoundary state={states.matrixGrade} label="เมทริกซ์เกรด">
        {extras.matrixGrade ? <MatrixHeatmap report={extras.matrixGrade} /> : null}
      </DatasetBoundary>

      <CaveatNote>
        จำนวนลูกค้าต่อเกรดนับจากตารางลูกค้าทั้งหมด ไม่ได้กรองตามช่วงวันที่
        (v_grade_summary) · เมทริกซ์ในแท็บนี้เป็นเกรด × เดือน เพราะ
        /reports/matrix ยังไม่รับคอลัมน์เป็นช่องทาง · กราฟกำไรเฉลี่ยต่อเกรดคุยง่าย
        และสแกตเตอร์เกรดต่อราคา × ส่วนลด ยังไม่มี endpoint ที่คืนค่านั้น
      </CaveatNote>

      <GradesReportTables rows={base.grades} />
    </>
  );
}

function CustomersPanel({ extras, states }: ReportsPanelProps) {
  return (
    <>
      <DatasetBoundary state={states.customers} label="ข้อมูลลูกค้า">
        {extras.customers ? (
          <div data-testid="reports-panels-div-7" className="grid gap-4 xl:grid-cols-2">
            <NewVsRepeatChart data={extras.customers} />
            <NewRepeatDonut data={extras.customers} />
            <LtvHistogram data={extras.customers} />
            <CustomersPerMonthChart data={extras.customers} />
          </div>
        ) : null}
      </DatasetBoundary>

      <DatasetBoundary state={states.topCustomers} label="ลูกค้ายอดสูงสุด">
        <TopCustomersBarChart rows={extras.topCustomers} />
      </DatasetBoundary>

      <DatasetBoundary state={states.topCustomers} label="ลูกค้ายอดสูงสุด">
        <TopCustomersTable rows={extras.topCustomers} />
      </DatasetBoundary>
    </>
  );
}

function ProductsPanel({ extras, states }: ReportsPanelProps) {
  return (
    <>
      <CaveatNote>
        products.cost_satang ยังไม่รู้ค่าของหลายแถว (นำเข้าเป็น 0)
        จึงไม่ใช้คิด margin ระดับสินค้า — กราฟและตารางในแท็บนี้ใช้ต้นทุนจาก
        order_items.line_cost_satang ซึ่งถูกต้อง
      </CaveatNote>

      <DatasetBoundary state={states.products} label="หมวดหมู่สินค้า">
        <CategoryProfitChart rows={extras.products} />
      </DatasetBoundary>

      <DatasetBoundary state={states.scatter} label="สินค้า">
        <CostRevenueScatterChart rows={extras.scatter} />
      </DatasetBoundary>

      <DatasetBoundary state={states.scatter} label="อันดับสินค้า">
        <ProductRankingTable rows={extras.scatter} />
      </DatasetBoundary>

      <DatasetBoundary state={states.products} label="หมวดหมู่สินค้า">
        <ProductsReportTable rows={extras.products} />
      </DatasetBoundary>
    </>
  );
}

function TimePanel({ extras, states }: ReportsPanelProps) {
  return (
    <>
      <DatasetBoundary state={states.activity} label="ปฏิทินยอดขาย">
        {extras.activity ? (
          <div data-testid="reports-panels-div-10" className="space-y-4">
            <ActivityCalendarHeatmap days={extras.activity.by_day} />
            <WeekdayOrdersChart days={extras.activity.by_day} />
            <CaveatNote>
              ข้อมูลรายชั่วโมงยังไม่มีสำหรับออเดอร์ที่นำเข้าจาก Excel
              เพราะเก็บมาแค่วัน (เวลาเป็น 00:00) จึงยังอ่าน heatmap
              วัน × ชั่วโมง ไม่ได้
            </CaveatNote>
            {extras.activity.has_time_data ? (
              <WeekdayHourHeatmap buckets={extras.activity.by_weekday_hour} />
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>ช่วงเวลาที่ปิดการขาย</CardTitle>
                  <CardDescription>
                    ยังวาด heatmap รายชั่วโมงไม่ได้ เพราะออเดอร์ที่นำเข้าจาก
                    Excel ไม่มีเวลาขาย บันทึกเป็นวันเท่านั้น
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p data-testid="reports-panels-p-2" className="text-sm text-muted-foreground">
                    heatmap รายชั่วโมงจะเริ่มแสดงเมื่อมีออเดอร์ที่บันทึกผ่าน POS
                    ซึ่งเก็บเวลาไว้
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        ) : null}
      </DatasetBoundary>
    </>
  );
}

export function ReportsPanel({
  tab,
  ...props
}: ReportsPanelProps & { tab: ReportsTabId }) {
  switch (tab) {
    case "overview":
      return <OverviewPanel {...props} />;
    case "sales":
      return <SalesPanel {...props} />;
    case "channels":
      return <ChannelsPanel {...props} />;
    case "conditions":
      return <ConditionsPanel {...props} />;
    case "customers":
      return <CustomersPanel {...props} />;
    case "products":
      return <ProductsPanel {...props} />;
    case "time":
      return <TimePanel {...props} />;
    default:
      return <OverviewPanel {...props} />;
  }
}