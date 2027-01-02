"use client";

import * as React from "react";
import { format, isValid, parse, startOfDay } from "date-fns";
import { th } from "date-fns/locale";
import type { Matcher } from "react-day-picker";
import { RiCalendarLine, RiCloseLine, RiTimeLine } from "@remixicon/react";

import { cn } from "@/lib/utils";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

function parseISODate(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  const datePart = trimmed.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return undefined;
  const d = parse(datePart, "yyyy-MM-dd", new Date());
  return isValid(d) ? startOfDay(d) : undefined;
}

function formatThaiDisplay(date: Date): string {
  const dayMonth = format(date, "d MMM", { locale: th });
  return `${dayMonth} ${date.getFullYear() + 543}`;
}

function buildDisabledMatchers(
  minDate?: string,
  maxDate?: string,
): Matcher[] | undefined {
  const min = parseISODate(minDate);
  const max = parseISODate(maxDate);
  const matchers: Matcher[] = [];
  if (min) matchers.push({ before: min });
  if (max) matchers.push({ after: max });
  return matchers.length > 0 ? matchers : undefined;
}

export interface DatePickerProps {
  id?: string;
  "data-testid"?: string;
  "aria-label"?: string;
  value: string;
  onChange: (value: string) => void;
  minDate?: string;
  maxDate?: string;
  placeholder?: string;
  disabled?: boolean;
  clearable?: boolean;
  className?: string;
  align?: "start" | "center" | "end";
}

export function DatePicker({
  id,
  "data-testid": dataTestId,
  "aria-label": ariaLabel,
  value,
  onChange,
  minDate,
  maxDate,
  placeholder = "เลือกวันที่",
  disabled = false,
  clearable = false,
  className,
  align = "start",
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selected = React.useMemo(() => parseISODate(value), [value]);
  const [displayMonth, setDisplayMonth] = React.useState<Date>(
    () => selected ?? parseISODate(maxDate) ?? new Date(),
  );

  React.useEffect(() => {
    if (open) {
      setDisplayMonth(selected ?? parseISODate(maxDate) ?? new Date());
    }
  }, [open, selected, maxDate]);

  const disabledMatchers = React.useMemo(
    () => buildDisabledMatchers(minDate, maxDate),
    [minDate, maxDate],
  );
  const maxObj = React.useMemo(() => parseISODate(maxDate), [maxDate]);
  const minObj = React.useMemo(() => parseISODate(minDate), [minDate]);
  const todayISO = format(new Date(), "yyyy-MM-dd");
  const todayAllowed =
    (!minDate || todayISO >= minDate) && (!maxDate || todayISO <= maxDate);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          data-testid={dataTestId}
          aria-label={ariaLabel}
          type="button"
          disabled={disabled}
          className={cn(
            "flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-white dark:bg-background px-3 text-left text-sm transition-colors",
            "hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
            !selected && "text-muted-foreground",
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-2 truncate tabular-nums">
            <RiCalendarLine className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate">
              {selected ? formatThaiDisplay(selected) : placeholder}
            </span>
          </span>
          {clearable && selected && !disabled && (
            <span
              role="button"
              tabIndex={0}
              aria-label="ล้างวันที่"
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange("");
                }
              }}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <RiCloseLine className="h-3.5 w-3.5" aria-hidden />
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align={align} className="w-auto p-2.5">
        <Calendar
          mode="single"
          month={displayMonth}
          onMonthChange={setDisplayMonth}
          selected={selected}
          disabled={disabledMatchers}
          startMonth={minObj ? new Date(minObj.getFullYear(), 0) : new Date(2020, 0)}
          endMonth={maxObj ? new Date(maxObj.getFullYear(), maxObj.getMonth()) : new Date(new Date().getFullYear() + 1, 11)}
          onSelect={(day) => {
            if (!day) {
              if (clearable) onChange("");
              setOpen(false);
              return;
            }
            onChange(format(day, "yyyy-MM-dd"));
            setOpen(false);
          }}
        />
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/70 pt-2">
          <button
            type="button"
            disabled={!todayAllowed}
            onClick={() => {
              if (!todayAllowed) return;
              onChange(todayISO);
              setOpen(false);
            }}
            className="rounded-md px-2 py-1 text-xs font-medium text-foreground hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            วันนี้
          </button>
          {clearable && selected && (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              ล้างค่า
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export interface DateTimePickerProps {
  id?: string;
  "data-testid"?: string;
  "aria-label"?: string;
  value: string;
  onChange: (value: string) => void;
  minDate?: string;
  maxDate?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  align?: "start" | "center" | "end";
}

export function DateTimePicker({
  id,
  "data-testid": dataTestId,
  "aria-label": ariaLabel,
  value,
  onChange,
  minDate,
  maxDate,
  placeholder = "เลือกวันที่และเวลา",
  disabled = false,
  className,
  align = "start",
}: DateTimePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selected = React.useMemo(() => parseISODate(value), [value]);
  const [displayMonth, setDisplayMonth] = React.useState<Date>(
    () => selected ?? parseISODate(maxDate) ?? new Date(),
  );

  React.useEffect(() => {
    if (open) {
      setDisplayMonth(selected ?? parseISODate(maxDate) ?? new Date());
    }
  }, [open, selected, maxDate]);

  const disabledMatchers = React.useMemo(
    () => buildDisabledMatchers(minDate, maxDate),
    [minDate, maxDate],
  );
  const timePart = React.useMemo(() => {
    if (!value || value.length < 16) return "12:00";
    const t = value.slice(11, 16);
    return /^\d{2}:\d{2}$/.test(t) ? t : "12:00";
  }, [value]);

  const emit = (date: Date, time: string) => {
    const safeTime = /^\d{2}:\d{2}$/.test(time) ? time : "12:00";
    onChange(`${format(date, "yyyy-MM-dd")}T${safeTime}`);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          data-testid={dataTestId}
          aria-label={ariaLabel}
          type="button"
          disabled={disabled}
          className={cn(
            "flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-white dark:bg-background px-3 text-left text-sm transition-colors",
            "hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
            !selected && "text-muted-foreground",
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-2 truncate tabular-nums">
            <RiCalendarLine className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate">
              {selected ? `${formatThaiDisplay(selected)} · ${timePart}` : placeholder}
            </span>
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align={align} className="w-auto p-2.5">
        <Calendar
          mode="single"
          month={displayMonth}
          onMonthChange={setDisplayMonth}
          selected={selected}
          disabled={disabledMatchers}
          onSelect={(day) => {
            if (!day) return;
            emit(day, timePart);
          }}
        />
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/70 pt-2">
          <div className="flex items-center gap-1.5">
            <RiTimeLine className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
            <input
              type="time"
              aria-label="เวลา"
              value={timePart}
              onChange={(e) => {
                const nextTime = e.target.value || "12:00";
                emit(selected ?? new Date(), nextTime);
              }}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                emit(now, format(now, "HH:mm"));
                setOpen(false);
              }}
              className="rounded-md px-2 py-1 text-xs font-medium text-foreground hover:bg-accent"
            >
              ตอนนี้
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              ตกลง
            </button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
