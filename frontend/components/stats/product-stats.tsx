"use client";

import { useEffect, useMemo, useState } from "react";

import { BarsChart } from "@/components/charts/bars";
import { DonutShare } from "@/components/charts/donut";
import type { HeatKey } from "@/components/charts/heatmap";
import { StatCard } from "@/components/dashboard/stat-card";
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
import { BucketBars } from "@/components/stats/bucket-bars";
import { isMatrixDimensionPending, pendingMessage, reasonText } from "@/components/stats/errors";
import { MatrixMonthHeatmap, matrixRowTotals } from "@/components/stats/matrix-heatmap";
import { StatSection, type StatOption } from "@/components/stats/stat-section";
import { getMatrixReport, getProductMix } from "@/lib/api/analytics";
import { getMonthlyReport } from "@/lib/api/reports";
import { formatCount, formatMonth, formatTHB } from "@/lib/format";
import { productCategoryLabel } from "@/lib/product-categories";
import type { MonthlyReportRow, ProductMix, ProductPriceBucket } from "@/types/api";
import type { MatrixReport } from "@/types/analytics";

const MATRIX_PATH = "/reports/matrix?rows=product_category";

type ProductStats = {
  mix: ProductMix | null;
  mixError: string | null;
  monthly: MonthlyReportRow[];
  monthlyError: string | null;
  matrix: MatrixReport | null;
  matrixError: string | null;
};

const EMPTY_STATS: ProductStats = {
  mix: null,
  mixError: null,
  monthly: [],
  monthlyError: null,
  matrix: null,
  matrixError: null,
};

function categoryRow(row: HeatKey): string {
  return productCategoryLabel(row.key);
}

/**
 * The "สถิติสินค้า" panel body, mounted only when the panel is opened so the
 * catalog snapshot, the monthly series and the category matrix all load lazily.
 */
