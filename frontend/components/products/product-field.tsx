import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";

export function ProductField({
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
    <div id="products-product-field-div-1" data-testid="products-product-field-div-1" className={className ?? "space-y-1.5"}>
      <Label data-testid="products-product-field-Label-1" id="products-product-field-Label-1" className="products-product-field-Label-1" htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !error && (
        <p id="products-product-field-p-1" data-testid="products-product-field-p-1" className="text-xs text-muted-foreground">{hint}</p>
      )}
      {error && <p id="products-product-field-p-2" data-testid="products-product-field-p-2" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}