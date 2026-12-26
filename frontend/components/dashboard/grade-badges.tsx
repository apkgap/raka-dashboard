"use client";

import {
  RiEmotionHappyLine,
  RiEmotionLaughLine,
  RiEmotionNormalLine,
  RiEmotionSadLine,
  RiEmotionUnhappyFill,
  RiEmotionUnhappyLine,
} from "@remixicon/react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type GradeValue = {
  code: string | null;
  label: string | null;
};

/** The three dimensions every customer and order is graded on. */
export type GradeKind = "price" | "talk" | "urgency";

export const GRADE_KIND_LABELS: Record<GradeKind, string> = {
  price: "การต่อรอง",
  talk: "การคุย",
  urgency: "ความด่วน",
};

/**
 * Grades run A (best) to F (worst) in all three dimensions, and each step up the
 * alphabet is one step worse for the shop. A face reads that step faster than the
 * letter alone, and the badge colour repeats it when scanning a whole row.
 */
const GRADE_STEPS = [
  {
    Face: RiEmotionLaughLine,
    tone: "border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  },
  {
    Face: RiEmotionHappyLine,
    tone: "border-teal-300 bg-teal-100 text-teal-800 dark:border-teal-700 dark:bg-teal-950 dark:text-teal-300",
  },
  {
    Face: RiEmotionNormalLine,
    tone: "border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300",
  },
  {
    Face: RiEmotionSadLine,
    tone: "border-orange-300 bg-orange-100 text-orange-800 dark:border-orange-700 dark:bg-orange-950 dark:text-orange-300",
  },
  {
    Face: RiEmotionUnhappyLine,
    tone: "border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-300",
  },
  {
    Face: RiEmotionUnhappyFill,
    tone: "border-red-400 bg-red-100 text-red-800 dark:border-red-700 dark:bg-red-950 dark:text-red-300",
  },
];

function gradeStep(code: string) {
  const step = "ABCDEF".indexOf(code.trim().toUpperCase().slice(0, 1));
  return step >= 0 ? GRADE_STEPS[step] : null;
}

/**
 * One grade cell. The table header already says which dimension the column is,
 * so the badge carries the face, the letter and the colour, not the Thai name.
 */
export function GradeBadge({
  kind,
  value,
  id,
}: {
  kind: GradeKind;
  value: GradeValue;
  /** Needed per row: the same component renders once per order or customer. */
  id: string;
}) {
  const code = value.code ?? "";

  if (!code) {
    return (
      <span
        id={`${id}-empty`}
        data-testid="dashboard-grade-badges-span-1"
        className="text-xs text-muted-foreground"
      >
        -
      </span>
    );
  }

  const step = gradeStep(code);

  return (
    <Badge
      id={id}
      data-testid={`dashboard-grade-badges-${kind}`}
      variant="outline"
      className={cn(
        "gap-1 whitespace-nowrap px-1.5 py-0 text-xs font-medium",
        step?.tone ?? "text-muted-foreground",
      )}
      title={value.label ?? `${GRADE_KIND_LABELS[kind]} ${code}`}
    >
      {step ? (
        <step.Face
          id={`${id}-icon`}
          data-testid="dashboard-grade-badges-svg-1"
          aria-hidden
          className="h-3.5 w-3.5"
        />
      ) : null}
      {code}
    </Badge>
  );
}

const GRADE_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

const GRADE_BAR_COLORS = [
  "bg-emerald-500",
  "bg-teal-500",
  "bg-amber-500",
  "bg-orange-500",
  "bg-rose-500",
  "bg-red-500",
] as const;

/**
 * Rich grade row with a color-coded GradeBadge, description, and A–F visual
 * scale bar. Use in detail cards (order/customer) where there is room to read
 * the full meaning at a glance.
 */
export function GradeScaleRow({
  id,
  kind,
  label,
  value,
}: {
  id: string;
  kind: GradeKind;
  label: string;
  value: GradeValue;
}) {
  const code = (value.code ?? "").trim().toUpperCase().slice(0, 1);
  const idx = GRADE_LETTERS.indexOf(code as (typeof GRADE_LETTERS)[number]);

  return (
    <div
      id={id}
      data-testid="dashboard-grade-scale-row"
      className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3"
    >
      <div
        id={`${id}-header`}
        data-testid="dashboard-grade-scale-header"
        className="flex flex-wrap items-center justify-between gap-2"
      >
        <div
          id={`${id}-meta`}
          data-testid="dashboard-grade-scale-meta"
          className="flex min-w-0 flex-col gap-0.5"
        >
          <span
            id={`${id}-label`}
            data-testid="dashboard-grade-scale-label"
            className="text-xs text-muted-foreground"
          >
            {label}
          </span>
          <span
            id={`${id}-desc`}
            data-testid="dashboard-grade-scale-desc"
            className="truncate text-sm font-medium text-foreground"
          >
            {value.label ?? (code ? `เกรด ${code}` : "ไม่ระบุ")}
          </span>
        </div>
        <GradeBadge id={`${id}-badge`} kind={kind} value={value} />
      </div>

      <div
        id={`${id}-meter`}
        data-testid="dashboard-grade-scale-meter"
        className="grid grid-cols-6 gap-1"
        aria-hidden
      >
        {GRADE_LETTERS.map((letter, stepIndex) => {
          const active = idx >= 0 && stepIndex === idx;
          const passed = idx >= 0 && stepIndex < idx;
          return (
            <div
              id={`${id}-seg-${letter}`}
              data-testid="dashboard-grade-scale-seg"
              key={letter}
              className="flex flex-col items-center gap-1"
            >
              <span
                id={`${id}-bar-${letter}`}
                data-testid="dashboard-grade-scale-bar"
                className={cn(
                  "h-1.5 w-full rounded-full transition-colors",
                  active
                    ? GRADE_BAR_COLORS[idx]
                    : passed
                      ? "bg-muted-foreground/30"
                      : "bg-muted",
                )}
              />
              <span
                id={`${id}-tick-${letter}`}
                data-testid="dashboard-grade-scale-tick"
                className={cn(
                  "font-mono text-[10px] leading-none",
                  active ? "font-semibold text-foreground" : "text-muted-foreground/60",
                )}
              >
                {letter}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}