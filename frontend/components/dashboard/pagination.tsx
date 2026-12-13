"use client";

import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";

import { formatCount } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const defaultLimitOptions = [10, 25, 50, 100];

export function Pagination({
  page,
  limit,
  total,
  onPageChange,
  onLimitChange,
  limitOptions = defaultLimitOptions,
  unit = "รายการ",
}: {
  page: number;
  limit: number;
  total: number;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
  limitOptions?: number[];
  unit?: string;
}) {
  const lastPage = Math.max(1, Math.ceil(total / limit));
  const first = total === 0 ? 0 : (page - 1) * limit + 1;
  const last = Math.min(page * limit, total);

  return (
    <div id="dashboard-pagination-div-1" data-testid="dashboard-pagination-div-1" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p id="dashboard-pagination-p-1" data-testid="dashboard-pagination-p-1" className="text-xs text-muted-foreground">
        แสดง {formatCount(first)}-{formatCount(last)} จาก {formatCount(total)}{" "}
        {unit}
      </p>

      <div id="dashboard-pagination-div-2" data-testid="dashboard-pagination-div-2" className="flex flex-wrap items-center gap-2">
        <Select
          value={String(limit)}
          onValueChange={(value) => onLimitChange(Number(value))}
        >
          <SelectTrigger data-testid="dashboard-pagination-SelectTrigger-1" id="dashboard-pagination-SelectTrigger-1" className="h-8 w-[110px]" aria-label="จำนวนต่อหน้า">
            <SelectValue data-testid="dashboard-pagination-SelectValue-1" id="dashboard-pagination-SelectValue-1" className="dashboard-pagination-SelectValue-1" />
          </SelectTrigger>
          <SelectContent data-testid="dashboard-pagination-SelectContent-1" id="dashboard-pagination-SelectContent-1" className="dashboard-pagination-SelectContent-1">
            {limitOptions.map((option) => (
              <SelectItem data-testid="dashboard-pagination-SelectItem-1" id={`dashboard-pagination-SelectItem-1-${option}`} className="dashboard-pagination-SelectItem-1" key={option} value={String(option)}>
                {option} / หน้า
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div id="dashboard-pagination-div-3" data-testid="dashboard-pagination-div-3" className="flex flex-wrap items-center gap-1">
          <Button data-testid="dashboard-pagination-Button-1" id="dashboard-pagination-Button-1" className="dashboard-pagination-Button-1"
            variant="outline"
            size="sm"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            aria-label="หน้าก่อนหน้า"
          >
            <RiArrowLeftSLine data-testid="dashboard-pagination-RiArrowLeftSLine-1" id="dashboard-pagination-RiArrowLeftSLine-1" className="h-4 w-4" />
            ก่อนหน้า
          </Button>
          <span id="dashboard-pagination-span-1" data-testid="dashboard-pagination-span-1" className="px-2 text-xs text-muted-foreground">
            หน้า {formatCount(page)} / {formatCount(lastPage)}
          </span>
          <Button data-testid="dashboard-pagination-Button-2" id="dashboard-pagination-Button-2" className="dashboard-pagination-Button-2"
            variant="outline"
            size="sm"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= lastPage}
            aria-label="หน้าถัดไป"
          >
            ถัดไป
            <RiArrowRightSLine data-testid="dashboard-pagination-RiArrowRightSLine-1" id="dashboard-pagination-RiArrowRightSLine-1" className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}