"use client";

import { useState } from "react";
import { createPortal } from "react-dom";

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
    tone: "border-[#1F3123] bg-[#1F3123] text-[#F0E3C2] dark:border-[#3A5243] dark:bg-[#223027] dark:text-[#DCE8DF]",
  },
  {
    tone: "border-[#38574A] bg-[#38574A] text-[#F0E3C2] dark:border-[#3C4E5E] dark:bg-[#232D36] dark:text-[#D7E2EC]",
  },
  {
    tone: "border-[#8C6D37] bg-[#8C6D37] text-[#FCF6EA] dark:border-[#7A5E2E] dark:bg-[#332919] dark:text-[#F0E1BE]",
  },
  {
    tone: "border-[#9E5B24] bg-[#9E5B24] text-[#FDF6EE] dark:border-[#85532A] dark:bg-[#362417] dark:text-[#F0D9C4]",
  },
  {
    tone: "border-[#8C4332] bg-[#8C4332] text-[#FCF2F0] dark:border-[#7D4438] dark:bg-[#35201B] dark:text-[#EED3CD]",
  },
  {
    tone: "border-[#6F2828] bg-[#6F2828] text-[#FAF0F0] dark:border-[#783B3B] dark:bg-[#341C1C] dark:text-[#EED1D1]",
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
    <span
      id={id}
      data-testid={`dashboard-grade-badges-${kind}`}
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-light transition-colors",
        step?.tone ?? "border-border bg-muted text-muted-foreground",
      )}
      title={value.label ?? `${GRADE_KIND_LABELS[kind]} ${code}`}
    >
      {step ? (
        <span
          id={`${id}-emoji`}
          data-testid="dashboard-grade-badges-emoji"
          aria-hidden="true"
          className="leading-none"
        >
          {gradeEmoji(code)}
        </span>
      ) : null}
      {code}
    </span>
  );
}

const GRADE_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

const GRADE_EMOJI: Record<string, string> = {
  A: "😄",
  B: "🙂",
  C: "😐",
  D: "😕",
  E: "😣",
  F: "😡",
};

function gradeEmoji(code: string | null | undefined): string {
  if (!code) return "—";
  return GRADE_EMOJI[code.trim().toUpperCase().slice(0, 1)] ?? "—";
}

/** Non-interactive colored emoji pill matching OverallGradeBadge (safe inside buttons/links). */
export function OverallGradePill({
  id,
  grade,
}: {
  id: string;
  grade?: string | null;
}) {
  const code = (grade ?? "").trim().toUpperCase();
  if (!code) return null;
  const step = gradeStep(code);
  return (
    <span
      id={id}
      data-testid="dashboard-overall-grade-pill"
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-light",
        step?.tone ?? "text-muted-foreground",
      )}
    >
      <span className="dashboard-overall-grade-pill-emoji" id={`${id}-emoji`} data-testid="dashboard-overall-grade-pill-emoji" aria-hidden="true">
        {gradeEmoji(code)}
      </span>
      <span className="dashboard-overall-grade-pill-code" id={`${id}-code`} data-testid="dashboard-overall-grade-pill-code">
        {code}
      </span>
    </span>
  );
}

/**
 * Combined overall customer grade badge with hover/focus tooltip detailing
 * the 3 weighted sub-grades (price 45%, talk 35%, urgency 20%) and emojis.
 */
