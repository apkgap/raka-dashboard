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
      <SelectTrigger
        id={id}
        className={className ?? "h-9 w-full sm:w-[170px]"}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {allowEmpty && (
          <SelectItem value={ALL_VALUE}>{placeholder}</SelectItem>
        )}
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}