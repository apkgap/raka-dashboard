"use client";

import { RiSearchLine } from "@remixicon/react";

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
      <RiSearchLine data-testid="dashboard-search-input-RiSearchLine-1" id="dashboard-search-input-RiSearchLine-1" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input data-testid="dashboard-search-input-Input-1" id="dashboard-search-input-Input-1"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        className="h-9 pl-9"
      />
    </div>
  );
}