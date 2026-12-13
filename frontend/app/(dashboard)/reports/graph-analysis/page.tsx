"use client";

import { useEffect, useMemo, useState } from "react";
import {
  RiCalendarEventLine,
  RiDashboard2Line,
  RiDownload2Line,
  RiGroupLine,
  RiLineChartLine,
  RiMoneyDollarCircleLine,
  RiRefreshLine,
  RiTrophyLine,
  RiTruckLine,
} from "@remixicon/react";

import { BarsChart } from "@/components/charts/bars";
import { DonutShare } from "@/components/charts/donut";
import { HeatmapCard } from "@/components/charts/heatmap-card";
import { LineChartTrend } from "@/components/charts/line-trend";
import { StackedBars } from "@/components/charts/stacked-bars";
import {
  DateRangeFilter,
  type RangePreset,
} from "@/components/dashboard/date-range-filter";
import { orderStatusLabels } from "@/components/dashboard/order-status";
import { StatCard } from "@/components/dashboard/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import {
  NewVsRepeatChart,
  TopCustomersBarChart,
} from "@/components/reports/analytics-charts";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
import {
  getCustomersAnalytics,
  getSalesHeatmap,
  type SalesHeatmapReport,
} from "@/lib/api/analytics";
import {
  getChannelsReport,
  getMonthlyReport,
  getOrderStatusReport,
  getProductsReport,
  getReportSummary,
  getTopCustomersReport,
} from "@/lib/api/reports";
import { isRangeInvalid, resolveRange } from "@/lib/date-range";
import {
  formatCount,
  formatMargin,
  formatMonth,
  formatTHB,
} from "@/lib/format";
import type {
  ChannelReportRow,
  MonthlyReportRow,
  OrderStatusReport,
  ProductReportRow,
  ReportSummary,
  TopCustomerReportRow,
} from "@/types/api";
import type { CustomersAnalytics } from "@/types/analytics";

type Dataset<T> = { data: T | null; loading: boolean };

const TABS = [
  { id: "overview", label: "ภาพรวม", icon: RiDashboard2Line },
  { id: "monthly", label: "ยอดขายรายเดือน", icon: RiLineChartLine },
  { id: "heatmap", label: "ปฏิทินยอดขาย", icon: RiCalendarEventLine },
  { id: "profit", label: "กำไรสุทธิ", icon: RiMoneyDollarCircleLine },
  { id: "status", label: "สถานะออเดอร์", icon: RiRefreshLine },
  { id: "delivery", label: "การจัดส่ง", icon: RiTruckLine },
  { id: "products", label: "สินค้าขายดี", icon: RiTrophyLine },
  { id: "customers", label: "ลูกค้า", icon: RiGroupLine },
] as const;

type TabId = (typeof TABS)[number]["id"];

