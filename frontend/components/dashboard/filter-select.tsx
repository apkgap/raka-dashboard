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
          "h-11 w-full min-w-0 max-w-full overflow-hidden transition-colors sm:w-auto sm:min-w-[168px] [&>span]:truncate",
          isActive
            ? "border-[#1F3123] bg-[#1F3123] font-medium text-[#F0E3C2] hover:bg-[#284231] dark:border-[#A67C3B]/60 dark:bg-[#262116] dark:text-[#EDE0C4] dark:hover:bg-[#30291B]"
            : !allowEmpty
              ? "border-border bg-secondary/70 font-medium text-foreground hover:bg-secondary dark:border-border dark:bg-muted dark:hover:bg-accent"
              : "border-0 bg-muted text-foreground hover:bg-accent dark:border dark:border-border dark:bg-background/90 dark:text-foreground/90 dark:hover:border-ring/60 dark:hover:bg-accent",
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
