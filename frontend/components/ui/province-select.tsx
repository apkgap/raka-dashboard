"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  RiArrowDownSLine,
  RiCheckLine,
  RiCloseLine,
  RiSearchLine,
} from "@remixicon/react";

import { THAI_PROVINCES } from "@/lib/thai-provinces";
import { cn } from "@/lib/utils";

/**
 * Select2-style searchable combobox for Thailand's 77 provinces
 * (supports scrolling through all provinces or searching in Thai / English).
 */
export function ProvinceSelect({
  id,
  value,
  onChange,
  disabled,
  placeholder = "เลือกจังหวัด...",
  invalid,
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  placeholder?: string;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return THAI_PROVINCES;
    return THAI_PROVINCES.filter(
      (province) =>
        province.th.toLowerCase().includes(q) ||
        province.en.toLowerCase().includes(q),
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    const timer = window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.clearTimeout(timer);
    };
  }, [open]);

  function selectProvince(next: string) {
    onChange(next);
    setOpen(false);
    setQuery("");
  }

  return (
    <div
      ref={containerRef}
      id={`${id}-wrap`}
      data-testid="ui-province-select-wrap"
      className="relative w-full"
    >
      <div
        id={`${id}-control`}
        data-testid="ui-province-select-control"
        className={cn(
          "flex h-9 w-full items-center justify-between gap-1 rounded-md border border-input bg-background px-3 text-sm shadow-sm transition-colors",
          disabled && "cursor-not-allowed opacity-50",
          invalid && "border-destructive",
          open && "ring-2 ring-ring",
        )}
      >
        <button
          id={id}
          data-testid="ui-province-select-trigger"
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => setOpen((prev) => !prev)}
          className={cn(
            "flex min-w-0 flex-1 items-center text-left focus:outline-none",
            value ? "text-foreground" : "text-muted-foreground",
          )}
        >
          <span
            id={`${id}-value`}
            data-testid="ui-province-select-value"
            className="truncate"
          >
            {value || placeholder}
          </span>
        </button>

        {value && !disabled ? (
          <button
            id={`${id}-clear`}
            data-testid="ui-province-select-clear"
            type="button"
            aria-label="ล้างจังหวัด"
            onClick={() => selectProvince("")}
            className="shrink-0 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
          >
            <RiCloseLine
              id={`${id}-clear-icon`}
              data-testid="ui-province-select-clear-icon"
              className="h-3.5 w-3.5"
            />
          </button>
        ) : null}

        <RiArrowDownSLine
          id={`${id}-chevron`}
          data-testid="ui-province-select-chevron"
          onClick={() => {
            if (!disabled) setOpen((prev) => !prev);
          }}
          className={cn(
            "h-4 w-4 shrink-0 cursor-pointer text-muted-foreground transition-transform duration-150",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </div>

      {open && (
        <div
          id={`${id}-dropdown`}
          data-testid="ui-province-select-dropdown"
          className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-border bg-popover shadow-lg"
        >
          <div
            id={`${id}-search-wrap`}
            data-testid="ui-province-select-search-wrap"
            className="flex items-center gap-2 border-b border-border px-2.5 py-2"
          >
            <RiSearchLine
              id={`${id}-search-icon`}
              data-testid="ui-province-select-search-icon"
              className="h-4 w-4 shrink-0 text-muted-foreground"
            />
            <input
              ref={searchRef}
              id={`${id}-search`}
              data-testid="ui-province-select-search"
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ค้นหาจังหวัด (ไทย / อังกฤษ)..."
              className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
          </div>

          <ul
            id={`${id}-list`}
            data-testid="ui-province-select-list"
            role="listbox"
            className="max-h-60 overflow-y-auto p-1"
          >
            {filtered.length === 0 ? (
              <li
                id={`${id}-empty`}
                data-testid="ui-province-select-empty"
                className="px-3 py-4 text-center text-xs text-muted-foreground"
              >
                ไม่พบจังหวัดที่ค้นหา
              </li>
            ) : (
              filtered.map((province) => {
                const selected = value === province.th;
                return (
                  <li
                    key={province.th}
                    id={`${id}-opt-${province.en.toLowerCase().replace(/\s+/g, "-")}`}
                    data-testid="ui-province-select-option"
                    role="option"
                    aria-selected={selected}
                  >
                    <button
                      id={`${id}-opt-btn-${province.en.toLowerCase().replace(/\s+/g, "-")}`}
                      data-testid="ui-province-select-option-btn"
                      type="button"
                      onClick={() => selectProvince(province.th)}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground",
                        selected && "bg-accent font-medium text-accent-foreground",
                      )}
                    >
                      <span
                        id={`${id}-opt-th-${province.en.toLowerCase().replace(/\s+/g, "-")}`}
                        data-testid="ui-province-select-option-th"
                        className="truncate"
                      >
                        {province.th}
                      </span>
                      <span
                        id={`${id}-opt-meta-${province.en.toLowerCase().replace(/\s+/g, "-")}`}
                        data-testid="ui-province-select-option-meta"
                        className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground"
                      >
                        {province.en}
                        {selected && (
                          <RiCheckLine
                            id={`${id}-opt-check-${province.en.toLowerCase().replace(/\s+/g, "-")}`}
                            data-testid="ui-province-select-option-check"
                            className="h-3.5 w-3.5 text-primary"
                          />
                        )}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
