"use client";

import * as React from "react";
import { DayPicker } from "react-day-picker";
import { th } from "date-fns/locale";
import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";

import { cn } from "@/lib/utils";

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  locale = th,
  captionLayout = "dropdown",
  startMonth,
  endMonth,
  ...props
}: CalendarProps) {
  const defaultStart = React.useMemo(() => new Date(2020, 0), []);
  const defaultEnd = React.useMemo(
    () => new Date(new Date().getFullYear() + 1, 11),
    [],
  );

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      locale={locale}
      captionLayout={captionLayout}
      startMonth={startMonth ?? defaultStart}
      endMonth={endMonth ?? defaultEnd}
      className={cn("p-1 select-none", className)}
      classNames={{
        months: "relative flex flex-col gap-4 sm:flex-row",
        month: "flex flex-col gap-3",
        month_caption:
          "relative z-10 flex h-9 items-center justify-center px-9",
        caption_label:
          captionLayout === "dropdown"
            ? "sr-only"
            : "inline-flex items-center gap-1 text-sm font-semibold text-foreground",
        dropdowns: "relative z-20 inline-flex items-center gap-1.5",
        dropdown_root: "relative inline-flex items-center",
        dropdown: cn(
          "h-7 cursor-pointer rounded-md border border-border bg-background px-1.5 text-xs font-medium text-foreground",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        ),
        months_dropdown: "max-w-[110px]",
        years_dropdown: "max-w-[76px] tabular-nums",
        nav: "pointer-events-none absolute inset-x-0 top-0 z-30 flex h-9 items-center justify-between px-0.5",
        button_previous: cn(
          "pointer-events-auto relative z-30 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-border/80 bg-background text-foreground transition-colors",
          "hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-35",
        ),
        button_next: cn(
          "pointer-events-auto relative z-30 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-border/80 bg-background text-foreground transition-colors",
          "hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-35",
        ),
        month_grid: "w-full border-collapse",
        weekdays: "flex",
        weekday:
          "w-9 text-center text-[0.72rem] font-medium text-muted-foreground pb-1",
        week: "flex w-full mt-1",
        day: "relative h-9 w-9 p-0 text-center text-sm focus-within:z-20",
        day_button: cn(
          "inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-sm font-normal tabular-nums transition-colors",
          "hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent",
        ),
        selected:
          "[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:font-medium [&>button]:hover:bg-primary [&>button]:hover:text-primary-foreground",
        today:
          "[&>button]:border [&>button]:border-ring/60 [&>button]:font-semibold",
        outside: "[&>button]:text-muted-foreground/45",
        disabled:
          "[&>button]:text-muted-foreground/30 [&>button]:line-through [&>button]:cursor-not-allowed",
        hidden: "invisible",
        range_start:
          "rounded-l-md bg-accent/60 [&>button]:bg-primary [&>button]:text-primary-foreground",
        range_end:
          "rounded-r-md bg-accent/60 [&>button]:bg-primary [&>button]:text-primary-foreground",
        range_middle:
          "bg-accent/50 [&>button]:rounded-none [&>button]:bg-transparent",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === "left" ? (
            <RiArrowLeftSLine className="h-4 w-4" aria-hidden />
          ) : (
            <RiArrowRightSLine className="h-4 w-4" aria-hidden />
          ),
      }}
      formatters={{
        formatCaption: (date) => {
          const month = date.toLocaleString("th-TH", { month: "long" });
          const yearBE = date.getFullYear() + 543;
          return `${month} ${yearBE}`;
        },
        formatMonthDropdown: (date) =>
          date.toLocaleString("th-TH", { month: "short" }),
        formatYearDropdown: (date) => String(date.getFullYear() + 543),
        ...props.formatters,
      }}
      {...props}
    />
  );
}
Calendar.displayName = "Calendar";

export { Calendar };
