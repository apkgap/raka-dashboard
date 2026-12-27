"use client";

import {
  RiArrowDownSLine,
  RiArrowUpDownLine,
  RiArrowUpSLine,
  RiLoader4Line,
} from "@remixicon/react";

import { cn } from "@/lib/utils";
import { TableHead } from "@/components/ui/table";

export type SortDir = "asc" | "desc";

export function nextSortState<K extends string>(
  currentSort: K,
  currentDir: SortDir,
  clicked: K,
  defaultDir: SortDir = "desc",
): { sort: K; dir: SortDir } {
  if (currentSort === clicked) {
    return { sort: clicked, dir: currentDir === "asc" ? "desc" : "asc" };
  }
  return { sort: clicked, dir: defaultDir };
}

export function SortableHead({
  id,
  label,
  active,
  dir,
  onSort,
  loading = false,
  align = "left",
  className,
}: {
  id: string;
  label: string;
  active: boolean;
  dir: SortDir;
  onSort: () => void;
  loading?: boolean;
  align?: "left" | "right";
  className?: string;
}) {
  const Icon =
    loading && active
      ? RiLoader4Line
      : !active
        ? RiArrowUpDownLine
        : dir === "asc"
          ? RiArrowUpSLine
          : RiArrowDownSLine;

  return (
    <TableHead
      id={id}
      data-testid={id}
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
      className={cn(align === "right" && "text-right", className)}
    >
      <button
        id={`${id}-btn`}
        data-testid={`${id}-btn`}
        type="button"
        onClick={onSort}
        className={cn(
          "inline-flex items-center gap-1 whitespace-nowrap rounded-sm px-1 -mx-1 py-0.5 text-left font-medium transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          align === "right" && "ml-auto justify-end text-right",
          active ? "text-foreground" : "text-muted-foreground",
        )}
      >
        <span id={`${id}-label`} data-testid={`${id}-label`}>
          {label}
        </span>
        <Icon
          id={`${id}-icon`}
          data-testid={`${id}-icon`}
          className={cn(
            "h-3.5 w-3.5 shrink-0",
            active ? "text-primary" : "opacity-50",
            loading && active && "animate-spin",
          )}
          aria-hidden="true"
        />
      </button>
    </TableHead>
  );
}
