"use client";

import { useMemo } from "react";

import {
  type ValueKind,
  a11yProps,
  describeTrend,
  formatValue,
  minMax,
  seriesColor,
  toBaht,
} from "@/components/charts/theme";
import { cn } from "@/lib/utils";

const VIEW_WIDTH = 100;
const VIEW_HEIGHT = 28;
const PAD = 2;

export type SparklineProps = {
  /** Satang when `valueKind` is "baht", the displayed unit otherwise. */
  values: number[];
  label: string;
  valueKind?: ValueKind;
  className?: string;
};

/**
 * Form #6 — sparkline: a hint of direction inside a KPI card. No axes and no
 * tooltip by design; the aria-label carries direction and range instead.
 */
export function Sparkline({
  values,
  label,
  valueKind = "count",
  className,
}: SparklineProps) {
  const series = useMemo(
    () => (valueKind === "baht" ? values.map(toBaht) : values),
    [valueKind, values],
  );

  const path = useMemo(() => {
    if (series.length < 2) {
      return null;
    }
    const { min, max } = minMax(series);
    const span = max - min || 1;
    const step = (VIEW_WIDTH - PAD * 2) / (series.length - 1);
    const points = series.map((value, index) => {
      const x = PAD + index * step;
      const y =
        PAD + (VIEW_HEIGHT - PAD * 2) * (1 - (value - min) / span);
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    });
    return {
      line: points.join(" "),
      last: points[points.length - 1].split(","),
      min,
      max,
    };
  }, [series]);

  if (path === null) {
    return null;
  }

  const trend = describeTrend(series);
  const ariaLabel = `${label}: แนวโน้ม${trend} ${series.length} จุด ระหว่าง ${formatValue(
    valueKind,
    path.min,
  )} ถึง ${formatValue(valueKind, path.max)}`;

  return (
    <svg id="charts-sparkline-svg-1" data-testid="charts-sparkline-svg-1"
      className={cn("h-8 w-full overflow-visible", className)}
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      preserveAspectRatio="none"
      {...a11yProps(ariaLabel)}
    >
      <polyline id="charts-sparkline-polyline-1" className="charts-sparkline-polyline-1" data-testid="charts-sparkline-polyline-1"
        points={path.line}
        fill="none"
        stroke={seriesColor(0)}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle id="charts-sparkline-circle-1" className="charts-sparkline-circle-1" data-testid="charts-sparkline-circle-1"
        cx={path.last[0]}
        cy={path.last[1]}
        r={2}
        fill={seriesColor(0)}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}