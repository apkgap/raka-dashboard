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
    <div id="layout-page-header-div-1" data-testid="layout-page-header-div-1" className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
      <div id="layout-page-header-div-2" data-testid="layout-page-header-div-2" className="min-w-0">
        <h2 id="layout-page-header-h2-1" data-testid="layout-page-header-h2-1" className="break-words text-xl font-semibold tracking-tight md:text-2xl">
          {title}
        </h2>
        {description && (
          <p id="layout-page-header-p-1" data-testid="layout-page-header-p-1" className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div id="layout-page-header-div-3" data-testid="layout-page-header-div-3" className="flex w-full flex-wrap items-center gap-2 lg:w-auto lg:shrink-0 lg:justify-end">{actions}</div>}
    </div>
  );
}
