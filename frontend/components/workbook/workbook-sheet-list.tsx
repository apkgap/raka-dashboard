"use client";

import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { WorkbookSheetSummary } from "@/types/api";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

export function WorkbookSheetList({
  sheets,
  activeId,
  loading,
  onSelect,
}: {
  sheets: WorkbookSheetSummary[];
  activeId: string | null;
  loading: boolean;
  onSelect: (id: string) => void;
}) {
  if (loading) {
    return (
      <div id="workbook-workbook-sheet-list-div-1" data-testid="workbook-workbook-sheet-list-div-1" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton data-testid="workbook-workbook-sheet-list-Skeleton-1" id={`workbook-workbook-sheet-list-Skeleton-1-${index}`} key={index} className="h-14 w-full" />
        ))}
      </div>
    );
  }

  if (sheets.length === 0) {
    return (
      <p id="workbook-workbook-sheet-list-p-1" data-testid="workbook-workbook-sheet-list-p-1" className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
        ยังไม่มีแท็บข้อมูลในสมุดงานนี้
      </p>
    );
  }

  return (
    <div id="workbook-workbook-sheet-list-div-2" data-testid="workbook-workbook-sheet-list-div-2" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {sheets.map((sheet) => {
        const active = sheet.id === activeId;

        return (
          <button id={`workbook-workbook-sheet-list-button-1-${sheet.id}`} data-testid="workbook-workbook-sheet-list-button-1"
            key={sheet.id}
            type="button"
            onClick={() => onSelect(sheet.id)}
            aria-pressed={active}
            title={`${sheet.label} (${sheet.id})`}
            className={cn(
              "flex min-w-0 items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "border-primary bg-primary/5"
                : "hover:bg-muted/60",
            )}
          >
            <span id={`workbook-workbook-sheet-list-span-1-${sheet.id}`} data-testid="workbook-workbook-sheet-list-span-1" className="min-w-0">
              <span id={`workbook-workbook-sheet-list-span-2-${sheet.id}`} data-testid="workbook-workbook-sheet-list-span-2" className="block truncate font-medium">
                {sheet.label}
              </span>
              <span id={`workbook-workbook-sheet-list-span-3-${sheet.id}`} data-testid="workbook-workbook-sheet-list-span-3" className="block text-xs text-muted-foreground">
                ข้อมูลย้อนหลัง
              </span>
            </span>
            <Badge data-testid="workbook-workbook-sheet-list-Badge-1" id={`workbook-workbook-sheet-list-Badge-1-${sheet.id}`}
              variant={active ? "default" : "outline"}
              className="shrink-0 tabular-nums"
            >
              {formatCount(sheet.rows_count)} แถว
            </Badge>
          </button>
        );
      })}
    </div>
  );
}