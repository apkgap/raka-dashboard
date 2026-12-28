"use client";

import { format } from "date-fns";
import { RiCalendarLine } from "@remixicon/react";

import {
  rangePresetLabels,
  type RangePreset,
} from "@/lib/date-range";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type { RangePreset };
export { rangePresetLabels };

export function DateRangeFilter({
  preset,
  onPresetChange,
  customFrom,
  customTo,
  onCustomFromChange,
  onCustomToChange,
  invalid,
  maxDate,
}: {
  preset: RangePreset;
  onPresetChange: (preset: RangePreset) => void;
  customFrom: string;
  customTo: string;
  onCustomFromChange: (value: string) => void;
  onCustomToChange: (value: string) => void;
  invalid: boolean;
  maxDate?: string;
}) {
  const todayISO = format(new Date(), "yyyy-MM-dd");
  const effectiveMax = maxDate && maxDate < todayISO ? maxDate : todayISO;
  const fromMax =
    customTo && customTo < effectiveMax ? customTo : effectiveMax;

  return (
    <div id="dashboard-date-range-filter-div-1" data-testid="dashboard-date-range-filter-div-1" className="flex min-w-0 flex-col gap-2">
      <div id="dashboard-date-range-filter-div-2" data-testid="dashboard-date-range-filter-div-2" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div id="dashboard-date-range-filter-row" data-testid="dashboard-date-range-filter-row" className="flex min-w-0 items-center gap-2 sm:flex-none">
          <RiCalendarLine data-testid="dashboard-date-range-filter-RiCalendarLine-1" id="dashboard-date-range-filter-RiCalendarLine-1" className="h-4 w-4 shrink-0 text-muted-foreground" />
          <Label data-testid="dashboard-date-range-filter-Label-1" id="dashboard-date-range-filter-Label-1" htmlFor="range-preset" className="sr-only">
            ช่วงวันที่
          </Label>
          <Select
            value={preset}
            onValueChange={(value) => onPresetChange(value as RangePreset)}
          >
            <SelectTrigger
              data-testid="dashboard-date-range-filter-SelectTrigger-1"
              id="range-preset"
              className="h-11 min-w-0 flex-1 border-0 bg-muted transition-colors hover:bg-accent sm:w-auto sm:min-w-[160px] sm:flex-none dark:border dark:border-border dark:bg-background/90 dark:hover:border-ring/60 dark:hover:bg-accent"
            >
              <SelectValue data-testid="dashboard-date-range-filter-SelectValue-1" id="dashboard-date-range-filter-SelectValue-1" className="dashboard-date-range-filter-SelectValue-1" placeholder="เลือกช่วงวันที่" />
            </SelectTrigger>
            <SelectContent data-testid="dashboard-date-range-filter-SelectContent-1" id="dashboard-date-range-filter-SelectContent-1" className="dashboard-date-range-filter-SelectContent-1">
              {(Object.keys(rangePresetLabels) as RangePreset[]).map((value) => (
                <SelectItem data-testid="dashboard-date-range-filter-SelectItem-1" id={`dashboard-date-range-filter-SelectItem-1-${value}`} className="dashboard-date-range-filter-SelectItem-1" key={value} value={value}>
                  {rangePresetLabels[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {preset === "custom" && (
          <div id="dashboard-date-range-filter-div-3" data-testid="dashboard-date-range-filter-div-3" className="flex flex-wrap items-center gap-2">
            <DatePicker
              id="dashboard-date-range-filter-Input-1"
              data-testid="dashboard-date-range-filter-Input-1"
              aria-label="วันที่เริ่มต้น"
              placeholder="วันเริ่มต้น"
              className="h-11 w-full min-w-0 border-0 bg-muted sm:w-[168px] dark:border dark:border-border dark:bg-background/90"
              value={customFrom}
              maxDate={fromMax}
              onChange={onCustomFromChange}
            />
            <span id="dashboard-date-range-filter-span-1" data-testid="dashboard-date-range-filter-span-1" className="text-xs text-muted-foreground">ถึง</span>
            <DatePicker
              id="dashboard-date-range-filter-Input-2"
              data-testid="dashboard-date-range-filter-Input-2"
              aria-label="วันที่สิ้นสุด"
              placeholder="วันสิ้นสุด"
              className="h-11 w-full min-w-0 border-0 bg-muted sm:w-[168px] dark:border dark:border-border dark:bg-background/90"
              value={customTo}
              minDate={customFrom || undefined}
              maxDate={effectiveMax}
              onChange={onCustomToChange}
            />
          </div>
        )}
      </div>

      {preset === "custom" && invalid && (
        <p id="dashboard-date-range-filter-p-1" data-testid="dashboard-date-range-filter-p-1" className="text-xs text-destructive">
          กรุณาเลือกช่วงวันที่ให้ถูกต้อง (เริ่มต้นไม่เกินสิ้นสุด)
        </p>
      )}
    </div>
  );
}