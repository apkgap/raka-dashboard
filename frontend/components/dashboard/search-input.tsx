"use client";

import { RiCloseLine, RiSearchLine } from "@remixicon/react";

import { Input } from "@/components/ui/input";

export function SearchInput({
  value,
  onChange,
  placeholder = "ค้นหา",
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}) {
  return (
    <div id="dashboard-search-input-div-1" data-testid="dashboard-search-input-div-1" className="relative">
      <RiSearchLine data-testid="dashboard-search-input-RiSearchLine-1" id="dashboard-search-input-RiSearchLine-1" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-primary" />
      <Input data-testid="dashboard-search-input-Input-1" id="dashboard-search-input-Input-1"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        className="h-11 border-0 bg-muted pl-10 pr-9 text-sm font-normal text-foreground placeholder:text-muted-foreground transition-colors hover:bg-muted/80 focus-visible:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 dark:h-10 dark:border dark:border-border dark:bg-background/90 dark:text-foreground dark:placeholder:text-muted-foreground dark:hover:border-ring/60"
      />
      {value.length > 0 && (
        <button
          id="dashboard-search-input-button-1"
          data-testid="dashboard-search-input-button-1"
          type="button"
          onClick={() => onChange("")}
          aria-label="ล้างคำค้นหา"
          className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <RiCloseLine id="dashboard-search-input-RiCloseLine-1" data-testid="dashboard-search-input-RiCloseLine-1" className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}