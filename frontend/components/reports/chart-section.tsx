"use client";

import { useCallback, useEffect, useId, useState, type ReactNode } from "react";

import {
  ChartPicker,
  type ChartPickerOption,
} from "@/components/charts/chart-picker";
import { ChartCaveat } from "@/components/charts/chart-card";

/** One form that answers the section's question. */
export type ChartSectionOption = {
  id: string;
  label: string;
  /** Builds this form's chart. Only the selected form is ever rendered. */
  render?: () => ReactNode;
  disabled?: boolean;
  reason?: string;
};

export type ChartSectionProps = {
  /** The question this section answers. Doubles as the remembered key. */
  title: string;
  /** What data answers it — announced together with the picker. */
  description?: string;
  options: ChartSectionOption[];
  defaultId?: string;
  caveat?: ReactNode;
};

const STORAGE_PREFIX = "reports-chart-section:";

/**
 * One question, one visible chart. The picker chooses between the forms that
 * genuinely fit the question (docs/chart-kit.md); the selected form's chart is
 * the only one rendered, so a tab never dumps every chart at once.
 *
 * The choice is remembered per section in `sessionStorage` (keyed by the
 * question) so switching tabs — which remounts the panel — keeps the reader's
 * pick. It is read after mount: the first paint never depends on browser-only
 * storage, and hydrating from it would mismatch the server markup.
 */
export function ChartSection({
  title,
  description,
  options,
  defaultId,
  caveat,
}: ChartSectionProps) {
  const enabledIds = options
    .filter((option) => !option.disabled)
    .map((option) => option.id);
  const enabledKey = enabledIds.join("|");
  const storageKey = `${STORAGE_PREFIX}${title}`;

  const fallbackId =
    defaultId && enabledIds.includes(defaultId)
      ? defaultId
      : enabledIds[0] ?? options[0]?.id ?? "";

  const [selectedId, setSelectedId] = useState(fallbackId);
  const descriptionId = useId();

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.sessionStorage.getItem(storageKey);
    } catch {
      // Storage can be blocked; the default form is still a correct answer.
      return;
    }
    if (stored && enabledKey.split("|").includes(stored)) {
      setSelectedId(stored);
    }
  }, [enabledKey, storageKey]);

  const remember = useCallback(
    (id: string) => {
      setSelectedId(id);
      try {
        window.sessionStorage.setItem(storageKey, id);
      } catch {
        // Best effort: without storage the choice just does not survive a remount.
      }
    },
    [storageKey],
  );

  const active =
    options.find((option) => option.id === selectedId && !option.disabled) ??
    options.find((option) => !option.disabled) ??
    options[0];

  if (!active) {
    return null;
  }

  const pickerOptions: ChartPickerOption[] = options.map((option) => ({
    id: option.id,
    label: option.label,
    disabled: option.disabled,
    reason: option.reason,
  }));

  // A question with a single fitting form gets the chart, not a control with
  // one option.
  const showPicker = pickerOptions.filter((option) => !option.disabled).length > 1;

  return (
    <section id="reports-chart-section-section-1" data-testid="reports-chart-section-section-1"
      aria-label={title}
      aria-describedby={description ? descriptionId : undefined}
      className="space-y-2"
    >
      {description ? (
        <span data-testid="reports-chart-section-span-1" id={descriptionId} className="sr-only">
          {description}
        </span>
      ) : null}
      {showPicker ? (
        <div id="reports-chart-section-div-1" data-testid="reports-chart-section-div-1" className="flex flex-wrap items-center justify-end gap-2">
          <span id="reports-chart-section-span-2" data-testid="reports-chart-section-span-2" className="text-xs text-muted-foreground">รูปแบบกราฟ</span>
          <ChartPicker
            options={pickerOptions}
            value={active.id}
            onChange={remember}
            label={`รูปแบบกราฟ: ${title}`}
          />
        </div>
      ) : null}
      {active.render ? active.render() : null}
      {caveat ? <ChartCaveat>{caveat}</ChartCaveat> : null}
    </section>
  );
}