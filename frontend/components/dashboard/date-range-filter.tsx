"use client";

import { RiCalendarLine } from "@remixicon/react";

import {
  rangePresetLabels,
  type RangePreset,
} from "@/lib/date-range";
import { Input } from "@/components/ui/input";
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
}: {
  preset: RangePreset;
  onPresetChange: (preset: RangePreset) => void;
  customFrom: string;
  customTo: string;
  onCustomFromChange: (value: string) => void;
  onCustomToChange: (value: string) => void;
  invalid: boolean;
}) {
  return (
    <div id="dashboard-date-range-filter-div-1" data-testid="dashboard-date-range-filter-div-1" className="flex min-w-0 flex-col gap-2">
      <div id="dashboard-date-range-filter-div-2" data-testid="dashboard-date-range-filter-div-2" className="flex flex-wrap items-center gap-2">
        <RiCalendarLine className="h-4 w-4 text-muted-foreground" />
        <Label htmlFor="range-preset" className="sr-only">
          ช่วงวันที่
        </Label>
        <Select
          value={preset}
          onValueChange={(value) => onPresetChange(value as RangePreset)}
        >
          <SelectTrigger id="range-preset" className="h-9 w-full sm:w-[150px]">
            <SelectValue placeholder="เลือกช่วงวันที่" />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(rangePresetLabels) as RangePreset[]).map((value) => (
              <SelectItem key={value} value={value}>
                {rangePresetLabels[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {preset === "custom" && (
          <div id="dashboard-date-range-filter-div-3" data-testid="dashboard-date-range-filter-div-3" className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              aria-label="วันที่เริ่มต้น"
              className="h-9 w-full min-w-0 sm:w-[150px]"
              value={customFrom}
              onChange={(event) => onCustomFromChange(event.target.value)}
            />
            <span id="dashboard-date-range-filter-span-1" data-testid="dashboard-date-range-filter-span-1" className="text-xs text-muted-foreground">ถึง</span>
            <Input
              type="date"
              aria-label="วันที่สิ้นสุด"
              className="h-9 w-full min-w-0 sm:w-[150px]"
              value={customTo}
              onChange={(event) => onCustomToChange(event.target.value)}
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