function Loading({ height = "h-72" }: { height?: string }) {
  return <Skeleton data-testid="reports-graph-analysis-Skeleton-1" id="reports-graph-analysis-Skeleton-1" className={height} />;
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadCsv(name: string, header: string[], rows: (string | number)[][]) {
  const body = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
  const blob = new Blob(["\uFEFF" + body], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function GraphAnalysisPage() {
  const canSeeMargin = useCanSeeMargin();

  const [preset, setPreset] = useState<RangePreset>("30d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState<TabId>("overview");

  const invalid = isRangeInvalid(preset, customFrom, customTo);
  const range = useMemo(
    () => (invalid ? null : resolveRange(preset, customFrom, customTo)),
    [invalid, preset, customFrom, customTo],
  );

  const [summary, setSummary] = useState<Dataset<ReportSummary>>({
    data: null,
    loading: true,
  });
  const [monthly, setMonthly] = useState<Dataset<MonthlyReportRow[]>>({
    data: null,
    loading: true,
  });
  const [channels, setChannels] = useState<Dataset<ChannelReportRow[]>>({
    data: null,
    loading: true,
  });
  const [products, setProducts] = useState<Dataset<ProductReportRow[]>>({
    data: null,
    loading: true,
  });
  const [topCustomers, setTopCustomers] = useState<Dataset<TopCustomerReportRow[]>>({
    data: null,
    loading: true,
  });
  const [status, setStatus] = useState<Dataset<OrderStatusReport>>({
    data: null,
    loading: true,
  });
  const [customers, setCustomers] = useState<Dataset<CustomersAnalytics>>({
    data: null,
    loading: true,
  });
  const [heatmap, setHeatmap] = useState<Dataset<SalesHeatmapReport>>({
    data: null,
    loading: true,
  });

  useEffect(() => {
    if (!range) {
      return;
    }
    const controller = new AbortController();
    const signal = controller.signal;

    const load = <T,>(
      setState: (value: Dataset<T>) => void,
      request: (signal: AbortSignal) => Promise<T>,
    ) => {
      setState({ data: null, loading: true });
      request(signal)
        .then((data) => {
          if (!signal.aborted) setState({ data, loading: false });
        })
        .catch(() => {
          if (!signal.aborted) setState({ data: null, loading: false });
        });
    };

    load(setSummary, (s) => getReportSummary(range, s));
    load(setMonthly, (s) => getMonthlyReport(range, s).then((r) => r.items));
    load(setChannels, (s) => getChannelsReport(range, s).then((r) => r.items));
    load(setProducts, (s) => getProductsReport(range, s).then((r) => r.items));
    load(setTopCustomers, (s) =>
      getTopCustomersReport(range, s).then((r) => r.items),
    );
    load(setStatus, (s) => getOrderStatusReport(range, s));
    load(setCustomers, (s) => getCustomersAnalytics(range, s));
    load(setHeatmap, (s) => getSalesHeatmap("day", range, s));

    return () => controller.abort();
  }, [range, reloadKey]);

  const months = monthly.data ?? [];
  const monthBars = months.map((row) => ({
    label: formatMonth(row.month),
    values: [row.revenue_satang],
  }));
  const monthStack = months.map((row) => ({
    label: formatMonth(row.month),
    values: [row.revenue_satang, row.cost_satang],
  }));
  const monthOrders = months.map((row) => ({
    label: formatMonth(row.month),
    values: [row.orders_count],
  }));
  const statusRows = (status.data?.items ?? []).map((row) => ({
    label: orderStatusLabels[row.status] ?? row.status,
    value: Number(row.orders_count),
  }));
  const channelRows = (channels.data ?? []).map((row) => ({
    label: row.channel_label,
    value: Number(row.revenue_satang),
  }));
  const channelBars = (channels.data ?? []).map((row) => ({
    label: row.channel_label,
    values: [row.orders_count],
  }));
  const productBars = (products.data ?? [])
    .map((row) => ({
      label: `${row.category}${row.brand ? ` · ${row.brand}` : ""}`,
      values: [row.revenue_satang],
    }))
    .slice(0, 10);
  const heatmapPeriods = (heatmap.data?.cells ?? [])
    .filter((cell) => typeof cell.day === "string")
    .map((cell) => ({
      key: cell.day as string,
      orders_count: Number(cell.orders_count),
      revenue_satang: Number(cell.revenue_satang),
    }));

  const averageOrder =
    summary.data && summary.data.orders_count > 0
      ? summary.data.revenue_satang / summary.data.orders_count
      : 0;

  const exportActiveTab = () => {
    if (!range) return;
    const stamp = `${range.from}_${range.to}`;
    if (tab === "monthly" || tab === "overview") {
      downloadCsv(
        `monthly-${stamp}`,
        ["month", "orders", "qty", "revenue_satang", "paid_satang", "cost_satang", "profit_satang"],
        months.map((row) => [
          row.month,
          row.orders_count,
          row.qty_total,
          row.revenue_satang,
          row.paid_satang,
          row.cost_satang,
          row.profit_satang,
        ]),
      );
      return;
    }
    if (tab === "status") {
      downloadCsv(
        `order-status-${stamp}`,
        ["status", "orders_count", "revenue_satang"],
        (status.data?.items ?? []).map((row) => [
          orderStatusLabels[row.status] ?? row.status,
          row.orders_count,
          row.revenue_satang,
        ]),
      );
      return;
    }
    if (tab === "delivery") {
      downloadCsv(
        `delivery-${stamp}`,
        ["channel", "orders_count", "revenue_satang"],
        (channels.data ?? []).map((row) => [
          row.channel_label,
          row.orders_count,
          row.revenue_satang,
        ]),
      );
      return;
    }
    if (tab === "products") {
      downloadCsv(
        `products-${stamp}`,
        ["category", "brand", "orders", "qty", "revenue_satang", "cost_satang", "profit_satang"],
        (products.data ?? []).map((row) => [
          row.category,
          row.brand,
          row.orders_count,
          row.qty_total,
          row.revenue_satang,
          row.cost_satang,
          row.profit_satang,
        ]),
      );
      return;
    }
    if (tab === "customers") {
      downloadCsv(
        `customers-${stamp}`,
        ["name", "orders_count", "revenue_satang", "last_purchase_on"],
        (topCustomers.data ?? []).map((row) => [
          row.name,
          row.orders_count,
          row.revenue_satang,
          row.last_purchase_on ?? "",
        ]),
      );
      return;
    }
    downloadCsv(
      `heatmap-${stamp}`,
      ["day", "orders_count", "revenue_satang"],
      heatmapPeriods.map((row) => [row.key, row.orders_count, row.revenue_satang]),
    );
  };

  return (
    <div id="reports-graph-analysis-div-1" data-testid="reports-graph-analysis-div-1" className="space-y-4">
      <PageHeader
        title="วิเคราะห์กราฟ"
        description="ยอดขาย · สินค้า · ลูกค้า"
        actions={
          <>
            <Button
              id="reports-graph-analysis-button-2"
              data-testid="reports-graph-analysis-button-2"
              variant="ghost"
              size="sm"
              onClick={() => setReloadKey((value) => value + 1)}
              disabled={invalid}
            >
              <RiRefreshLine className="h-4 w-4" />
              รีเฟรช
            </Button>
            <Button
              id="reports-graph-analysis-button-1"
              data-testid="reports-graph-analysis-button-1"
              variant="outline"
              size="sm"
              onClick={exportActiveTab}
              disabled={invalid}
            >
              <RiDownload2Line className="h-4 w-4" />
              Export CSV
            </Button>
          </>
        }
      />

      <Card className="reports-graph-analysis-card-1" id="reports-graph-analysis-card-1" data-testid="reports-graph-analysis-card-1">
        <CardContent data-testid="reports-graph-analysis-CardContent-1" id="reports-graph-analysis-CardContent-1" className="space-y-2 pt-6">
          <DateRangeFilter
            preset={preset}
            onPresetChange={setPreset}
            customFrom={customFrom}
            customTo={customTo}
            onCustomFromChange={setCustomFrom}
            onCustomToChange={setCustomTo}
            invalid={invalid}
          />
          <p id="reports-graph-analysis-p-1" data-testid="reports-graph-analysis-p-1" className="text-xs text-muted-foreground">
            เลือกช่วงเวลาแล้วทุกแท็บด้านล่างเปลี่ยนตาม · วันที่อ้างอิงจากวันขาย
          </p>
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={(value) => setTab(value as TabId)}>
        <TabsList id="reports-graph-analysis-tabslist-1" data-testid="reports-graph-analysis-tabslist-1" className="flex h-auto flex-wrap justify-start gap-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <TabsTrigger
              key={id}
              id={`reports-graph-analysis-tab-${id}`}
              data-testid={`reports-graph-analysis-tab-${id}`}
              value={id}
              className="gap-1.5"
            >
              <Icon className="h-4 w-4" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent data-testid="reports-graph-analysis-TabsContent-1" id="reports-graph-analysis-TabsContent-1" value="overview" className="space-y-4">
          <div id="reports-graph-analysis-div-2" data-testid="reports-graph-analysis-div-2" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="ยอดขายรวม" value={formatTHB(summary.data?.revenue_satang ?? 0)} hint="ยอดหลังต่อรอง" />
            <StatCard label="ออเดอร์ทั้งหมด" value={formatCount(summary.data?.orders_count ?? 0)} hint="ไม่นับยกเลิก/คืนเงิน" />
            <StatCard label="ค่าเฉลี่ยต่อออเดอร์" value={formatTHB(averageOrder)} hint="รายได้หารจำนวนออเดอร์" />
            <StatCard label="ชำระแล้ว" value={formatTHB(summary.data?.paid_satang ?? 0)} hint="รับเงินจริง" />
          </div>
          {monthly.loading ? (
            <Loading />
          ) : (
            <BarsChart
              title="ยอดขายตามเดือน"
              description="รายได้หลังต่อรองของแต่ละเดือนในช่วงที่เลือก"
              rows={monthBars}
              series={[{ label: "รายได้", valueKind: "baht" }]}
              sort="none"
              height="md"
            />
          )}
          {channels.loading ? (
            <Loading height="h-60" />
          ) : (
            <DonutShare
              title="สัดส่วนรายได้ตามช่องทาง"
              description="ช่องทางส่งของออเดอร์ในช่วงที่เลือก"
              rows={channelRows}
              valueKind="baht"
              height="sm"
            />
          )}
        </TabsContent>

        <TabsContent data-testid="reports-graph-analysis-TabsContent-2" id="reports-graph-analysis-TabsContent-2" value="monthly" className="space-y-4">
          {monthly.loading ? (
            <Loading />
          ) : (
            <LineChartTrend
              title="ยอดขายตามช่วงเวลา"
              description="รายได้ต่อเดือน เรียงตามเวลา"
              points={months.map((row) => ({ x: formatMonth(row.month), y: row.revenue_satang }))}
              label="รายได้"
              valueKind="baht"
              height="lg"
            />
          )}
          {monthly.loading ? (
            <Loading height="h-60" />
          ) : (
            <BarsChart
              title="จำนวนออเดอร์ตามเดือน"
              description="นับเฉพาะออเดอร์ที่ปิดการขาย"
              rows={monthOrders}
              series={[{ label: "ออเดอร์", valueKind: "count" }]}
              sort="none"
              height="sm"
            />
          )}
        </TabsContent>

        <TabsContent data-testid="reports-graph-analysis-TabsContent-3" id="reports-graph-analysis-TabsContent-3" value="heatmap" className="space-y-4">
          {heatmap.loading ? (
            <Loading height="h-96" />
          ) : (
            <HeatmapCard
              title="ปฏิทินยอดขาย"
              description="จุดต่อวัน = จำนวนออเดอร์หรือรายได้ ยิ่งเข้มยิ่งมาก"
              periods={heatmapPeriods}
              periodGrain="day"
              range={range ?? undefined}
              emptyMessage="ยังไม่มีข้อมูลยอดขายในช่วงนี้"
            />
          )}
        </TabsContent>

        <TabsContent data-testid="reports-graph-analysis-TabsContent-4" id="reports-graph-analysis-TabsContent-4" value="profit" className="space-y-4">
          {!canSeeMargin ? (
            <Card className="reports-graph-analysis-card-2" id="reports-graph-analysis-card-2" data-testid="reports-graph-analysis-card-2">
              <CardHeader data-testid="reports-graph-analysis-CardHeader-1" id="reports-graph-analysis-CardHeader-1" className="reports-graph-analysis-CardHeader-1">
                <CardTitle data-testid="reports-graph-analysis-CardTitle-1" id="reports-graph-analysis-CardTitle-1" className="reports-graph-analysis-CardTitle-1">กำไรสุทธิเห็นได้เฉพาะ owner</CardTitle>
              </CardHeader>
              <CardContent data-testid="reports-graph-analysis-CardContent-2" id="reports-graph-analysis-CardContent-2" className="reports-graph-analysis-CardContent-2">
                <p id="reports-graph-analysis-p-2" data-testid="reports-graph-analysis-p-2" className="text-sm text-muted-foreground">
                  ต้นทุนและกำไรถูกตัดออกจาก API สำหรับบทบาทอื่น จึงไม่มีตัวเลขให้วาดในแท็บนี้
                </p>
              </CardContent>
            </Card>
          ) : (
            <>
              <div id="reports-graph-analysis-div-3" data-testid="reports-graph-analysis-div-3" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="รายได้" value={formatTHB(summary.data?.revenue_satang ?? 0)} hint="ยอดหลังต่อรอง" />
                <StatCard label="ต้นทุนรวม" value={formatTHB(summary.data?.cost_satang ?? 0)} hint="ต้นทุนสินค้าตาม snapshot" />
                <StatCard label="กำไรสุทธิ" value={formatTHB(summary.data?.profit_satang ?? 0)} hint="หลังหักต้นทุน ค่าส่ง ค่าธรรมเนียม" />
                <StatCard label="Margin" value={formatMargin(summary.data?.margin_bp ?? 0)} hint="กำไรหารรายได้" />
              </div>
              {monthly.loading ? (
                <Loading />
              ) : (
                <StackedBars
                  title="รายได้เทียบต้นทุนตามเดือน"
                  description="แท่งซ้อนต่อเดือน · ชั้นบนคือรายได้ ชั้นล่างคือต้นทุน"
                  rows={monthStack}
                  series={[
                    { label: "รายได้", valueKind: "baht" },
                    { label: "ต้นทุน", valueKind: "baht" },
                  ]}
                  labelWidth={80}
                  height="md"
                />
              )}
            </>
          )}
        </TabsContent>

        <TabsContent data-testid="reports-graph-analysis-TabsContent-5" id="reports-graph-analysis-TabsContent-5" value="status" className="space-y-4">
          {status.loading ? (
            <Loading height="h-60" />
          ) : (
            <DonutShare
              title="สัดส่วนสถานะคำสั่งซื้อ"
              description={`ทั้งหมด ${formatCount(status.data?.total ?? 0)} ออเดอร์ในช่วงที่เลือก`}
              rows={statusRows}
              valueKind="count"
              height="sm"
            />
          )}
        </TabsContent>

        <TabsContent data-testid="reports-graph-analysis-TabsContent-6" id="reports-graph-analysis-TabsContent-6" value="delivery" className="space-y-4">
          {channels.loading ? (
            <Loading height="h-60" />
          ) : (
            <DonutShare
              title="สัดส่วนรูปแบบการจัดส่ง"
              description="นับเป็นจำนวนออเดอร์ ไม่ใช่จำนวนเงิน"
              rows={(channels.data ?? []).map((row) => ({ label: row.channel_label, value: Number(row.orders_count) }))}
              valueKind="count"
              height="sm"
            />
          )}
          {channels.loading ? (
            <Loading />
          ) : (
            <BarsChart
              title="จำนวนออเดอร์ต่อช่องทาง"
              description="เรียงจากมากไปน้อย"
              rows={channelBars}
              series={[{ label: "ออเดอร์", valueKind: "count" }]}
              orientation="horizontal"
              labelWidth={150}
              height="sm"
            />
          )}
        </TabsContent>

        <TabsContent data-testid="reports-graph-analysis-TabsContent-7" id="reports-graph-analysis-TabsContent-7" value="products" className="space-y-4">
          {products.loading ? (
            <Loading />
          ) : (
            <BarsChart
              title="ยอดขายตามหมวดหมู่/แบรนด์"
              description="10 อันดับแรกตามรายได้"
              rows={productBars}
              series={[{ label: "รายได้", valueKind: "baht" }]}
              orientation="horizontal"
              labelWidth={170}
              height="lg"
            />
          )}
        </TabsContent>

        <TabsContent data-testid="reports-graph-analysis-TabsContent-8" id="reports-graph-analysis-TabsContent-8" value="customers" className="space-y-4">
          {topCustomers.loading ? (
            <Loading />
          ) : (
            <TopCustomersBarChart rows={topCustomers.data ?? []} />
          )}
          {customers.loading ? (
            <Loading height="h-60" />
          ) : customers.data ? (
            <NewVsRepeatChart data={customers.data} />
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}