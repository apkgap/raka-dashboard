"use client";

import { useId, useRef, type KeyboardEvent } from "react";

import { cn } from "@/lib/utils";

/** One chart form a question can be answered with (docs/chart-kit.md). */
export type ChartPickerOption = {
  id: string;
  label: string;
  /**
   * The form exists but cannot be drawn from this payload. It stays in the
   * group so nobody wonders where it went; `reason` says why.
   */
  disabled?: boolean;
  reason?: string;
};

export type ChartPickerProps = {
  options: ChartPickerOption[];
  value: string;
  onChange: (id: string) => void;
  /** Accessible name of the group — normally the question it answers. */
  label?: string;
};

/**
 * A segmented control over the forms that fit one data question: one visible
 * chart at a time instead of every chart at once. A disabled form is still
 * rendered (greyed, with `title` and a hidden description carrying the reason so it
 * is never removed silently).
 *
 * Keyboard follows the radiogroup pattern: one tab stop, arrows move and
 * select, Home/End jump to the first/last enabled form.
 */
export function ChartPicker({
  options,
  value,
  onChange,
  label = "รูปแบบกราฟ",
}: ChartPickerProps) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  // Reasons live in the button as hidden text and are wired with
  // aria-describedby: the a11y role map knows that attribute on every role.
  const baseId = useId();

  const selected = options.findIndex((option) => option.id === value);
  const firstEnabled = options.findIndex((option) => !option.disabled);
  const tabbable =
    selected >= 0 && options[selected]?.disabled !== true ? selected : firstEnabled;

  function selectAt(index: number) {
    const option = options[index];
    if (!option || option.disabled) {
      return;
    }
    onChange(option.id);
    refs.current[option.id]?.focus();
  }

  /** The next enabled option in `step` direction, wrapping around. */
  function neighbour(from: number, step: 1 | -1): number {
    for (let distance = 1; distance <= options.length; distance += 1) {
      const index =
        (((from + step * distance) % options.length) + options.length) %
        options.length;
      if (!options[index]?.disabled) {
        return index;
      }
    }
    return from;
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let next: number;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        next = neighbour(index, 1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        next = neighbour(index, -1);
        break;
      case "Home":
        next = options.findIndex((option) => !option.disabled);
        break;
      case "End":
        next = options
          .map((option) => (option.disabled ? -1 : 0))
          .lastIndexOf(0);
        break;
      default:
        return;
    }
    event.preventDefault();
    if (next >= 0 && next !== index) {
      selectAt(next);
    }
  }

  return (
    <div id="charts-chart-picker-div-1" data-testid="charts-chart-picker-div-1"
      role="radiogroup"
      aria-label={label}
      className="grid w-full grid-cols-2 items-center gap-1.5 rounded-lg border border-border bg-muted/70 p-1.5 sm:inline-flex sm:w-auto sm:flex-wrap sm:gap-1 sm:p-1"
    >
      {options.map((option, index) => {
        const checked = option.id === value;
        const disabled = option.disabled === true;
        return (
          <button id={`charts-chart-picker-button-1-${option.id}`} data-testid="charts-chart-picker-button-1"
            key={option.id}
            ref={(element) => {
              refs.current[option.id] = element;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-disabled={disabled || undefined}
            aria-describedby={
              option.reason ? `${baseId}-reason-${option.id}` : undefined
            }
            title={option.reason}
            disabled={disabled}
            tabIndex={index === tabbable ? 0 : -1}
            onClick={() => {
              if (!disabled) {
                onChange(option.id);
              }
            }}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={cn(
              "min-h-9 shrink-0 rounded-md border px-3 py-1.5 text-center text-xs font-medium transition-colors sm:min-h-8 sm:px-2.5 sm:py-1",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
              checked && !disabled
                ? "border-primary bg-primary font-semibold text-primary-foreground"
                : "border-border/80 bg-card text-foreground/80 hover:border-ring/60 hover:bg-accent hover:text-foreground",
              disabled &&
                "cursor-not-allowed border-border/50 bg-muted/40 text-muted-foreground opacity-70 hover:border-border/50 hover:bg-muted/40 hover:text-muted-foreground",
            )}
          >
            {option.label}
            {option.reason ? (
              <span data-testid="charts-chart-picker-span-1"
                id={`${baseId}-reason-${option.id}`}
                className="sr-only"
              >
                {option.reason}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