export function OverallGradeBadge({
  id,
  grade,
  score,
  note,
  priceCode,
  talkCode,
  urgencyCode,
}: {
  id: string;
  grade?: string | null;
  score?: number | null;
  note?: string | null;
  priceCode?: string | null;
  talkCode?: string | null;
  urgencyCode?: string | null;
}) {
  const [pos, setPos] = useState<{
    left: number;
    top: number;
    placeAbove: boolean;
  } | null>(null);
  const code = (grade ?? "").trim().toUpperCase();

  if (!code) {
    return (
      <span
        id={`${id}-empty`}
        data-testid="dashboard-overall-grade-empty"
        className="text-xs text-muted-foreground"
      >
        -
      </span>
    );
  }

  const step = gradeStep(code);
  const scoreText =
    typeof score === "number" && Number.isFinite(score)
      ? `${score.toFixed(2)}/5`
      : null;

  const showTooltip = (el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const tooltipHeight = 128;
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < tooltipHeight + 16 && rect.top > tooltipHeight;
    const halfWidth = 112;
    const left = Math.max(
      halfWidth + 8,
      Math.min(window.innerWidth - halfWidth - 8, rect.left + rect.width / 2),
    );
    setPos({
      left,
      top: placeAbove ? rect.top - 8 : rect.bottom + 8,
      placeAbove,
    });
  };

  const hideTooltip = () => setPos(null);

  return (
    <div
      id={`${id}-wrap`}
      data-testid="dashboard-overall-grade-wrap"
      className="relative inline-flex"
    >
      <button
        id={id}
        data-testid="dashboard-overall-grade-btn"
        type="button"
        onMouseEnter={(e) => showTooltip(e.currentTarget)}
        onMouseLeave={hideTooltip}
        onFocus={(e) => showTooltip(e.currentTarget)}
        onBlur={hideTooltip}
        className={cn(
          "inline-flex cursor-help items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-light transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          step?.tone ?? "text-muted-foreground",
        )}
        aria-label={note ?? `เกรดรวม ${code}`}
      >
        <span className="dashboard-overall-grade-emoji" id={`${id}-emoji`} data-testid="dashboard-overall-grade-emoji" aria-hidden="true">
          {gradeEmoji(code)}
        </span>
        <span className="dashboard-overall-grade-code" id={`${id}-code`} data-testid="dashboard-overall-grade-code">
          {code}
        </span>
      </button>

      {pos && typeof document !== "undefined"
        ? createPortal(
            <div
              id={`${id}-tooltip`}
              data-testid="dashboard-overall-grade-tooltip"
              role="tooltip"
              style={{ left: pos.left, top: pos.top }}
              className={cn(
                "pointer-events-none fixed z-[100] flex w-56 max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-col gap-1.5 rounded-lg border border-border bg-popover p-2.5 text-left text-xs text-popover-foreground shadow-lg",
                pos.placeAbove && "-translate-y-full",
              )}
            >
              <div id={`${id}-tooltip-head`} data-testid="dashboard-overall-grade-tooltip-head" className="flex items-center justify-between border-b border-border/60 pb-1 font-medium">
                <span className="dashboard-overall-grade-tooltip-title" id={`${id}-tooltip-title`} data-testid="dashboard-overall-grade-tooltip-title">
                  {gradeEmoji(code)} เกรดรวม {code}
                </span>
                {scoreText ? (
                  <span id={`${id}-tooltip-score`} data-testid="dashboard-overall-grade-tooltip-score" className="tabular-nums text-muted-foreground">
                    {scoreText}
                  </span>
                ) : null}
              </div>
              <div id={`${id}-tooltip-rows`} data-testid="dashboard-overall-grade-tooltip-rows" className="space-y-1">
                <div id={`${id}-row-price`} data-testid="dashboard-overall-grade-row-price" className="flex items-center justify-between">
                  <span id={`${id}-row-price-lbl`} data-testid="dashboard-overall-grade-row-price-lbl" className="text-muted-foreground">การต่อรอง (45%)</span>
                  <span id={`${id}-row-price-val`} data-testid="dashboard-overall-grade-row-price-val" className="font-medium">
                    {gradeEmoji(priceCode)} {priceCode ?? "-"}
                  </span>
                </div>
                <div id={`${id}-row-talk`} data-testid="dashboard-overall-grade-row-talk" className="flex items-center justify-between">
                  <span id={`${id}-row-talk-lbl`} data-testid="dashboard-overall-grade-row-talk-lbl" className="text-muted-foreground">การคุย (35%)</span>
                  <span id={`${id}-row-talk-val`} data-testid="dashboard-overall-grade-row-talk-val" className="font-medium">
                    {gradeEmoji(talkCode)} {talkCode ?? "-"}
                  </span>
                </div>
                <div id={`${id}-row-urgency`} data-testid="dashboard-overall-grade-row-urgency" className="flex items-center justify-between">
                  <span id={`${id}-row-urgency-lbl`} data-testid="dashboard-overall-grade-row-urgency-lbl" className="text-muted-foreground">ความด่วน (20%)</span>
                  <span id={`${id}-row-urgency-val`} data-testid="dashboard-overall-grade-row-urgency-val" className="font-medium">
                    {gradeEmoji(urgencyCode)} {urgencyCode ?? "-"}
                  </span>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

const GRADE_BAR_COLORS = [
  "bg-[#1F3123] dark:bg-[#4A6B54]",
  "bg-[#38574A] dark:bg-[#4D6375]",
  "bg-[#8C6D37] dark:bg-[#A67C3B]",
  "bg-[#9E5B24] dark:bg-[#9C6639]",
  "bg-[#8C4332] dark:bg-[#91564A]",
  "bg-[#6F2828] dark:bg-[#8C4B4B]",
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
