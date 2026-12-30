"use client";

import { useEffect, useMemo, useState } from "react";

import { BarsChart } from "@/components/charts/bars";
import { DonutShare } from "@/components/charts/donut";
import type { HeatKey } from "@/components/charts/heatmap";
import { LineChartTrend } from "@/components/charts/line-trend";
import { isMatrixDimensionPending, pendingMessage, reasonText } from "@/components/stats/errors";
import { MatrixMonthHeatmap, matrixRowTotals } from "@/components/stats/matrix-heatmap";
import { StatSection, type StatOption } from "@/components/stats/stat-section";
import { getMatrixReport } from "@/lib/api/analytics";
import { getPaymentSeries } from "@/lib/api/payments";
import type { DateRange } from "@/lib/date-range";
import { formatCount, formatMonth, formatTHB } from "@/lib/format";
import type {
  PaymentsSummary,
  PaymentSeriesResponse,
  PaymentMethodTotal,
} from "@/types/api";
import type { MatrixReport } from "@/types/analytics";

const MATRIX_PATH = "/reports/matrix?rows=payment_method";

function methodRow(row: HeatKey): string {
  return row.key === "unknown" ? "ไม่ระบุ" : row.label;
}

/**
 * The payments stats block. `summary` is already on the page from the existing
 * `/payments/summary` call, so only the ledger series and the method × month
 * matrix are fetched here — and only once the reader opens the panel, because
 * the page mounts this component inside the collapsible block.
 */
