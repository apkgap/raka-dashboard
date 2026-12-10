"use client";

import { useMemo } from "react";

import { AreaTrend } from "@/components/charts/area-trend";
import { BarsChart } from "@/components/charts/bars";
import { formatMonth } from "@/lib/format";
import type {
  ChannelReportRow,
  GradeReportRow,
  MonthlyReportRow,
} from "@/types/api";

// The three overview charts. Every one of them is one form of the chart kit:
// no colours, no axes and no currency formatting are decided here.

export function MonthlyTrendChart({ rows }: { rows: MonthlyReportRow[] }) {
  const points = useMemo(
    () => rows.map((row) => ({ x: formatMonth(row.month), y: row.revenue_satang })),
    [rows],
  );
  const profit = useMemo(
    () => rows.map((row) => ({ x: formatMonth(row.month), y: row.profit_satang })),
    [rows],
  );

  return (
    <AreaTrend
      title="รายได้และกำไรรายเดือน"
      description="ยอดขายหลังต่อรองเทียบกำไรหลังหักค่าส่งและค่ากลาง"
      points={points}
      label="รายได้"
      valueKind="baht"
      compare={{ label: "กำไร", points: profit }}
    />
  );
}

function shortChannel(label: string): string {
  const head = label.split(" (")[0];
  return head.length > 14 ? `${head.slice(0, 13)}…` : head;
}

export function ChannelBarChart({ rows }: { rows: ChannelReportRow[] }) {
  const bars = useMemo(
    () =>
      rows.map((row) => ({
        label: shortChannel(row.channel_label),
        values: [row.orders_count],
      })),
    [rows],
  );

  return (
    <BarsChart
      title="ช่องทางที่ลูกค้าเลือก"
      description="จำนวนออเดอร์แยกตามช่องทางส่ง"
      rows={bars}
      series={[{ label: "ออเดอร์", valueKind: "count" }]}
      orientation="horizontal"
      labelWidth={104}
      emptyMessage="ยังไม่มีข้อมูลช่องทางในช่วงนี้"
    />
  );
}

export function GradeBarChart({ rows }: { rows: GradeReportRow[] }) {
  const bars = useMemo(() => {
    const byGrade = new Map<string, { label: string; price: number; talk: number; urgency: number }>();
    for (const row of rows) {
      const entry =
        byGrade.get(row.grade_code) ??
        { label: row.grade_label || row.grade_code, price: 0, talk: 0, urgency: 0 };
      const count = Number(row.customers_count);
      if (row.dimension === "price") entry.price = count;
      if (row.dimension === "talk") entry.talk = count;
      if (row.dimension === "urgency") entry.urgency = count;
      byGrade.set(row.grade_code, entry);
    }
    return [...byGrade.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([, entry]) => ({
        label: entry.label,
        values: [entry.price, entry.talk, entry.urgency],
      }));
  }, [rows]);

  return (
    <BarsChart
      title="จำนวนลูกค้าตามเกรด"
      description="เทียบสามมิติของเงื่อนไขลูกค้าในช่วงที่เลือก · เรียงตามเกรด ไม่ใช่ตามจำนวน"
      rows={bars}
      series={[
        { label: "ต่อราคา", valueKind: "count" },
        { label: "คุยง่าย", valueKind: "count" },
        { label: "ใจร้อน", valueKind: "count" },
      ]}
      sort="none"
      height="lg"
      emptyMessage="ยังไม่มีข้อมูลเกรดในช่วงนี้"
    />
  );
}