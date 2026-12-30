"use client";

import { useEffect, useMemo, useState } from "react";

import { BarsChart } from "@/components/charts/bars";
import { DonutShare } from "@/components/charts/donut";
import { LineChartTrend } from "@/components/charts/line-trend";
import type { HeatKey } from "@/components/charts/heatmap";
import { BucketBars } from "@/components/stats/bucket-bars";
import { isMatrixDimensionPending, pendingMessage, reasonText } from "@/components/stats/errors";
import { MatrixMonthHeatmap, matrixRowTotals } from "@/components/stats/matrix-heatmap";
import { StatSection, type StatOption } from "@/components/stats/stat-section";
import {
  getCustomerMix,
  getCustomersAnalytics,
  getMatrixReport,
} from "@/lib/api/analytics";
import { getGradesReport } from "@/lib/api/reports";
import { formatCount, formatMonth } from "@/lib/format";
import type {
  CustomerMix,
  GradeDimension,
  GradeReportRow,
} from "@/types/api";
import type { CustomersAnalytics, LtvBucket, MatrixReport } from "@/types/analytics";

const MATRIX_PATH = "/reports/matrix?rows=price_grade";

type CustomerStats = {
  mix: CustomerMix | null;
  mixError: string | null;
  grades: GradeReportRow[];
  gradesError: string | null;
  analytics: CustomersAnalytics | null;
  analyticsError: string | null;
  matrix: MatrixReport | null;
  matrixError: string | null;
};

const EMPTY_STATS: CustomerStats = {
  mix: null,
  mixError: null,
  grades: [],
  gradesError: null,
  analytics: null,
  analyticsError: null,
  matrix: null,
  matrixError: null,
};

function priceGradeRow(row: HeatKey): string {
  return row.key === "unknown" ? "ไม่ระบุ" : row.label;
}

function gradeCodeRow(row: HeatKey): string {
  return row.key === "unknown" ? "ไม่ระบุ" : row.key;
}

/**
 * The "สถิติลูกค้า" panel body. It is mounted only when the reader opens the
 * panel, which is what makes the four requests below lazy; the page only
 * renders it for the roles that may read customers.
 */
