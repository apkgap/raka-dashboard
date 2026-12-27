"use client";

import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ALL_VALUE = "all";

export type FilterOption = {
  value: string;
  label: string;
};

export function FilterSelect({
  id,
  value,
  onChange,
  options,
  placeholder = "ทั้งหมด",
  disabled,
  allowEmpty = true,
  className,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
  placeholder?: string;
  disabled?: boolean;
  allowEmpty?: boolean;
  className?: string;
}) {
  const isActive = allowEmpty && value !== "";

  return (
    <Select
      value={value === "" ? ALL_VALUE : value}
      onValueChange={(next) =>
        onChange(next === ALL_VALUE ? "" : next)
      }
      disabled={disabled}
    >
      <SelectTrigger data-testid="dashboard-filter-select-SelectTrigger-1"
        id={id}
        className={cn(
          "h-9 w-full transition-colors sm:w-auto sm:min-w-[168px]",
          isActive
            ? "border-emerald-600/70 bg-emerald-500/10 font-medium text-emerald-700 hover:bg-emerald-500/15 dark:border-emerald-400/60 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/20"
            : !allowEmpty
              ? "border-border bg-secondary/70 font-medium text-foreground hover:bg-secondary dark:border-zinc-600 dark:bg-zinc-800/90 dark:hover:bg-zinc-800"
              : "border-[1.5px] border-foreground/30 bg-white/95 text-foreground hover:border-foreground/50 hover:bg-white dark:border dark:border-zinc-700 dark:bg-zinc-950/90 dark:text-foreground/90 dark:hover:border-zinc-500 dark:hover:bg-zinc-800/80",
          className,
        )}
      >
        <SelectValue data-testid="dashboard-filter-select-SelectValue-1" id="dashboard-filter-select-SelectValue-1" className="dashboard-filter-select-SelectValue-1" placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent data-testid="dashboard-filter-select-SelectContent-1" id="dashboard-filter-select-SelectContent-1" className="dashboard-filter-select-SelectContent-1">
        {allowEmpty && (
          <SelectItem data-testid="dashboard-filter-select-SelectItem-1" id="dashboard-filter-select-SelectItem-1" className="dashboard-filter-select-SelectItem-1" value={ALL_VALUE}>{placeholder}</SelectItem>
        )}
        {options.map((option) => (
          <SelectItem data-testid="dashboard-filter-select-SelectItem-2" id={`dashboard-filter-select-SelectItem-2-${option.value}`} className="dashboard-filter-select-SelectItem-2" key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}