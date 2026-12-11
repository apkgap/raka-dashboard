"use client";

export type ConditionChipItem = {
  label: string;
  value: string | null;
  code: string | null;
};

export function ConditionChips({ conditions }: { conditions: ConditionChipItem[] }) {
  return (
    <div data-testid="customers-condition-chips-div-1" className="flex flex-wrap gap-2">
      {conditions.map((condition) => (
        <span data-testid="customers-condition-chips-span-1"
          key={condition.label}
          className="inline-flex items-center gap-2 rounded-full border bg-muted/40 px-3 py-1 text-xs"
        >
          <span data-testid="customers-condition-chips-span-2" className="text-muted-foreground">{condition.label}</span>
          {condition.value ? (
            <span data-testid="customers-condition-chips-span-3" className="font-medium">{condition.value}</span>
          ) : (
            <span data-testid="customers-condition-chips-span-4" className="text-muted-foreground">ไม่ระบุ</span>
          )}
          {condition.code && (
            <span data-testid="customers-condition-chips-span-5" className="rounded bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
              {condition.code}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}