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

const gradeKinds = [
  { key: "price", label: "ราคา" },
  { key: "talk", label: "คุย" },
  { key: "urgency", label: "ด่วน" },
] as const;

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

export function GradeBadges({
  price,
  talk,
  urgency,
}: {
  price: GradeValue;
  talk: GradeValue;
  urgency: GradeValue;
}) {
  const grades = { price, talk, urgency };
  const present = gradeKinds.filter(({ key }) => grades[key].code);

  if (present.length === 0) {
    return <span data-testid="dashboard-grade-badges-span-1" className="text-xs text-muted-foreground">-</span>;
  }

  return (
    <div data-testid="dashboard-grade-badges-div-1" className="flex flex-wrap gap-1">
      {present.map(({ key, label }) => {
        const grade = grades[key];
        const code = grade.code ?? "";
        const step = gradeStep(code);
        const Face = step?.Face;
        return (
          <Badge
            key={key}
            variant="outline"
            className={cn(
              "gap-1 whitespace-nowrap px-1.5 py-0 font-medium",
              step?.tone ?? "text-muted-foreground",
            )}
            title={grade.label ?? `${label} ${code}`}
          >
            {Face ? (
              <Face
                data-testid="dashboard-grade-badges-svg-1"
                aria-hidden
                className="h-3.5 w-3.5"
              />
            ) : null}
            <span data-testid="dashboard-grade-badges-span-2" aria-hidden>
              {label}
            </span>
            {code}
          </Badge>
        );
      })}
    </div>
  );
}