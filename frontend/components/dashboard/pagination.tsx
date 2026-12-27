"use client";

import {
  RiArrowLeftDoubleLine,
  RiArrowLeftSLine,
  RiArrowRightDoubleLine,
  RiArrowRightSLine,
} from "@remixicon/react";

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

function buildPageList(current: number, totalPages: number): (number | "dots")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const pages: (number | "dots")[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(totalPages - 1, current + 1);

  if (left > 2) pages.push("dots");
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < totalPages - 1) pages.push("dots");
  pages.push(totalPages);
  return pages;
}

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
  const pageItems = buildPageList(page, lastPage);

  return (
    <div id="dashboard-pagination-div-1" data-testid="dashboard-pagination-div-1" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div id="dashboard-pagination-meta" data-testid="dashboard-pagination-meta" className="flex flex-wrap items-center justify-between gap-2 sm:justify-start">
        <p id="dashboard-pagination-p-1" data-testid="dashboard-pagination-p-1" className="text-xs text-muted-foreground tabular-nums">
          แสดง {formatCount(first)}-{formatCount(last)} จาก {formatCount(total)}{" "}
          {unit}
        </p>

        <Select
          value={String(limit)}
          onValueChange={(value) => onLimitChange(Number(value))}
        >
          <SelectTrigger data-testid="dashboard-pagination-SelectTrigger-1" id="dashboard-pagination-SelectTrigger-1" className="h-8 w-[104px] text-xs" aria-label="จำนวนต่อหน้า">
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
      </div>

      <nav
        id="dashboard-pagination-div-3"
        data-testid="dashboard-pagination-div-3"
        aria-label="แบ่งหน้า"
        className="flex flex-wrap items-center justify-center gap-1 sm:justify-end"
      >
        <Button
          id="dashboard-pagination-first"
          data-testid="dashboard-pagination-first"
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8"
          onClick={() => onPageChange(1)}
          disabled={page <= 1}
          aria-label="หน้าแรก"
        >
          <RiArrowLeftDoubleLine id="dashboard-pagination-first-icon" data-testid="dashboard-pagination-first-icon" className="h-4 w-4" />
        </Button>
        <Button
          data-testid="dashboard-pagination-Button-1"
          id="dashboard-pagination-Button-1"
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="หน้าก่อนหน้า"
        >
          <RiArrowLeftSLine data-testid="dashboard-pagination-RiArrowLeftSLine-1" id="dashboard-pagination-RiArrowLeftSLine-1" className="h-4 w-4" />
        </Button>

        {pageItems.map((item, index) =>
          item === "dots" ? (
            <span
              id={`dashboard-pagination-dots-${index}`}
              data-testid="dashboard-pagination-dots"
              key={`dots-${index}`}
              className="px-1 text-xs text-muted-foreground select-none"
              aria-hidden="true"
            >
              …
            </span>
          ) : (
            <Button
              id={`dashboard-pagination-page-${item}`}
              data-testid="dashboard-pagination-page"
              key={item}
              type="button"
              variant={item === page ? "default" : "outline"}
              size="sm"
              className="h-8 min-w-8 px-2 text-xs tabular-nums"
              onClick={() => onPageChange(item)}
              aria-current={item === page ? "page" : undefined}
              aria-label={`หน้า ${item}`}
            >
              {formatCount(item)}
            </Button>
          ),
        )}

        <Button
          data-testid="dashboard-pagination-Button-2"
          id="dashboard-pagination-Button-2"
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= lastPage}
          aria-label="หน้าถัดไป"
        >
          <RiArrowRightSLine data-testid="dashboard-pagination-RiArrowRightSLine-1" id="dashboard-pagination-RiArrowRightSLine-1" className="h-4 w-4" />
        </Button>
        <Button
          id="dashboard-pagination-last"
          data-testid="dashboard-pagination-last"
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8"
          onClick={() => onPageChange(lastPage)}
          disabled={page >= lastPage}
          aria-label="หน้าสุดท้าย"
        >
          <RiArrowRightDoubleLine id="dashboard-pagination-last-icon" data-testid="dashboard-pagination-last-icon" className="h-4 w-4" />
        </Button>
      </nav>
    </div>
  );
}