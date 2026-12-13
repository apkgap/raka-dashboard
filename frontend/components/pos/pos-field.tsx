import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";

export function PosField({
  label,
  htmlFor,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div id="pos-pos-field-div-1" data-testid="pos-pos-field-div-1" className={className ?? "space-y-1.5"}>
      <Label data-testid="pos-pos-field-Label-1" id="pos-pos-field-Label-1" className="pos-pos-field-Label-1" htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !error && (
        <p id="pos-pos-field-p-1" data-testid="pos-pos-field-p-1" className="text-xs text-muted-foreground">{hint}</p>
      )}
      {error && <p id="pos-pos-field-p-2" data-testid="pos-pos-field-p-2" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}