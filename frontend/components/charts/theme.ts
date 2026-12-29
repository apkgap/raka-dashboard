// The single source of colour, unit conversion and formatting for every chart.
//
// Rules this file exists to enforce (docs/chart-kit.md):
// - five categorical colours plus one neutral; nobody else hardcodes a colour
// - money arrives as satang and is converted once here (`toBaht`), then shown
//   through `formatTHB` in tooltips so the whole app reads the same currency
import type { ChartConfig } from "@/components/ui/chart";
import { formatCount, formatMargin, formatTHB } from "@/lib/format";

/** The five categorical colours (muted luxury — zero neon), in priority order. */
export const CHART_CATEGORICAL = [
  "hsl(var(--primary))",
  "hsl(207 24% 48%)",
  "hsl(37 46% 47%)",
  "hsl(138 18% 44%)",
  "hsl(4 32% 48%)",
] as const;

/** Anything that is not one of the five: "อื่น ๆ", axes, grid, empty cells. */
export const CHART_NEUTRAL = "hsl(var(--muted-foreground))";
export const CHART_MUTED = "hsl(var(--muted))";
export const CHART_AXIS = "hsl(var(--muted-foreground))";
export const CHART_TRANSPARENT = "transparent";

/** Waterfall semantics: costs go down, income and the closing total go up. */
export const CHART_POSITIVE = CHART_CATEGORICAL[3];
export const CHART_NEGATIVE = CHART_CATEGORICAL[2];
export const CHART_TOTAL = CHART_CATEGORICAL[0];

/** A donut keeps at most five slices, a stacked bar at most four layers. */
export const MAX_DONUT_SLICES = 5;
export const MAX_STACK_SERIES = 4;
export const OTHER_PREFIX = "อื่น ๆ";

/** Heat levels, 1-5. Index 0 is the empty bucket (`--heat-0`), not a step. */
export const HEAT_STEPS = [0.15, 0.3, 0.5, 0.75, 1] as const;

export const CHART_HEIGHTS = {
  xs: "h-[140px]",
  sm: "h-[220px]",
  md: "h-[280px]",
  lg: "h-[320px]",
  xl: "h-[380px]",
} as const;

export type ChartHeight = keyof typeof CHART_HEIGHTS;

/**
 * The unit a series carries. Charts never format a value themselves: they call
 * `formatValue` / `formatAxis` with the kind they were given.
 */
export type ValueKind = "baht" | "count" | "percent" | "bp" | "plain";

export function seriesColor(index: number): string {
  return CHART_CATEGORICAL[index] ?? CHART_NEUTRAL;
}

/** satang → baht. The only place a chart changes the unit of money. */
export function toBaht(satang: number): number {
  return satang / 100;
}

/**
 * The value a chart plots: money is still satang on the way in, so every chart
 * runs its numbers through here exactly once.
 */
export function toDisplay(kind: ValueKind, value: number): number {
  return kind === "baht" ? toBaht(value) : value;
}

/**
 * Tooltip/table formatting. `value` is in the chart's own unit: baht for money
 * (because the kit already ran `toBaht`), percent for a percentage series.
 */
export function formatValue(kind: ValueKind, value: number): string {
  switch (kind) {
    case "baht":
      return formatTHB(value * 100);
    case "percent":
      return `${value.toLocaleString("th-TH", { maximumFractionDigits: 1 })}%`;
    case "bp":
      return formatMargin(value);
    case "count":
    case "plain":
    default:
      return formatCount(value);
  }
}

/** Axis labels use plain comma-formatted baht (e.g. 25,000 instead of "25 พัน"). */
export function formatAxis(kind: ValueKind, value: number): string {
  switch (kind) {
    case "baht":
      return Math.round(value).toLocaleString("en-US");
    case "percent":
      return `${value.toLocaleString("th-TH", { maximumFractionDigits: 1 })}%`;
    case "bp":
      return formatMargin(value);
    case "count":
    case "plain":
    default:
      return formatCount(value);
  }
}

export function kindFor(
  kinds: Record<string, ValueKind>,
  dataKey: unknown,
): ValueKind {
  return kinds[String(dataKey ?? "")] ?? "count";
}

/** Build the ChartContainer config for a list of series, colouring by order. */
export function seriesConfig(
  entries: { key: string; label: string; color?: string; colorIndex?: number }[],
): ChartConfig {
  const config: ChartConfig = {};
  entries.forEach((entry, index) => {
    config[entry.key] = {
      label: entry.label,
      color: entry.color ?? seriesColor(entry.colorIndex ?? index),
    };
  });
  return config;
}

export type ChartA11y = { role: "img"; "aria-label": string };

/** Every chart is a picture with a one-sentence summary for screen readers. */
export function a11yProps(label: string): ChartA11y {
  return { role: "img", "aria-label": label };
}

/** "ขึ้น" / "ลง" / "ทรงตัว" over the first-to-last span of a series. */
export function describeTrend(
  values: number[],
): "ขึ้น" | "ลง" | "ทรงตัว" {
  if (values.length < 2) {
    return "ทรงตัว";
  }
  const first = values[0];
  const last = values[values.length - 1];
  const scale = Math.max(...values.map((value) => Math.abs(value)), 1);
  if (Math.abs(last - first) / scale < 0.02) {
    return "ทรงตัว";
  }
  return last > first ? "ขึ้น" : "ลง";
}

export function minMax(values: number[]): { min: number; max: number } {
  if (values.length === 0) {
    return { min: 0, max: 0 };
  }
  return {
    min: Math.min(...values),
    max: Math.max(...values),
  };
}

/** Level 0 = empty cell, 1–5 = the five heat steps. */
export function heatLevel(value: number, max: number): number {
  if (!(value > 0) || !(max > 0)) {
    return 0;
  }
  return Math.min(
    HEAT_STEPS.length,
    Math.max(1, Math.ceil((value / max) * HEAT_STEPS.length)),
  );
}

export function heatCellStyle(level: number): { backgroundColor: string } {
  const step = Math.min(HEAT_STEPS.length, Math.max(0, Math.round(level)));
  return { backgroundColor: `hsl(var(--heat-${step}))` };
}

/**
 * "Nice" bin width (1/2/5 × 10^k) so raw values can be binned in the browser
 * when the API has not precomputed the bins.
 */
export function niceStep(span: number, targetBins: number): number {
  if (!(span > 0) || !(targetBins > 0)) {
    return 1;
  }
  const rough = span / targetBins;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const normalized = rough / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}