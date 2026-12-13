"use client";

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
        className={className ?? "h-9 w-full sm:w-[170px]"}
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