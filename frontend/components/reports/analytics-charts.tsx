"use client";

import { useMemo, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  Scatter,
  ScatterChart,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { formatCount, formatMonth, formatSatangForAxis, formatTHB } from "@/lib/format";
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
  PaymentPoint,
  ProductScatterPoint,
} from "@/types/analytics";

const PALETTE = [
  "hsl(var(--primary))",
  "hsl(199 89% 48%)",
  "hsl(24 95% 53%)",
  "hsl(142 71% 45%)",
  "hsl(280 65% 60%)",
  "hsl(45 93% 47%)",
  "hsl(0 72% 51%)",
];

function EmptyBox({ message }: { message: string }) {
  return (
    <div data-testid="reports-analytics-charts-div-1" className="flex h-[240px] items-center justify-center rounded-md border border-dashed px-4 text-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}

export function ShareDonut({
  rows,
  title,
  description,
  unit = "ออเดอร์",
  formatValue = formatCount,
}: {
  rows: { label: string; value: number }[];
  title: string;
  description: string;
  unit?: string;
  formatValue?: (value: number) => string;
}) {
  const data = useMemo(
    () => rows.filter((row) => row.value > 0).map((row) => ({ ...row })),
    [rows],
  );
  const total = data.reduce((sum, row) => sum + row.value, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyBox message="ยังไม่มีข้อมูลในช่วงนี้" />
        ) : (
          <div data-testid="reports-analytics-charts-div-2" className="flex flex-col items-center gap-4 sm:flex-row">
            <ChartContainer config={{}} className="h-[220px] w-[220px] shrink-0">
              <PieChart>
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      formatter={(value, name) =>
                        `${formatValue(Number(value))} ${unit} · ${name}`
                      }
                    />
                  }
                />
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="label"
                  innerRadius={52}
                  outerRadius={88}
                  strokeWidth={2}
                >
                  {data.map((entry, index) => (
                    <Cell
                      key={entry.label}
                      fill={PALETTE[index % PALETTE.length]}
                    />
                  ))}
                </Pie>
              </PieChart>
            </ChartContainer>
            <ul data-testid="reports-analytics-charts-ul-1" className="w-full space-y-1.5 text-sm">
              {data.map((row, index) => (
                <li data-testid="reports-analytics-charts-li-1" key={row.label} className="flex items-center gap-2">
                  <span data-testid="reports-analytics-charts-span-1"
                    className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: PALETTE[index % PALETTE.length] }}
                  />
                  <span data-testid="reports-analytics-charts-span-2" className="flex-1 truncate text-muted-foreground">
                    {row.label}
                  </span>
                  <span data-testid="reports-analytics-charts-span-3" className="tabular-nums">
                    {formatValue(row.value)}
                  </span>
                  <span data-testid="reports-analytics-charts-span-4" className="w-12 text-right text-xs tabular-nums text-muted-foreground">
                    {total > 0 ? `${Math.round((row.value / total) * 100)}%` : "-"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function ChannelRevenueDonut({ rows }: { rows: ChannelReportRow[] }) {
  return (
    <ShareDonut
      title="สัดส่วนรายได้ตามช่องทาง"
      description="นับจากยอดขายหลังต่อรองของช่องทางที่ลูกค้าเลือกตอนสั่ง"
      unit="รายได้"
      formatValue={formatTHB}
      rows={rows.map((row) => ({
        label: row.channel_label,
        value: row.revenue_satang,
      }))}
    />
  );
}

const newRepeatConfig = {
  new: { label: "ลูกค้าใหม่", color: "hsl(var(--primary))" },
  repeat: { label: "ลูกค้าซื้อซ้ำ", color: "hsl(199 89% 48%)" },
} satisfies ChartConfig;

export function NewVsRepeatChart({ data }: { data: CustomersAnalytics }) {
  const rows = useMemo(
    () =>
      data.new_vs_repeat.map((point) => ({
        month: formatMonth(point.month),
        new: Number(point.new),
        repeat: Number(point.repeat),
      })),
    [data.new_vs_repeat],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>ลูกค้าใหม่เทียบลูกค้าซื้อซ้ำ</CardTitle>
        <CardDescription>
          ซื้อซ้ำ {formatCount(data.repeat_customers)} คน · ซื้อครั้งเดียว{" "}
          {formatCount(data.one_time_customers)} คน
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyBox message="ยังไม่มีข้อมูลลูกค้าในช่วงนี้" />
        ) : (
          <ChartContainer config={newRepeatConfig} className="h-[280px] w-full">
            <BarChart data={rows} margin={{ left: 4, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="month" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="new" stackId="customers" fill="var(--color-new)" radius={[0, 0, 0, 0]} />
              <Bar dataKey="repeat" stackId="customers" fill="var(--color-repeat)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

export function LtvHistogram({ data }: { data: CustomersAnalytics }) {
  const rows = useMemo(
    () =>
      data.ltv_buckets.map((bucket) => ({
        bucket: bucket.label,
        customers: Number(bucket.count),
      })),
    [data.ltv_buckets],
  );
  const config = {
    customers: { label: "จำนวนลูกค้า", color: "hsl(var(--primary))" },
  } satisfies ChartConfig;

  return (
    <Card>
      <CardHeader>
        <CardTitle>การกระจายมูลค่าลูกค้า</CardTitle>
        <CardDescription>
          ยอดซื้อสะสมต่อคนในช่วงที่เลือก (หน่วยบาท)
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyBox message="ยังไม่มีข้อมูลลูกค้าในช่วงนี้" />
        ) : (
          <ChartContainer config={config} className="h-[280px] w-full">
            <BarChart data={rows} margin={{ left: 4, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="bucket" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="customers" fill="var(--color-customers)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

export function CumulativeRevenueChart({ days }: { days: ActivityDayPoint[] }) {
  const rows = useMemo(() => {
    let running = 0;
    return days.map((day) => {
      running += day.revenue_satang;
      return {
        day: day.day.slice(5),
        cumulative: Math.round(running / 100),
      };
    });
  }, [days]);
  const config = {
    cumulative: { label: "รายได้สะสม", color: "hsl(var(--primary))" },
  } satisfies ChartConfig;

  return (
    <Card>
      <CardHeader>
        <CardTitle>รายได้สะสมตามวัน</CardTitle>
        <CardDescription>
          เห็นว่าช่วงไหนเร่ง ช่วงไหนแบน — หน่วยบาท
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyBox message="ยังไม่มีข้อมูลรายวันในช่วงนี้" />
        ) : (
          <ChartContainer config={config} className="h-[280px] w-full">
            <AreaChart data={rows} margin={{ left: 4, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={24} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={64}
                tickFormatter={(value: number) => formatSatangForAxis(value * 100)}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value) => formatTHB(Number(value) * 100)}
                  />
                }
              />
              <Area
                dataKey="cumulative"
                type="monotone"
                fill="var(--color-cumulative)"
                fillOpacity={0.2}
                stroke="var(--color-cumulative)"
                strokeWidth={2}
              />
            </AreaChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

export function ProductScatterChart({ rows }: { rows: ProductScatterPoint[] }) {
  const data = useMemo(
    () =>
      rows.slice(0, 60).map((row) => ({
        name: row.name,
        units: Number(row.units),
        revenue: Math.round(row.revenue_satang / 100),
        margin: row.margin_bp / 100,
      })),
    [rows],
  );
  const config = {
    revenue: { label: "รายได้", color: "hsl(var(--primary))" },
  } satisfies ChartConfig;

  return (
    <Card>
      <CardHeader>
        <CardTitle>ชิ้นที่ขายได้ เทียบรายได้</CardTitle>
        <CardDescription>
          จุดขวาสูงคือขายหลายชิ้นและได้เงินมาก · สีตาม margin
        </CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyBox message="ยังไม่มีข้อมูลสินค้าในช่วงนี้" />
        ) : (
          <ChartContainer config={config} className="h-[320px] w-full">
            <ScatterChart margin={{ left: 8, right: 16, top: 8, bottom: 8 }}>
              <CartesianGrid />
              <XAxis
                type="number"
                dataKey="units"
                name="ชิ้น"
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                type="number"
                dataKey="revenue"
                name="รายได้"
                tickLine={false}
                axisLine={false}
                width={64}
                tickFormatter={(value: number) => formatSatangForAxis(value * 100)}
              />
              <ZAxis type="number" dataKey="margin" range={[30, 200]} />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value, name) =>
                      name === "รายได้"
                        ? formatTHB(Number(value) * 100)
                        : formatCount(Number(value))
                    }
                  />
                }
              />
              <Scatter data={data} fill="var(--color-revenue)" fillOpacity={0.55} />
            </ScatterChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

export function PaymentMethodChart({ rows }: { rows: PaymentPoint[] }) {
  const data = useMemo(
    () =>
      rows.map((row) => ({
        label: row.label,
        orders: Number(row.orders_count),
        revenue: Math.round(row.revenue_satang / 100),
      })),
    [rows],
  );
  const config = {
    orders: { label: "ออเดอร์", color: "hsl(var(--primary))" },
  } satisfies ChartConfig;

  return (
    <Card>
      <CardHeader>
        <CardTitle>เงินเข้าช่องทางไหน</CardTitle>
        <CardDescription>จำนวนออเดอร์ตามวิธีชำระ</CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyBox message="ยังไม่มีข้อมูลการชำระในช่วงนี้" />
        ) : (
          <ChartContainer config={config} className="h-[280px] w-full">
            <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid horizontal={false} />
              <XAxis type="number" tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="label" tickLine={false} axisLine={false} width={104} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="orders" fill="var(--color-orders)" radius={4} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

export function ConversionCard({ data }: { data: ConversionReport }) {
  const rows = useMemo(
    () =>
      data.by_disposition.map((row) => ({
        label: row.label,
        count: Number(row.count),
      })),
    [data.by_disposition],
  );
  const config = {
    count: { label: "จำนวนแชท", color: "hsl(24 95% 53%)" },
  } satisfies ChartConfig;

  return (
    <Card>
      <CardHeader>
        <CardTitle>อัตราปิดการขาย</CardTitle>
        <CardDescription>
          ปิดได้ {formatCount(data.orders)} · ไม่ปิด{" "}
          {formatCount(data.dispositions)} · อัตราปิด{" "}
          {(data.conversion_bp / 100).toFixed(1)}%
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyBox message="ยังไม่มีเหตุการณ์ที่ไม่ปิดการขายในช่วงนี้" />
        ) : (
          <ChartContainer config={config} className="h-[280px] w-full">
            <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid horizontal={false} />
              <XAxis type="number" tickLine={false} axisLine={false} allowDecimals={false} />
              <YAxis type="category" dataKey="label" tickLine={false} axisLine={false} width={150} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="count" fill="var(--color-count)" radius={4} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

export function MatrixHeatmap({ report }: { report: MatrixReport }) {
  const values = useMemo(() => {
    const map = new Map<string, { orders: number; revenue: number }>();
    let max = 0;
    for (const cell of report.cells) {
      const key = `${cell.row}|${cell.col}`;
      const current = map.get(key) ?? { orders: 0, revenue: 0 };
      current.orders += cell.orders_count;
      current.revenue += cell.revenue_satang;
      map.set(key, current);
      max = Math.max(max, current.revenue);
    }
    return { map, max };
  }, [report.cells]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>เมทริกซ์เงื่อนไข × เดือน</CardTitle>
        <CardDescription>
          สีเข้ม = รายได้มาก ในช่องนั้น · ชี้ที่ช่องเพื่อดูตัวเลข
        </CardDescription>
      </CardHeader>
      <CardContent>
        {report.rows.length === 0 || report.cols.length === 0 ? (
          <EmptyBox message="ยังไม่มีข้อมูลพอสำหรับเมทริกซ์" />
        ) : (
          <div data-testid="reports-analytics-charts-div-3" className="overflow-x-auto">
            <table data-testid="reports-analytics-charts-table-1" className="w-full min-w-[520px] border-separate border-spacing-1 text-xs">
              <thead data-testid="reports-analytics-charts-thead-1">
                <tr data-testid="reports-analytics-charts-tr-1">
                  <th data-testid="reports-analytics-charts-th-1" className="w-40" />
                  {report.cols.map((col) => (
                    <th data-testid="reports-analytics-charts-th-2" key={col.key} className="text-center font-normal text-muted-foreground">
                      {formatMonth(col.key)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody data-testid="reports-analytics-charts-tbody-1">
                {report.rows.map((row) => (
                  <tr data-testid="reports-analytics-charts-tr-2" key={row.key}>
                    <td data-testid="reports-analytics-charts-td-1" className="max-w-[160px] truncate pr-2 text-muted-foreground">
                      {row.label}
                    </td>
                    {report.cols.map((col) => {
                      const cell = values.map.get(`${row.key}|${col.key}`);
                      const ratio = cell && values.max > 0 ? cell.revenue / values.max : 0;
                      return (
                        <td data-testid="reports-analytics-charts-td-2" key={col.key} className="p-0">
                          <div data-testid="reports-analytics-charts-div-4"
                            className="h-8 rounded-[3px] border border-black/5 text-center text-[10px] leading-8"
                            style={{
                              backgroundColor:
                                ratio === 0
                                  ? "hsl(var(--muted))"
                                  : `hsl(var(--primary) / ${0.15 + ratio * 0.8})`,
                            }}
                            title={
                              cell
                                ? `${row.label} · ${formatMonth(col.key)} · ${formatCount(cell.orders)} ออเดอร์ · ${formatTHB(cell.revenue)}`
                                : undefined
                            }
                          >
                            {cell ? formatCount(cell.orders) : ""}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
// ---------------------------------------------------------------------------
// Charts requested by docs/analytics-plan.md section 4 that the first pass of
// this page did not have yet. Same card + ChartContainer shape as the ones
// above so a tab reads as one grid, not two design languages.
// ---------------------------------------------------------------------------

export function NewRepeatDonut({ data }: { data: CustomersAnalytics }) {
  return (
    <ShareDonut
      title="ลูกค้าซื้อครั้งเดียวเทียบซื้อซ้ำ"
      description="นับจากจำนวนออเดอร์ต่อคนในช่วงที่เลือก"
      unit="คน"
      rows={[
        { label: "ซื้อครั้งเดียว", value: Number(data.one_time_customers) },
        { label: "ซื้อซ้ำ", value: Number(data.repeat_customers) },
      ]}
    />
  );
}

// Monthly revenue as bars with the change against the previous month printed on
// top, because "เดือนนี้ดีกว่าเดือนก่อนไหม" is the actual question (plan 3.3).
export function MonthlyDeltaChart({ rows }: { rows: MonthlyReportRow[] }) {
  const data = useMemo(
    () =>
      rows.map((row, index) => {
        const previous = index > 0 ? rows[index - 1].revenue_satang : null;
        const delta =
          previous === null || previous === 0
            ? null
            : Math.round(
                ((row.revenue_satang - previous) / previous) * 1000,
              ) / 10;
        return {
          month: formatMonth(row.month),
          revenue: Math.round(row.revenue_satang / 100),
          profit: Math.round(row.profit_satang / 100),
          delta,
        };
      }),
    [rows],
  );

  const config = {
    revenue: { label: "รายได้", color: "hsl(var(--primary))" },
    profit: { label: "กำไร", color: "hsl(142 71% 45%)" },
  } satisfies ChartConfig;

  return (
    <Card>
      <CardHeader>
        <CardTitle>รายได้รายเดือนเทียบเดือนก่อน</CardTitle>
        <CardDescription>
          ตัวเลขบนแท่งคือ Δ% เทียบเดือนก่อนหน้า · หน่วยบาท
        </CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyBox message="ยังไม่มีข้อมูลรายเดือนในช่วงนี้" />
        ) : (
          <ChartContainer config={config} className="h-[300px] w-full">
            <BarChart data={data} margin={{ left: 4, right: 8, top: 20 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="month" tickLine={false} axisLine={false} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={64}
                tickFormatter={(value: number) => formatSatangForAxis(value * 100)}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value) => formatTHB(Number(value) * 100)}
                  />
                }
              />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="revenue" fill="var(--color-revenue)" radius={[3, 3, 0, 0]}>
                <LabelList
                  dataKey="delta"
                  position="top"
                  className="fill-muted-foreground text-[10px]"
                  formatter={(value: ReactNode) => {
                    if (value === null || value === undefined) {
                      return "";
                    }
                    const numeric = Number(value);
                    if (!Number.isFinite(numeric)) {
                      return "";
                    }
                    return `${numeric > 0 ? "+" : ""}${numeric}%`;
                  }}
                />
              </Bar>
              <Bar dataKey="profit" fill="var(--color-profit)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

// Plan 3.1: concentration is low, so a ranking of the head is more useful than
// a Pareto curve. Horizontal bars keep Thai product names readable.
export function TopProductsBarChart({ rows }: { rows: ProductScatterPoint[] }) {
  const data = useMemo(
    () =>
      [...rows]
        .sort((left, right) => right.revenue_satang - left.revenue_satang)
        .slice(0, 10)
        .map((row) => ({
          name: row.name,
          revenue: Math.round(row.revenue_satang / 100),
        })),
    [rows],
  );

  const config = {
    revenue: { label: "รายได้", color: "hsl(var(--primary))" },
  } satisfies ChartConfig;

  return (
    <Card>
      <CardHeader>
        <CardTitle>สินค้าขายดี 10 อันดับ</CardTitle>
        <CardDescription>เรียงตามรายได้ในช่วงที่เลือก · หน่วยบาท</CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyBox message="ยังไม่มีข้อมูลสินค้าในช่วงนี้" />
        ) : (
          <ChartContainer config={config} className="h-[320px] w-full">
            <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24 }}>
              <CartesianGrid horizontal={false} />
              <XAxis
                type="number"
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: number) => formatSatangForAxis(value * 100)}
              />
              <YAxis
                type="category"
                dataKey="name"
                tickLine={false}
                axisLine={false}
                width={140}
                tick={{ fontSize: 11 }}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value) => formatTHB(Number(value) * 100)}
                  />
                }
              />
              <Bar dataKey="revenue" fill="var(--color-revenue)" radius={4} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

// Cost against revenue per catalog product. Unlike products.cost_satang these
// numbers come from order_items.line_cost_satang, so the dots are trustworthy.
export function CostRevenueScatterChart({ rows }: { rows: ProductScatterPoint[] }) {
  const data = useMemo(
    () =>
      rows.slice(0, 80).map((row) => ({
        name: row.name,
        cost: Math.round(row.cost_satang / 100),
        revenue: Math.round(row.revenue_satang / 100),
        units: Number(row.units),
      })),
    [rows],
  );

  const config = {
    revenue: { label: "รายได้", color: "hsl(var(--primary))" },
  } satisfies ChartConfig;

  return (
    <Card>
      <CardHeader>
        <CardTitle>ต้นทุนเทียบรายได้ต่อสินค้า</CardTitle>
        <CardDescription>
          จุดที่อยู่ใต้เส้นทแยงคือขายได้มากกว่าต้นทุน · ต้นทุนมาจาก order_items
        </CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyBox message="ยังไม่มีข้อมูลสินค้าในช่วงนี้" />
        ) : (
          <ChartContainer config={config} className="h-[320px] w-full">
            <ScatterChart margin={{ left: 8, right: 16, top: 8, bottom: 8 }}>
              <CartesianGrid />
              <XAxis
                type="number"
                dataKey="cost"
                name="ต้นทุน"
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: number) => formatSatangForAxis(value * 100)}
              />
              <YAxis
                type="number"
                dataKey="revenue"
                name="รายได้"
                tickLine={false}
                axisLine={false}
                width={64}
                tickFormatter={(value: number) => formatSatangForAxis(value * 100)}
              />
              <ZAxis type="number" dataKey="units" range={[30, 200]} />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value, name) =>
                      name === "ชิ้น"
                        ? formatCount(Number(value))
                        : formatTHB(Number(value) * 100)
                    }
                  />
                }
              />
              <Scatter data={data} fill="var(--color-revenue)" fillOpacity={0.55} />
            </ScatterChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

// Revenue and profit side by side per category: one chart answers both
// "หมวดไหนทำเงิน" and "หมวดไหนกำไรบาง".
export function CategoryProfitChart({ rows }: { rows: ProductReportRow[] }) {
  const data = useMemo(() => {
    const byCategory = new Map<string, { category: string; revenue: number; profit: number }>();
    for (const row of rows) {
      const entry =
        byCategory.get(row.category) ??
        { category: row.category, revenue: 0, profit: 0 };
      entry.revenue += row.revenue_satang;
      entry.profit += row.profit_satang;
      byCategory.set(row.category, entry);
    }
    return [...byCategory.values()]
      .map((entry) => ({
        category: entry.category,
        revenue: Math.round(entry.revenue / 100),
        profit: Math.round(entry.profit / 100),
      }))
      .sort((left, right) => right.revenue - left.revenue);
  }, [rows]);

  const config = {
    revenue: { label: "รายได้", color: "hsl(var(--primary))" },
    profit: { label: "กำไร", color: "hsl(142 71% 45%)" },
  } satisfies ChartConfig;

  return (
    <Card>
      <CardHeader>
        <CardTitle>รายได้และกำไรตามหมวดหมู่</CardTitle>
        <CardDescription>รวมทุกแบรนด์ในหมวดเดียวกัน · หน่วยบาท</CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyBox message="ยังไม่มีข้อมูลหมวดหมู่ในช่วงนี้" />
        ) : (
          <ChartContainer config={config} className="h-[300px] w-full">
            <BarChart data={data} margin={{ left: 4, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="category"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11 }}
                interval={0}
                angle={-20}
                textAnchor="end"
                height={56}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={64}
                tickFormatter={(value: number) => formatSatangForAxis(value * 100)}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value) => formatTHB(Number(value) * 100)}
                  />
                }
              />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="revenue" fill="var(--color-revenue)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="profit" fill="var(--color-profit)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

export function CustomersPerMonthChart({ data }: { data: CustomersAnalytics }) {
  const rows = useMemo(
    () =>
      data.new_vs_repeat.map((point) => ({
        month: formatMonth(point.month),
        customers: Number(point.customers),
      })),
    [data.new_vs_repeat],
  );

  const config = {
    customers: { label: "ลูกค้า", color: "hsl(280 65% 60%)" },
  } satisfies ChartConfig;

  return (
    <Card>
      <CardHeader>
        <CardTitle>จำนวนลูกค้าต่อเดือน</CardTitle>
        <CardDescription>คนที่มีออเดอร์ในเดือนนั้น (นับคนละครั้งต่อเดือน)</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyBox message="ยังไม่มีข้อมูลลูกค้าในช่วงนี้" />
        ) : (
          <ChartContainer config={config} className="h-[280px] w-full">
            <BarChart data={rows} margin={{ left: 4, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="month" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="customers" fill="var(--color-customers)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

const WEEKDAY_SHORT = ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."];

export function WeekdayOrdersChart({ days }: { days: ActivityDayPoint[] }) {
  const rows = useMemo(() => {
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
      weekday: WEEKDAY_SHORT[index],
      orders,
    }));
  }, [days]);

  const config = {
    orders: { label: "ออเดอร์", color: "hsl(var(--primary))" },
  } satisfies ChartConfig;

  const hasData = rows.some((row) => row.orders > 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>ออเดอร์ตามวันในสัปดาห์</CardTitle>
        <CardDescription>รวมทั้งช่วงที่เลือก · ใช้ได้แม้ออเดอร์ไม่มีเวลา</CardDescription>
      </CardHeader>
      <CardContent>
        {!hasData ? (
          <EmptyBox message="ยังไม่มีข้อมูลรายวันในช่วงนี้" />
        ) : (
          <ChartContainer config={config} className="h-[280px] w-full">
            <BarChart data={rows} margin={{ left: 4, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="weekday" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="orders" fill="var(--color-orders)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

export function TopCustomersBarChart({ rows }: { rows: TopCustomerReportRow[] }) {
  const data = useMemo(
    () =>
      [...rows]
        .sort((left, right) => right.revenue_satang - left.revenue_satang)
        .slice(0, 10)
        .map((row) => ({
          name: row.name,
          revenue: Math.round(row.revenue_satang / 100),
        })),
    [rows],
  );

  const config = {
    revenue: { label: "รายได้", color: "hsl(var(--primary))" },
  } satisfies ChartConfig;

  return (
    <Card>
      <CardHeader>
        <CardTitle>ลูกค้ายอดสูงสุด 10 ราย</CardTitle>
        <CardDescription>รายได้ตลอดชีพในช่วงที่เลือก · หน่วยบาท</CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyBox message="ยังไม่มีข้อมูลลูกค้าในช่วงนี้" />
        ) : (
          <ChartContainer config={config} className="h-[320px] w-full">
            <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24 }}>
              <CartesianGrid horizontal={false} />
              <XAxis
                type="number"
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: number) => formatSatangForAxis(value * 100)}
              />
              <YAxis
                type="category"
                dataKey="name"
                tickLine={false}
                axisLine={false}
                width={140}
                tick={{ fontSize: 11 }}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    formatter={(value) => formatTHB(Number(value) * 100)}
                  />
                }
              />
              <Bar dataKey="revenue" fill="var(--color-revenue)" radius={4} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
