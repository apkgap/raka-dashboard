"use client";

import type { ReactNode } from "react";
import { RiLoader4Line, RiAlertLine, RiCloseLine } from "@remixicon/react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const sizeClass = {
  md: "sm:max-w-lg",
  lg: "sm:max-w-2xl",
} as const;

export type EntitySheetPrimaryAction = {
  /** Verb that says what the button does, e.g. "บันทึกสินค้า". */
  label: string;
  /** Label shown while `busy` is true; defaults to `label` with a spinner. */
  busyLabel?: string;
  onClick?: () => void;
  disabled?: boolean;
};

export type EntitySheetFooter = {
  primary?: EntitySheetPrimaryAction;
  /** Cancel label. Omit to render no cancel button. */
  cancelLabel?: string;
  /** Cancel handler; defaults to closing the sheet. */
  onCancel?: () => void;
  /** Extra secondary actions, rendered left of Cancel. */
  secondary?: ReactNode;
};

export type EntitySheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  footer: EntitySheetFooter;
  size?: "md" | "lg";
  desktopCentered?: boolean;
  destructive?: boolean;
  busy?: boolean;
  children: ReactNode;
};

/**
 * One popup pattern for the whole app: a single-line title, an optional
 * single-line description, one close X at the right, a scrolling body, and a
 * footer whose primary action sits top-right (full width on phones) with
 * Cancel below it.
 */
export function EntitySheet({
  open,
  onOpenChange,
  title,
  description,
  footer,
  size = "md",
  desktopCentered = false,
  destructive = false,
  busy = false,
  children,
}: EntitySheetProps) {
  const hasActions =
    footer.primary !== undefined ||
    footer.cancelLabel !== undefined ||
    footer.secondary !== undefined;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className={cn(
          // p-0 because the header, body and footer own their spacing; the
          // direct-child button is the primitive's built-in X, and the header
          // below is the one place that X is rendered.
          "flex h-[100dvh] w-full max-w-none flex-col gap-0 overflow-hidden p-0 [&>button]:hidden",
          desktopCentered &&
            "md:inset-auto md:left-1/2 md:top-1/2 md:h-auto md:max-h-[85vh] md:w-full md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-lg md:border",
          sizeClass[size],
        )}
      >
        <SheetHeader className="flex flex-row items-start gap-3 space-y-0 px-4 py-4 text-left sm:px-6">
          {destructive && (
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive"
            >
              <RiAlertLine className="h-4 w-4" />
            </span>
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <SheetTitle className="truncate">{title}</SheetTitle>
            {description && (
              <SheetDescription className="truncate" title={description}>
                {description}
              </SheetDescription>
            )}
          </div>
          <SheetClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="-mr-2 -mt-1 shrink-0"
              aria-label="ปิด"
            >
              <RiCloseLine className="h-4 w-4" />
            </Button>
          </SheetClose>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {children}
        </div>

        {hasActions && (
          <div className="flex flex-col-reverse gap-2 border-t px-4 py-3 sm:flex-row sm:justify-end sm:px-6 sm:py-4">
            {footer.secondary}
            {footer.cancelLabel !== undefined && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={footer.onCancel ?? (() => onOpenChange(false))}
                className="w-full sm:w-auto"
              >
                {footer.cancelLabel}
              </Button>
            )}
            {footer.primary !== undefined && (
              <Button
                type="button"
                variant={destructive ? "destructive" : "default"}
                disabled={busy || footer.primary.disabled}
                onClick={footer.primary.onClick}
                className="w-full sm:w-auto"
              >
                {busy && <RiLoader4Line className="h-4 w-4 animate-spin" />}
                {busy
                  ? (footer.primary.busyLabel ?? footer.primary.label)
                  : footer.primary.label}
              </Button>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
