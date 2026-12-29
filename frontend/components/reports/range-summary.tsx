"use client";

import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
import { formatCount, formatMargin, formatTHB } from "@/lib/format";

export type RangeBounds = { from?: string; to?: string };

export type DailyVisualMode = "bars" | "calendar" | "heatmap";

export type SummaryLike = {
  orders_count: number;
  revenue_satang: number;
  profit_satang?: number | null;
  margin_bp?: number | null;
};

/** Inclusive number of calendar days between `from` and `to` (YYYY-MM-DD). */
export function rangeDayCount(range?: RangeBounds): number | null {
  if (!range?.from || !range?.to) return null;
  const start = new Date(`${range.from}T00:00:00`);
  const end = new Date(`${range.to}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1);
}

/** Adaptive visual selector for daily sales across reports and order stats. */
export function getDailyVisualMode(range?: RangeBounds): DailyVisualMode {
  const days = rangeDayCount(range);
  if (days === null) return "heatmap";
  if (days <= 10) return "bars";
  if (days <= 62) return "calendar";
  return "heatmap";
}

/** Formats ISO YYYY-MM-DD into compact Thai Buddhist Era date, e.g. "29 ธ.ค. 2569". */
export function formatThaiShortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${d.toLocaleString("th-TH", { month: "short" })} ${d.getFullYear() + 543}`;
}

export function RangeSummaryBanner({
  summary,
  range,
  prefix = "ช่วงที่เลือก",
  id = "reports-range-summary-banner",
}: {
  summary: SummaryLike;
  range?: RangeBounds;
  prefix?: string;
  id?: string;
}) {
  const canSeeMargin = useCanSeeMargin();
  const avg =
    summary.orders_count > 0
      ? Math.round(summary.revenue_satang / summary.orders_count)
      : 0;
  const rangeLabel =
    range?.from && range?.to
      ? `${formatThaiShortDate(range.from)} – ${formatThaiShortDate(range.to)}`
      : "ตลอดกาล";

  const showProfit =
    canSeeMargin &&
    typeof summary.profit_satang === "number";

  return (
    <div
      id={id}
      data-testid={id}
      className="rounded-xl border border-border bg-card px-4 py-3 text-sm leading-relaxed text-foreground"
    >
      <span className="font-medium text-muted-foreground">
        {prefix} ({rangeLabel}):{" "}
      </span>
      <span className="whitespace-nowrap">
        ขายได้ <strong className="tabular-nums">{formatCount(summary.orders_count)}</strong> ออเดอร์
      </span>
      {" · "}
      <span className="whitespace-nowrap">
        รายได้ <strong className="tabular-nums">{formatTHB(summary.revenue_satang)}</strong>
      </span>
      {showProfit ? (
        <>
          {" · "}
          <span className="whitespace-nowrap">
            กำไรสุทธิ <strong className="tabular-nums">{formatTHB(summary.profit_satang as number)}</strong>
            {typeof summary.margin_bp === "number" ? (
              <>
                {" "}
                <span className="tabular-nums text-muted-foreground">
                  ({formatMargin(summary.margin_bp)})
                </span>
              </>
            ) : null}
          </span>
        </>
      ) : null}
      {" · "}
      <span className="whitespace-nowrap">
        เฉลี่ย <strong className="tabular-nums">{formatTHB(avg)}</strong>/ออเดอร์
      </span>
    </div>
  );
}
