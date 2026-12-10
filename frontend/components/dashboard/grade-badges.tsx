"use client";

import { Badge } from "@/components/ui/badge";

export type GradeValue = {
  code: string | null;
  label: string | null;
};

const gradeKinds = [
  { key: "price", label: "ราคา" },
  { key: "talk", label: "คุย" },
  { key: "urgency", label: "ด่วน" },
] as const;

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
      {present.map(({ key, label }) => (
        <Badge
          key={key}
          variant="outline"
          className="whitespace-nowrap px-1.5 py-0 font-normal"
          title={grades[key].label ?? undefined}
        >
          {label} {grades[key].code}
        </Badge>
      ))}
    </div>
  );
}