"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  RiArrowDownSLine,
  RiCalendarLine,
  RiCloseLine,
  RiEqualizerLine,
  RiLoader4Line,
  RiSearchLine,
} from "@remixicon/react";

import {
  rangePresetLabels,
  type RangePreset,
} from "@/components/dashboard/date-range-filter";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { resolveRange } from "@/lib/date-range";
import { toDateInput } from "@/lib/format";
import { cn } from "@/lib/utils";

export type ActiveFilterChip = {
  key: string;
  label: string;
  onClear: () => void;
};

export type CompactDateRangeConfig = {
  preset: RangePreset;
  customFrom: string;
  customTo: string;
  onPresetChange: (preset: RangePreset) => void;
  onCustomFromChange: (value: string) => void;
  onCustomToChange: (value: string) => void;
  onAnyChange?: () => void;
  presets?: RangePreset[];
};

function formatThaiPillDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${d.toLocaleString("th-TH", { month: "short" })} ${d.getFullYear() + 543}`;
}

export function CompactFilterBar({
  id = "compact-filter-bar",
  searchSlot,
  dateRange,
  filterFields,
  activeCount = 0,
  chips = [],
  dirty = false,
  loading = false,
  applyLabel = "ค้นหา",
  onApply,
  onReset,
  className,
}: {
  id?: string;
  searchSlot?: ReactNode;
  dateRange?: CompactDateRangeConfig;
  filterFields?: ReactNode;
  activeCount?: number;
  chips?: ActiveFilterChip[];
  dirty?: boolean;
  loading?: boolean;
  applyLabel?: string;
  onApply: () => void;
  onReset?: () => void;
  className?: string;
}) {
  const [dateOpen, setDateOpen] = useState(false);
  const [desktopFiltersOpen, setDesktopFiltersOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    if (!mobileFiltersOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileFiltersOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileFiltersOpen]);

  const hasMoreFilters = Boolean(filterFields);
  const todayISO = toDateInput(new Date());

  const dateLabel = (() => {
    if (!dateRange) return "";
    const resolved =
      dateRange.preset === "custom"
        ? { from: dateRange.customFrom, to: dateRange.customTo }
        : resolveRange(dateRange.preset, dateRange.customFrom, dateRange.customTo);
    const f = resolved.from || "";
    const t = resolved.to || "";
    if (f && t) return `${formatThaiPillDate(f)} – ${formatThaiPillDate(t)}`;
    if (f) return `ตั้งแต่ ${formatThaiPillDate(f)}`;
    if (t) return `ถึง ${formatThaiPillDate(t)}`;
    return "ตลอดกาล (ทั้งหมด)";
  })();

  const presetList =
    dateRange?.presets ?? (["7d", "30d", "month", "year", "all"] as RangePreset[]);

  return (
    <form
      id={id}
      data-testid={id}
      onSubmit={(event) => {
        event.preventDefault();
        onApply();
      }}
      className={cn(
        "space-y-3 rounded-xl border border-border bg-card p-3 sm:p-4",
        className,
      )}
    >
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        {searchSlot ? <div className="min-w-0 flex-1">{searchSlot}</div> : null}

        {dateRange ? (
          <Popover open={dateOpen} onOpenChange={setDateOpen}>
            <PopoverTrigger asChild>
              <button
                id={`${id}-date-trigger`}
                type="button"
                className="flex h-11 w-full shrink-0 items-center justify-between gap-3 rounded-md border border-border bg-background px-3.5 text-sm text-foreground transition-colors hover:border-ring/60 hover:bg-accent/50 lg:w-[270px]"
              >
                <span className="flex min-w-0 items-center gap-2 truncate tabular-nums">
                  <RiCalendarLine className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="truncate">{dateLabel}</span>
                </span>
                <RiArrowDownSLine className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align={searchSlot ? "end" : "start"}
              className="w-[320px] space-y-3 p-3.5 sm:w-[340px]"
            >
              <div className="flex flex-wrap gap-1.5">
                {presetList.map((p) => {
                  const active = dateRange.preset === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        dateRange.onPresetChange(p);
                        if (p === "all") {
                          dateRange.onCustomFromChange("");
                          dateRange.onCustomToChange("");
                        } else {
                          const r = resolveRange(p, "", "");
                          dateRange.onCustomFromChange(r.from);
                          dateRange.onCustomToChange(r.to);
                        }
                        dateRange.onAnyChange?.();
                      }}
                      className={
                        active
                          ? "rounded-md border border-primary bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
                          : "rounded-md border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                      }
                    >
                      {rangePresetLabels[p]}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-2 border-t border-border/60 pt-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <span className="text-[13px] font-medium text-muted-foreground">ตั้งแต่วันที่</span>
                  <DatePicker
                    id={`${id}-date-from`}
                    aria-label="ตั้งแต่วันที่"
                    placeholder="เริ่มต้น"
                    clearable
                    className="h-9 border-border bg-background text-xs"
                    value={dateRange.customFrom}
                    maxDate={
                      dateRange.customTo && dateRange.customTo < todayISO
                        ? dateRange.customTo
                        : todayISO
                    }
                    onChange={(value) => {
                      dateRange.onPresetChange("custom");
                      dateRange.onCustomFromChange(value);
                      dateRange.onAnyChange?.();
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[13px] font-medium text-muted-foreground">ถึงวันที่</span>
                  <DatePicker
                    id={`${id}-date-to`}
                    aria-label="ถึงวันที่"
                    placeholder="สิ้นสุด"
                    clearable
                    className="h-9 border-border bg-background text-xs"
                    value={dateRange.customTo}
                    minDate={dateRange.customFrom || undefined}
                    maxDate={todayISO}
                    onChange={(value) => {
                      dateRange.onPresetChange("custom");
                      dateRange.onCustomToChange(value);
                      dateRange.onAnyChange?.();
                    }}
                  />
                </div>
              </div>

              <div className="flex justify-end border-t border-border/60 pt-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setDateOpen(false)}
                  className="h-8 px-4 text-xs"
                >
                  ตกลง
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        ) : null}

        {hasMoreFilters ? (
          <div className="hidden lg:block">
            <Popover open={desktopFiltersOpen} onOpenChange={setDesktopFiltersOpen}>
              <PopoverTrigger asChild>
                <button
                  id={`${id}-more-trigger`}
                  type="button"
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-md border border-border bg-background px-3.5 text-sm font-medium text-foreground transition-colors hover:border-ring/60 hover:bg-accent/50"
                >
                  <RiEqualizerLine className="h-4 w-4 text-muted-foreground" aria-hidden />
                  <span>ตัวกรองเพิ่มเติม</span>
                  {activeCount > 0 ? (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold tabular-nums text-primary-foreground">
                      {activeCount}
                    </span>
                  ) : null}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[340px] space-y-4 p-4 sm:w-[440px]">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">ตัวกรองเพิ่มเติม</h3>
                  <button
                    type="button"
                    aria-label="ปิดตัวกรอง"
                    onClick={() => setDesktopFiltersOpen(false)}
                    className="rounded-md p-1 text-muted-foreground transition hover:bg-accent hover:text-foreground"
                  >
                    <RiCloseLine className="h-4 w-4" aria-hidden />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {filterFields}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                  {onReset ? (
                    <button
                      type="button"
                      onClick={() => {
                        onReset();
                        setDesktopFiltersOpen(false);
                      }}
                      className="text-xs font-medium text-[#8B3A35] transition hover:underline dark:text-[#EED1D1]"
                    >
                      ล้างค่า
                    </button>
                  ) : (
                    <span />
                  )}
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      onApply();
                      setDesktopFiltersOpen(false);
                    }}
                    className="h-9 px-5 text-xs font-medium"
                  >
                    ใช้ตัวกรอง
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        ) : null}

        <div
          className={cn(
            hasMoreFilters ? "grid grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-2" : "flex",
            "lg:flex lg:items-center",
          )}
        >
          {hasMoreFilters ? (
            <button
              id={`${id}-more-trigger-mobile`}
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-[13px] font-medium text-foreground transition-colors hover:border-ring/60 hover:bg-accent/50 lg:hidden"
            >
              <RiEqualizerLine className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="whitespace-nowrap">ตัวกรองเพิ่มเติม</span>
              {activeCount > 0 ? (
                <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold tabular-nums text-primary-foreground">
                  {activeCount}
                </span>
              ) : null}
            </button>
          ) : null}

          <Button
            id={`${id}-apply`}
            type="submit"
            disabled={loading}
            className="h-11 w-full shrink-0 gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 lg:w-auto lg:px-6"
          >
            {loading ? (
              <RiLoader4Line className="h-4 w-4 animate-spin" />
            ) : (
              <RiSearchLine className="h-4 w-4" />
            )}
            {loading ? "กำลังค้นหา..." : applyLabel}
          </Button>
        </div>
      </div>

      {hasMoreFilters && mobileFiltersOpen ? (
        <div
          id={`${id}-mobile-overlay`}
          role="dialog"
          aria-modal="true"
          aria-label="ตัวกรองเพิ่มเติม"
          onClick={() => setMobileFiltersOpen(false)}
          className="animate-sheet-backdrop fixed inset-0 z-[75] flex items-end justify-center bg-[#121A14]/45 p-0 backdrop-blur-sm dark:bg-black/65 lg:hidden"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="animate-sheet-slide-up w-full max-w-lg space-y-4 rounded-t-2xl border border-b-0 border-border bg-popover p-4 text-popover-foreground shadow-xl sm:p-5"
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-border" aria-hidden />
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-foreground">ตัวกรองเพิ่มเติม</h3>
              <button
                type="button"
                aria-label="ปิดตัวกรอง"
                onClick={() => setMobileFiltersOpen(false)}
                className="rounded-md p-1.5 text-muted-foreground transition hover:bg-accent hover:text-foreground"
              >
                <RiCloseLine className="h-4 w-4" aria-hidden />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filterFields}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-3">
              {onReset ? (
                <button
                  type="button"
                  onClick={() => {
                    onReset();
                    setMobileFiltersOpen(false);
                  }}
                  className="inline-flex h-9 items-center rounded-md border border-[#8B3A35]/40 bg-[#FBF2F1] px-3 text-xs font-medium text-[#8B3A35] transition hover:bg-[#F3DDD9] dark:border-[#783B3B] dark:bg-[#341C1C] dark:text-[#EED1D1]"
                >
                  ล้างค่า
                </button>
              ) : (
                <span />
              )}
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onApply();
                  setMobileFiltersOpen(false);
                }}
                className="h-10 px-6 text-sm font-medium"
              >
                ใช้ตัวกรอง
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {chips.length > 0 || (dirty && !loading) ? (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onClear}
              className="inline-flex items-center gap-1 rounded-md border border-[#1F3123]/20 bg-[#DCE8DF] px-2.5 py-1 text-xs font-medium text-[#1F3123] transition hover:bg-[#CEE0D2] dark:border-[#3A5243] dark:bg-[#223027] dark:text-[#DCE8DF] dark:hover:bg-[#2B3D31]"
            >
              <span>{chip.label}</span>
              <RiCloseLine className="h-3.5 w-3.5" aria-hidden />
            </button>
          ))}
          {dirty && !loading ? (
            <span className="text-xs text-[#8C6D37] dark:text-[#C9A461]">
              กด &ldquo;{applyLabel}&rdquo; เพื่ออัปเดตผลลัพธ์
            </span>
          ) : null}
          {chips.length > 0 && onReset ? (
            <button
              type="button"
              onClick={onReset}
              className="ml-auto inline-flex h-7 items-center rounded-md border border-[#8B3A35]/40 bg-[#FBF2F1] px-2.5 text-xs font-medium text-[#8B3A35] transition hover:bg-[#F3DDD9] dark:border-[#783B3B] dark:bg-[#341C1C] dark:text-[#EED1D1] dark:hover:bg-[#422323]"
            >
              ล้างทั้งหมด
            </button>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