export function CustomerStatsPanel() {
  const [stats, setStats] = useState<CustomerStats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    setLoading(true);

    Promise.allSettled([
      getCustomerMix({}, signal),
      getGradesReport({}, signal),
      getCustomersAnalytics({}, signal),
      getMatrixReport("price_grade", {}, signal),
    ]).then(([mix, grades, analytics, matrix]) => {
      if (signal.aborted) {
        return;
      }
      setStats({
        mix: mix.status === "fulfilled" ? mix.value : null,
        mixError: mix.status === "rejected" ? reasonText(mix.reason) : null,
        grades: grades.status === "fulfilled" ? grades.value.items : [],
        gradesError: grades.status === "rejected" ? reasonText(grades.reason) : null,
        analytics: analytics.status === "fulfilled" ? analytics.value : null,
        analyticsError:
          analytics.status === "rejected" ? reasonText(analytics.reason) : null,
        matrix: matrix.status === "fulfilled" ? matrix.value : null,
        matrixError:
          matrix.status === "rejected"
            ? isMatrixDimensionPending(matrix.reason)
              ? pendingMessage(MATRIX_PATH)
              : reasonText(matrix.reason)
            : null,
      });
      setLoading(false);
    });

    return () => controller.abort();
  }, [reloadKey]);

  const retry = () => setReloadKey((value) => value + 1);

  const typeOptions = useMemo<StatOption[]>(() => {
    const mix = stats.mix;
    const rows = (mix?.by_type ?? []).map((group) => ({
      label: group.label,
      value: group.customers,
    }));
    const top = rows.reduce<{ label: string; value: number } | null>(
      (best, row) => (best === null || row.value > best.value ? row : best),
      null,
    );
    return [
      {
        value: "type",
        label: "Customer type",
        summary: mix
          ? `รวม ${formatCount(mix.total_customers)} ราย · ${formatCount(
              mix.with_orders,
            )} รายมีออเดอร์ · ${formatCount(rows.length)} ประเภท${
              top ? ` · มากที่สุด ${top.label}` : ""
            }`
          : undefined,
        state: loading ? "loading" : stats.mixError ? "error" : "ready",
        error: stats.mixError ?? undefined,
        chart: mix ? (
          <DonutShare
            title="สัดส่วนประเภทลูกค้า"
            description="นับลูกค้าทุกคนในฐานที่ยังไม่ถูกลบ แยกตามประเภทที่บันทึกไว้"
            rows={rows}
            valueKind="count"
            height="sm"
            emptyMessage="ยังไม่มีข้อมูลประเภทลูกค้า"
          />
        ) : undefined,
      },
    ];
  }, [loading, stats.mix, stats.mixError]);

  const gradeOptions = useMemo<StatOption[]>(() => {
    const build = (
      dimension: GradeDimension,
      label: string,
      chartTitle: string,
    ): StatOption => {
      const rows = stats.grades.filter((row) => row.dimension === dimension);
      const total = rows.reduce((sum, row) => sum + row.customers_count, 0);
      const top = rows.reduce<GradeReportRow | null>(
        (best, row) =>
          best === null || row.customers_count > best.customers_count ? row : best,
        null,
      );
      const state = loading ? "loading" : stats.gradesError ? "error" : "ready";
      return {
        value: dimension,
        label,
        summary: top
          ? `เกรด ${top.grade_code} มีมากที่สุด ${formatCount(
              top.customers_count,
            )} ราย · รวม ${formatCount(total)} ราย`
          : undefined,
        state,
        error: stats.gradesError ?? undefined,
        chart: (
          <BarsChart
            title={chartTitle}
            description="เรียงตามเกรด A–F ไม่ใช่ตามจำนวน · เกรดเป็นรหัสจากสมุดงานเดิม"
            caveat={
              rows.length > 0
                ? rows
                    .map((row) => `${row.grade_code} = ${row.grade_label}`)
                    .join(" · ")
                : undefined
            }
            rows={rows.map((row) => ({
              label: row.grade_code,
              values: [row.customers_count],
            }))}
            series={[{ label: "จำนวนลูกค้า", valueKind: "count" }]}
            sort="none"
            height="sm"
            emptyMessage="ยังไม่มีข้อมูลเกรดในช่วงนี้"
          />
        ),
      };
    };

    return [
      build("price", "เกรดราคา", "จำนวนลูกค้าตามเกรดราคา"),
      build("talk", "เกรดคุยง่าย", "จำนวนลูกค้าตามเกรดการคุย"),
      build("urgency", "เกรดใจร้อน", "จำนวนลูกค้าตามเกรดความเร่งด่วน"),
    ];
  }, [loading, stats.grades, stats.gradesError]);

  const ltvOptions = useMemo<StatOption[]>(() => {
    const buckets: LtvBucket[] = stats.analytics?.ltv_buckets ?? [];
    const peak = buckets.reduce<LtvBucket | null>(
      (best, bucket) => (best === null || bucket.count > best.count ? bucket : best),
      null,
    );
    return [
      {
        value: "ltv",
        label: "Value spread",
        summary: peak
          ? `${formatCount(buckets.length)} ช่วง · ช่วง ${peak.label} บาท มีลูกค้ามากที่สุด ${formatCount(
              peak.count,
            )} ราย`
          : undefined,
        state: loading ? "loading" : stats.analyticsError ? "error" : "ready",
        error: stats.analyticsError ?? undefined,
        chart: (
          <BucketBars
            title="การกระจายมูลค่าลูกค้า (LTV)"
            description="ยอดซื้อสะสมต่อคน แบ่งช่วงตามที่ API กำหนด · ช่วงละหนึ่งแท่ง เรียงจากน้อยไปมาก"
            buckets={buckets.map((bucket) => ({
              label: bucket.label,
              count: bucket.count,
            }))}
            seriesLabel="จำนวนลูกค้า"
            emptyMessage="ยังไม่มีข้อมูลมูลค่าลูกค้า"
          />
        ),
      },
    ];
  }, [loading, stats.analytics, stats.analyticsError]);

  const newCustomerOptions = useMemo<StatOption[]>(() => {
    const series = stats.analytics?.new_vs_repeat ?? [];
    const newPoints = series.map((point) => ({
      x: formatMonth(point.month),
      y: point.new,
    }));
    const repeatPoints = series.map((point) => ({
      x: formatMonth(point.month),
      y: point.repeat,
    }));
    const sumNew = series.reduce((sum, point) => sum + point.new, 0);
    const sumRepeat = series.reduce((sum, point) => sum + point.repeat, 0);
    return [
      {
        value: "month",
        label: "New customers",
        summary: `${formatCount(series.length)} เดือน · ใหม่ ${formatCount(
          sumNew,
        )} คน · ซื้อซ้ำ ${formatCount(sumRepeat)} คน`,
        state: loading ? "loading" : stats.analyticsError ? "error" : "ready",
        error: stats.analyticsError ?? undefined,
        chart: (
          <LineChartTrend
            title="ลูกค้าใหม่ต่อเดือน"
            description="ลูกค้าที่ซื้อครั้งแรกในเดือนนั้น เทียบกับคนที่เคยซื้อแล้วกลับมาซื้ออีก"
            points={newPoints}
            label="ลูกค้าใหม่"
            valueKind="count"
            compare={{ label: "ลูกค้าซื้อซ้ำ", points: repeatPoints }}
            height="sm"
            emptyMessage="ยังไม่มีข้อมูลลูกค้าใหม่"
          />
        ),
      },
    ];
  }, [loading, stats.analytics, stats.analyticsError]);

  const matrixOptions = useMemo<StatOption[]>(() => {
    const matrix = stats.matrix;
    const rows = matrix ? matrixRowTotals(matrix, "orders", gradeCodeRow) : [];
    const totalOrders = rows.reduce((sum, row) => sum + row.value, 0);
    const months = matrix?.cols.length ?? 0;
    const state = loading ? "loading" : stats.matrixError ? "error" : "ready";
    const error = stats.matrixError ?? undefined;

    return [
      {
        value: "heatmap",
        label: "Density",
        summary: matrix
          ? `${formatCount(totalOrders)} ออเดอร์ · ${formatCount(
              months,
            )} เดือน · แถว = เกรดราคา คอลัมน์ = เดือน`
          : undefined,
        state,
        error,
        chart: matrix ? (
          <MatrixMonthHeatmap
            title="เกรดราคา × เดือน"
            description="แถว = เกรดราคา (A–F) · คอลัมน์ = เดือน · ตัวเลขในช่องคือจำนวนออเดอร์ สีเข้มคือมาก"
            matrix={matrix}
            metric="orders"
            labelOf={priceGradeRow}
            emptyMessage="ยังไม่มีข้อมูลเกรดราคา × เดือน"
          />
        ) : undefined,
      },
      {
        value: "bars",
        label: "Orders by grade",
        summary: matrix
          ? `รวม ${formatCount(totalOrders)} ออเดอร์ ใน ${formatCount(rows.length)} เกรด`
          : undefined,
        state,
        error,
        chart: (
          <BarsChart
            title="ออเดอร์ตามเกรดราคา"
            description="รวมทุกเดือนในช่วงข้อมูล · A–F คือรหัสเกรดจากสมุดงานเดิม"
            rows={rows.map((row) => ({ label: row.label, values: [row.value] }))}
            series={[{ label: "ออเดอร์", valueKind: "count" }]}
            orientation="horizontal"
            labelWidth={96}
            height="sm"
            emptyMessage="ยังไม่มีข้อมูลออเดอร์ตามเกรด"
          />
        ),
      },
    ];
  }, [loading, stats.matrix, stats.matrixError]);

  return (
    <div id="stats-customer-stats-div-1" data-testid="stats-customer-stats-div-1" className="grid min-w-0 gap-5 xl:grid-cols-2">
      <StatSection title="ประเภทลูกค้า" options={typeOptions} onRetry={retry} />
      <StatSection title="เกรดลูกค้า" options={gradeOptions} onRetry={retry} />
      <StatSection
        title="ลูกค้าใหม่ต่อเดือน"
        options={newCustomerOptions}
        onRetry={retry}
      />
      <StatSection
        title="การกระจายมูลค่าลูกค้า"
        options={ltvOptions}
        onRetry={retry}
      />
      <StatSection
        className="xl:col-span-2"
        title="เกรดราคา × เดือน"
        options={matrixOptions}
        onRetry={retry}
      />
    </div>
  );
}