export function ProductStatsPanel() {
  const canSeeMargin = useCanSeeMargin();
  const [stats, setStats] = useState<ProductStats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    setLoading(true);

    Promise.allSettled([
      getProductMix({}, signal),
      getMonthlyReport({}, signal),
      getMatrixReport("product_category", {}, signal),
    ]).then(([mix, monthly, matrix]) => {
      if (signal.aborted) {
        return;
      }
      setStats({
        mix: mix.status === "fulfilled" ? mix.value : null,
        mixError: mix.status === "rejected" ? reasonText(mix.reason) : null,
        monthly: monthly.status === "fulfilled" ? monthly.value.items : [],
        monthlyError:
          monthly.status === "rejected" ? reasonText(monthly.reason) : null,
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

  const monthlyOptions = useMemo<StatOption[]>(() => {
    const rows = stats.monthly;
    const revenueSeries = rows.map((row) => row.revenue_satang);
    const profitSeries = rows.map((row) => row.profit_satang);
    const orderSeries = rows.map((row) => row.orders_count);
    const revenueTotal = revenueSeries.reduce((sum, value) => sum + value, 0);
    const profitTotal = profitSeries.reduce((sum, value) => sum + value, 0);
    const last = rows.length > 0 ? rows[rows.length - 1] : null;

    return [
      {
        value: "kpi",
        label: "Monthly KPIs",
        summary: rows.length > 0
          ? `${formatCount(rows.length)} เดือน · ล่าสุด ${formatMonth(last?.month ?? "")}`
          : undefined,
        state: loading ? "loading" : stats.monthlyError ? "error" : "ready",
        error: stats.monthlyError ?? undefined,
        chart:
          rows.length > 0 ? (
            <div id="stats-product-stats-div-1" data-testid="stats-product-stats-div-1" className="grid gap-3 sm:grid-cols-3">
              <StatCard
                label="รายได้ต่อเดือน"
                value={formatTHB(revenueTotal)}
                hint={`รวม ${formatCount(rows.length)} เดือน`}
                sparkline={{ values: revenueSeries, valueKind: "baht" }}
              />
              {canSeeMargin ? (
                <StatCard
                  label="กำไรต่อเดือน"
                  value={formatTHB(profitTotal)}
                  hint="หลังหักต้นทุน ค่าส่ง และค่าธรรมเนียม"
                  sparkline={{ values: profitSeries, valueKind: "baht" }}
                />
              ) : null}
              <StatCard
                label="ออเดอร์ต่อเดือน"
                value={formatCount(orderSeries.reduce((sum, value) => sum + value, 0))}
                hint="ไม่นับออเดอร์ที่ยกเลิกหรือคืนเงิน"
                sparkline={{ values: orderSeries }}
              />
            </div>
          ) : (
            <p id="stats-product-stats-p-1" data-testid="stats-product-stats-p-1" className="text-sm text-muted-foreground">
              ยังไม่มีข้อมูลรายเดือน
            </p>
          ),
      },
    ];
  }, [canSeeMargin, loading, stats.monthly, stats.monthlyError]);

  const statusOptions = useMemo<StatOption[]>(() => {
    const mix = stats.mix;
    const rows = mix
      ? [
          { label: "ใช้งาน", value: mix.active },
          { label: "เก็บถาวร", value: mix.archived },
        ]
      : [];
    return [
      {
        value: "status",
        label: "Product status",
        summary: mix
          ? `${formatCount(mix.total_products)} รายการ · ใช้งาน ${formatCount(
              mix.active,
            )} · เก็บถาวร ${formatCount(mix.archived)}`
          : undefined,
        state: loading ? "loading" : stats.mixError ? "error" : "ready",
        error: stats.mixError ?? undefined,
        chart: mix ? (
          <DonutShare
            title="สัดส่วนสถานะสินค้า"
            description="สินค้าทุกตัวในฐานที่ยังไม่ถูกลบ แยกเป็นใช้งานกับเก็บถาวร"
            rows={rows}
            valueKind="count"
            height="sm"
            emptyMessage="ยังไม่มีข้อมูลสถานะสินค้า"
          />
        ) : undefined,
      },
    ];
  }, [loading, stats.mix, stats.mixError]);

  const categoryOptions = useMemo<StatOption[]>(() => {
    const mix = stats.mix;
    const catalogRows = (mix?.by_category ?? []).map((category) => ({
      label: productCategoryLabel(category.value),
      value: category.count,
    }));
    const topCategory = catalogRows.reduce<{ label: string; value: number } | null>(
      (best, row) => (best === null || row.value > best.value ? row : best),
      null,
    );

    const matrix = stats.matrix;
    const orderRows = matrix ? matrixRowTotals(matrix, "orders", categoryRow) : [];
    const totalOrders = orderRows.reduce((sum, row) => sum + row.value, 0);
    const months = matrix?.cols.length ?? 0;
    const matrixState = loading ? "loading" : stats.matrixError ? "error" : "ready";

    return [
      {
        value: "catalog",
        label: "Catalog size",
        summary: mix
          ? `${formatCount(catalogRows.length)} หมวด · มากที่สุด ${
              topCategory ? `${topCategory.label} ${formatCount(topCategory.value)}` : "-"
            } รายการ`
          : undefined,
        state: loading ? "loading" : stats.mixError ? "error" : "ready",
        error: stats.mixError ?? undefined,
        chart: (
          <BarsChart
            title="จำนวนสินค้าตามหมวด"
            description="นับสินค้าในแค็ตตาล็อกวันนี้ ไม่ใช่ยอดขาย"
            rows={catalogRows.map((row) => ({
              label: row.label,
              values: [row.value],
            }))}
            series={[{ label: "จำนวนสินค้า", valueKind: "count" }]}
            orientation="horizontal"
            labelWidth={148}
            height="sm"
            emptyMessage="ยังไม่มีข้อมูลหมวดหมู่สินค้า"
          />
        ),
      },
      {
        value: "orders",
        label: "Orders by category",
        summary: matrix
          ? `รวม ${formatCount(totalOrders)} ออเดอร์ ใน ${formatCount(orderRows.length)} หมวด`
          : undefined,
        state: matrixState,
        error: stats.matrixError ?? undefined,
        chart: (
          <BarsChart
            title="ออเดอร์ตามหมวดสินค้า"
            description="รวมทุกเดือนในช่วงข้อมูล แยกตามหมวดของสินค้าในแต่ละบรรทัดออเดอร์"
            rows={orderRows.map((row) => ({ label: row.label, values: [row.value] }))}
            series={[{ label: "ออเดอร์", valueKind: "count" }]}
            orientation="horizontal"
            labelWidth={148}
            height="sm"
            emptyMessage="ยังไม่มีข้อมูลออเดอร์ตามหมวด"
          />
        ),
      },
      {
        value: "heatmap",
        label: "Category × Month",
        summary: matrix
          ? `${formatCount(totalOrders)} ออเดอร์ · ${formatCount(
              months,
            )} เดือน · แถว = หมวด คอลัมน์ = เดือน`
          : undefined,
        state: matrixState,
        error: stats.matrixError ?? undefined,
        chart: matrix ? (
          <MatrixMonthHeatmap
            title="หมวดสินค้า × เดือน"
            description="แถว = หมวดสินค้า · คอลัมน์ = เดือน · ตัวเลขในช่องคือจำนวนออเดอร์ สีเข้มคือมาก"
            matrix={matrix}
            metric="orders"
            labelOf={categoryRow}
            emptyMessage="ยังไม่มีข้อมูลหมวดสินค้า × เดือน"
          />
        ) : undefined,
      },
    ];
  }, [loading, stats.matrix, stats.matrixError, stats.mix, stats.mixError]);

  const priceOptions = useMemo<StatOption[]>(() => {
    const buckets: ProductPriceBucket[] = stats.mix?.price_buckets ?? [];
    const peak = buckets.reduce<ProductPriceBucket | null>(
      (best, bucket) => (best === null || bucket.count > best.count ? bucket : best),
      null,
    );
    return [
      {
        value: "price",
        label: "Price band",
        summary: peak
          ? `${formatCount(buckets.length)} ช่วง · ช่วง ${peak.label} บาท มีมากที่สุด ${formatCount(
              peak.count,
            )} รายการ`
          : undefined,
        state: loading ? "loading" : stats.mixError ? "error" : "ready",
        error: stats.mixError ?? undefined,
        chart: (
          <BucketBars
            title="การกระจายช่วงราคาสินค้า"
            description="ช่วงละ 500 บาท ถึง 5,000 บาท แล้วรวมเป็น 5,000+ · ขอบช่วงกำหนดที่ API"
            buckets={buckets.map((bucket) => ({
              label: bucket.label,
              count: bucket.count,
            }))}
            seriesLabel="จำนวนสินค้า"
            orientation="horizontal"
            labelWidth={96}
            emptyMessage="ยังไม่มีข้อมูลช่วงราคา"
          />
        ),
      },
    ];
  }, [loading, stats.mix, stats.mixError]);

  return (
    <div id="stats-product-stats-div-2" data-testid="stats-product-stats-div-2" className="grid min-w-0 gap-5 xl:grid-cols-2">
      <StatSection
        className="xl:col-span-2"
        title="รายได้และกำไรรายเดือน"
        description="แนวโน้มจิ๋วใน StatCard อ่านจาก /reports/monthly ชุดเดียวกับกราฟอื่น"
        options={monthlyOptions}
        onRetry={retry}
      />
      <StatSection title="สถานะสินค้า" options={statusOptions} onRetry={retry} />
      <StatSection title="ช่วงราคาสินค้า" options={priceOptions} onRetry={retry} />
      <StatSection
        className="xl:col-span-2"
        title="หมวดหมู่สินค้า"
        options={categoryOptions}
        onRetry={retry}
      />
    </div>
  );
}