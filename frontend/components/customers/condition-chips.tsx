"use client";

import { GradeBadge, type GradeKind } from "@/components/dashboard/grade-badges";
import { Badge } from "@/components/ui/badge";

export type ConditionChipItem = {
  label: string;
  value: string | null;
  code: string | null;
};

const LABEL_TO_GRADE_KIND: Record<string, GradeKind> = {
  เกรดราคา: "price",
  เกรดการคุย: "talk",
  เกรดความเร่งด่วน: "urgency",
};

export function ConditionChips({ conditions }: { conditions: ConditionChipItem[] }) {
  return (
    <div id="customers-condition-chips-div-1" data-testid="customers-condition-chips-div-1" className="flex flex-wrap gap-2">
      {conditions.map((condition) => {
        const gradeKind = LABEL_TO_GRADE_KIND[condition.label];
        return (
          <Badge
            id={`customers-condition-chips-span-1-${condition.label}`}
            data-testid="customers-condition-chips-span-1"
            key={condition.label}
            variant="outline"
            className="gap-2 rounded-lg bg-muted/35 px-3 py-1.5 text-xs font-normal"
          >
            <span
              id={`customers-condition-chips-span-2-${condition.label}`}
              data-testid="customers-condition-chips-span-2"
              className="text-muted-foreground"
            >
              {condition.label}
            </span>
            {condition.value ? (
              <span
                id={`customers-condition-chips-span-3-${condition.label}`}
                data-testid="customers-condition-chips-span-3"
                className="font-medium text-foreground"
              >
                {condition.value}
              </span>
            ) : (
              <span
                id={`customers-condition-chips-span-4-${condition.label}`}
                data-testid="customers-condition-chips-span-4"
                className="text-muted-foreground"
              >
                ไม่ระบุ
              </span>
            )}
            {gradeKind && condition.code ? (
              <GradeBadge
                id={`customers-condition-chips-grade-${gradeKind}`}
                kind={gradeKind}
                value={{ code: condition.code, label: condition.value }}
              />
            ) : condition.code ? (
              <span
                id={`customers-condition-chips-span-5-${condition.label}`}
                data-testid="customers-condition-chips-span-5"
                className="rounded bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
              >
                {condition.code}
              </span>
            ) : null}
          </Badge>
        );
      })}
    </div>
  );
}