export function PaymentStats({
  summary,
  summaryLoading,
  summaryError,
  range,
}: {
  summary: PaymentsSummary | null;
  summaryLoading: boolean;
  summaryError: Error | null;
  range: DateRange | null;
}) {
  const [series, setSeries] = useState<PaymentSeriesResponse | null>(null);
  const [seriesError, setSeriesError] = useState<string | null>(null);
  const [matrix, setMatrix] = useState<MatrixReport | null>(null);
  const [matrixError, setMatrixError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!range) {
      setSeries(null);
      setMatrix(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const signal = controller.signal;
    setLoading(true);

    Promise.allSettled([
      getPaymentSeries({ from: range.from, to: range.to }, signal),
      getMatrixReport(
        "payment_method",
        { from: range.from, to: range.to },
        signal,
      ),
    ]).then(([seriesResult, matrixResult]) => {
      if (signal.aborted) {
        return;
      }
      setSeries(seriesResult.status === "fulfilled" ? seriesResult.value : null);
      setSeriesError(
        seriesResult.status === "rejected" ? reasonText(seriesResult.reason) : null,
      );
      setMatrix(matrixResult.status === "fulfilled" ? matrixResult.value : null);
      setMatrixError(
        matrixResult.status === "rejected"
          ? isMatrixDimensionPending(matrixResult.reason)
            ? pendingMessage(MATRIX_PATH)
            : reasonText(matrixResult.reason)
          : null,
      );
      setLoading(false);
    });

    return () => controller.abort();
  }, [range, reloadKey]);

  const retry = () => setReloadKey((value) => value + 1);

  const methodOptions = useMemo<StatOption[]>(() => {
    const methods: PaymentMethodTotal[] = summary?.by_method ?? [];
    const rows = methods.map((method) => ({
      label: method.label,
      value: method.amount_satang,
    }));
    const total = rows.reduce((sum, row) => sum + row.value, 0);
    const top = methods.reduce<PaymentMethodTotal | null>(
      (best, method) =>
        best === null || method.amount_satang > best.amount_satang ? method : best,
      null,
    );
    const topShare =
      top && total > 0 ? Math.round((top.amount_satang / total) * 100) : 0;
    const methodState = summaryLoading
      ? "loading"
      : summaryError
        ? "error"
        : "ready";

    const matrixRows = matrix ? matrixRowTotals(matrix, "orders", methodRow) : [];
    const matrixTotal = matrixRows.reduce((sum, row) => sum + row.value, 0);
    const months = matrix?.cols.length ?? 0;
    const matrixState = loading ? "loading" : matrixError ? "error" : "ready";

    return [
      {
        value: "donut",
        label: "สัดส่วน",
        summary:
          top && summary
            ? `รวม ${formatTHB(total)} · ${formatCount(rows.length)} วิธี · มากที่สุด ${
                top.label
              } ${topShare}%`
            : undefined,
        state: methodState,
        error: summaryError ? reasonText(summaryError) : undefined,
        chart: summary ? (
          <DonutShare
            title="สัดส่วนยอดรับชำระตามวิธีจ่าย"
            description="ยอดเงินที่รับเข้าจริงตามวิธีจ่ายในช่วงวันที่เลือก"
            rows={rows}
            valueKind="baht"
            height="sm"
            emptyMessage="ยังไม่มีการรับชำระในช่วงนี้"
          />
        ) : undefined,
      },
      {
        value: "bars",
        label: "ยอดต่อช่องทาง",
        summary:
          top && summary
            ? `มากที่สุด ${top.label} ${formatTHB(top.amount_satang)} · ${formatCount(
                top.count,
              )} รายการ`
            : undefined,
        state: methodState,
        error: summaryError ? reasonText(summaryError) : undefined,
        chart: (
          <BarsChart
            title="ยอดรับชำระต่อช่องทาง"
            description="เทียบยอดเงินที่รับเข้าตามวิธีจ่าย เรียงจากมากไปน้อย"
            rows={rows.map((row) => ({ label: row.label, values: [row.value] }))}
            series={[{ label: "ยอดรับชำระ", valueKind: "baht" }]}
            orientation="horizontal"
            labelWidth={112}
            height="sm"
            emptyMessage="ยังไม่มีการรับชำระในช่วงนี้"
          />
        ),
      },
      {
        value: "heatmap",
        label: "วิธีจ่าย × เดือน",
        summary: matrix
          ? `${formatCount(matrixTotal)} รายการ · ${formatCount(
              months,
            )} เดือน · แถว = วิธีจ่าย คอลัมน์ = เดือน`
          : undefined,
        state: matrixState,
        error: matrixError ?? undefined,
        chart: matrix ? (
          <MatrixMonthHeatmap
            title="วิธีจ่าย × เดือน"
            description="แถว = วิธีจ่าย · คอลัมน์ = เดือน · ตัวเลขในช่องคือจำนวนรายการรับชำระ สีเข้มคือมาก"
            matrix={matrix}
            metric="orders"
            labelOf={methodRow}
            emptyMessage="ยังไม่มีข้อมูลวิธีจ่าย × เดือน"
          />
        ) : undefined,
      },
    ];
  }, [loading, matrix, matrixError, summary, summaryError, summaryLoading]);

  const seriesOptions = useMemo<StatOption[]>(() => {
    const items = series?.items ?? [];
    const points = items.map((point) => ({
      x: formatMonth(point.month),
      y: point.in_satang,
    }));
    const sumIn = items.reduce((sum, point) => sum + point.in_satang, 0);
    const sumOut = items.reduce((sum, point) => sum + point.out_satang, 0);
    const last = items.length > 0 ? items[items.length - 1] : null;

    return [
      {
        value: "line",
        label: "รับเงินรายเดือน",
        summary: last
          ? `${formatCount(items.length)} เดือน · รับรวม ${formatTHB(
              sumIn,
            )} · ล่าสุด ${formatMonth(last.month)} ${formatTHB(last.in_satang)}${
              sumOut > 0 ? ` · จ่ายออก ${formatTHB(sumOut)}` : ""
            }`
          : undefined,
        state: loading ? "loading" : seriesError ? "error" : "ready",
        error: seriesError ?? undefined,
        chart: (
          <LineChartTrend
            title="รับเงินรายเดือน"
            description="เงินที่เข้าบัญชีจริงในแต่ละเดือนจากสมุดการชำระเงิน — คนละชุดกับยอดขายของออเดอร์"
            points={points}
            label="รับเข้า"
            valueKind="baht"
            height="sm"
            emptyMessage="ยังไม่มีการรับชำระในช่วงนี้"
          />
        ),
      },
    ];
  }, [loading, series, seriesError]);

  return (
    <div id="payments-payment-stats-div-1" data-testid="payments-payment-stats-div-1" className="grid min-w-0 gap-5 xl:grid-cols-2">
      <StatSection title="วิธีจ่าย" options={methodOptions} onRetry={retry} />
      <StatSection
        title="รับเงินรายเดือน"
        options={seriesOptions}
        onRetry={retry}
      />
    </div>
  );
}