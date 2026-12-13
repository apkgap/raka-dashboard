import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";

export function CustomerField({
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
    <div id="customers-customer-field-div-1" data-testid="customers-customer-field-div-1" className={className ?? "space-y-1.5"}>
      <Label data-testid="customers-customer-field-Label-1" id="customers-customer-field-Label-1" className="customers-customer-field-Label-1" htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !error && (
        <p id="customers-customer-field-p-1" data-testid="customers-customer-field-p-1" className="text-xs text-muted-foreground">{hint}</p>
      )}
      {error && <p id="customers-customer-field-p-2" data-testid="customers-customer-field-p-2" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}