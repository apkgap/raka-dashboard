import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div data-testid="layout-page-header-div-1" className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div data-testid="layout-page-header-div-2" className="min-w-0">
        <h2 data-testid="layout-page-header-h2-1" className="text-xl font-semibold tracking-tight md:text-2xl">
          {title}
        </h2>
        {description && (
          <p data-testid="layout-page-header-p-1" className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div data-testid="layout-page-header-div-3" className="flex flex-wrap items-center gap-2 sm:shrink-0">{actions}</div>}
    </div>
  );
}