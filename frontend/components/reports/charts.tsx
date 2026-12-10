"use client";

import { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  XAxis,
  YAxis,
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
import { formatMonth, formatSatangForAxis, formatTHB } from "@/lib/format";
import type {
  ChannelReportRow,
  GradeReportRow,
  MonthlyReportRow,
} from "@/types/api";

const revenueConfig = {
  revenue: { label: "รายได้", color: "hsl(var(--primary))" },
  profit: { label: "กำไร", color: "hsl(var(--chart-2, 142 71% 45%))" },
} satisfies ChartConfig;

export function MonthlyTrendChart({ rows }: { rows: MonthlyReportRow[] }) {
  const data = useMemo(
    () =>
      rows.map((row) => ({
        month: formatMonth(row.month),
        revenue: Math.round(row.revenue_satang / 100),
        profit: Math.round(row.profit_satang / 100),
      })),
    [rows],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>รายได้และกำไรรายเดือน</CardTitle>
        <CardDescription>
          หน่วยบาท · กำไรหลังหักค่าส่งและค่ากลาง
        </CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyChart message="ยังไม่มีข้อมูลรายเดือนในช่วงนี้" />
        ) : (
          <ChartContainer config={revenueConfig} className="h-[280px] w-full">
            <AreaChart data={data} margin={{ left: 4, right: 8, top: 8 }}>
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
              <Area
                dataKey="revenue"
                type="monotone"
                fill="var(--color-revenue)"
                fillOpacity={0.18}
                stroke="var(--color-revenue)"
                strokeWidth={2}
              />
              <Area
                dataKey="profit"
                type="monotone"
                fill="var(--color-profit)"
                fillOpacity={0.14}
                stroke="var(--color-profit)"
                strokeWidth={2}
              />
              <ChartLegend content={<ChartLegendContent />} />
            </AreaChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

export function ChannelBarChart({ rows }: { rows: ChannelReportRow[] }) {
  const data = useMemo(
    () =>
      rows
        .map((row) => ({
          channel: shortChannel(row.channel_label),
          orders: row.orders_count,
          revenue: Math.round(row.revenue_satang / 100),
        }))
        .sort((left, right) => right.orders - left.orders),
    [rows],
  );

  const config = {
    orders: { label: "ออเดอร์", color: "hsl(var(--primary))" },
  } satisfies ChartConfig;

  return (
    <Card>
      <CardHeader>
        <CardTitle>ช่องทางที่ลูกค้าเลือก</CardTitle>
        <CardDescription>จำนวนออเดอร์แยกตามช่องทางส่ง</CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyChart message="ยังไม่มีข้อมูลช่องทางในช่วงนี้" />
        ) : (
          <ChartContainer config={config} className="h-[280px] w-full">
            <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid horizontal={false} />
              <XAxis type="number" tickLine={false} axisLine={false} />
              <YAxis
                type="category"
                dataKey="channel"
                tickLine={false}
                axisLine={false}
                width={92}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="orders" fill="var(--color-orders)" radius={4} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

const gradeLabels: Record<string, string> = {
  A: "A",
  B: "B",
  C: "C",
  D: "D",
  E: "E",
  F: "F",
};

const gradeConfig = {
  price: { label: "ต่อราคา", color: "hsl(var(--primary))" },
  talk: { label: "คุยง่าย", color: "hsl(199 89% 48%)" },
  urgency: { label: "ใจร้อน", color: "hsl(24 95% 53%)" },
} satisfies ChartConfig;

export function GradeBarChart({ rows }: { rows: GradeReportRow[] }) {
  const data = useMemo(() => {
    const byGrade = new Map<string, { grade: string; price: number; talk: number; urgency: number }>();
    for (const row of rows) {
      const entry =
        byGrade.get(row.grade_code) ??
        { grade: gradeLabels[row.grade_code] ?? row.grade_code, price: 0, talk: 0, urgency: 0 };
      const count = Number(row.customers_count);
      if (row.dimension === "price") entry.price = count;
      if (row.dimension === "talk") entry.talk = count;
      if (row.dimension === "urgency") entry.urgency = count;
      byGrade.set(row.grade_code, entry);
    }
    return [...byGrade.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([, entry]) => entry);
  }, [rows]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>จำนวนลูกค้าตามเกรด</CardTitle>
        <CardDescription>
          เทียบสามมิติของเงื่อนไขลูกค้าในช่วงที่เลือก
        </CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <EmptyChart message="ยังไม่มีข้อมูลเกรดในช่วงนี้" />
        ) : (
          <ChartContainer config={gradeConfig} className="h-[280px] w-full">
            <BarChart data={data} margin={{ left: 4, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="grade" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} width={40} allowDecimals={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="price" fill="var(--color-price)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="talk" fill="var(--color-talk)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="urgency" fill="var(--color-urgency)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

export function ProductRevenueBars({
  rows,
}: {
  rows: { label: string; revenue_satang: number }[];
}) {
  const data = rows
    .slice(0, 8)
    .map((row) => ({ label: row.label, revenue: Math.round(row.revenue_satang / 100) }));

  const config = {
    revenue: { label: "รายได้", color: "hsl(var(--primary))" },
  } satisfies ChartConfig;

  return (
    <ChartContainer config={config} className="h-[260px] w-full">
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
        <CartesianGrid horizontal={false} />
        <XAxis
          type="number"
          tickLine={false}
          axisLine={false}
          tickFormatter={(value: number) => formatSatangForAxis(value * 100)}
        />
        <YAxis type="category" dataKey="label" tickLine={false} axisLine={false} width={120} />
        <ChartTooltip
          content={
            <ChartTooltipContent formatter={(value) => formatTHB(Number(value) * 100)} />
          }
        />
        <Bar dataKey="revenue" radius={4}>
          {data.map((entry, index) => (
            <Cell
              key={entry.label}
              fill={index === 0 ? "hsl(var(--primary))" : "hsl(var(--primary) / 0.55)"}
            />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div data-testid="reports-charts-div-1" className="flex h-[240px] items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground">
      {message}
    </div>
  );
}

function shortChannel(label: string): string {
  const head = label.split(" (")[0];
  return head.length > 14 ? `${head.slice(0, 13)}…` : head;
}