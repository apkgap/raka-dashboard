"use client";

import { useId } from "react";

import { cn } from "@/lib/utils";

/**
 * The RAKA GADGET monogram: one keycap, one letter, no colour of its own.
 *
 * Every shape draws with `currentColor`, so the mark is dark on a light page and
 * light on a dark one without a second asset. The keycap sits at 20% opacity so
 * the letter stays the only hard edge at 24px.
 */
export function RakaMark({ className }: { className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");

  return (
    <svg
      id={`layout-raka-logo-svg-mark-${uid}`}
      data-testid="layout-raka-logo-svg-mark"
      viewBox="0 0 32 32"
      role="img"
      aria-label="RAKA GADGET"
      className={cn("shrink-0", className)}
    >
      <rect
        id={`layout-raka-logo-rect-cap-${uid}`}
        data-testid="layout-raka-logo-rect-cap"
        className="layout-raka-logo-rect-cap opacity-20"
        x="1"
        y="1"
        width="30"
        height="30"
        rx="9"
        fill="currentColor"
      />
      <path
        id={`layout-raka-logo-path-bowl-${uid}`}
        data-testid="layout-raka-logo-path-bowl"
        className="layout-raka-logo-path-bowl"
        d="M11.5 24V9h5.6a4.4 4.4 0 0 1 0 8.8h-5.6"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        id={`layout-raka-logo-path-leg-${uid}`}
        data-testid="layout-raka-logo-path-leg"
        className="layout-raka-logo-path-leg"
        d="M16.4 17.8 21.9 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Mark plus wordmark. `RAKA` carries the weight, `GADGET` the tracking, and the
 * whole lockup inherits its colour from the surface it sits on.
 */
export function RakaLogo({ collapsed }: { collapsed?: boolean }) {
  return (
    <span
      id="layout-raka-logo-span-lockup"
      data-testid="layout-raka-logo-span-lockup"
      className="flex min-w-0 items-center gap-2.5"
    >
      <RakaMark className="h-8 w-8" />
      {!collapsed && (
        <span
          id="layout-raka-logo-span-text"
          data-testid="layout-raka-logo-span-text"
          className="min-w-0 leading-none"
        >
          <span
            id="layout-raka-logo-span-name"
            data-testid="layout-raka-logo-span-name"
            className="block truncate text-base font-semibold tracking-tight"
          >
            RAKA{" "}
            <span
              id="layout-raka-logo-span-name-tail"
              data-testid="layout-raka-logo-span-name-tail"
              className="font-light tracking-[0.16em]"
            >
              GADGET
            </span>
          </span>
          <span
            id="layout-raka-logo-span-sub"
            data-testid="layout-raka-logo-span-sub"
            className="mt-1 block text-xs font-normal text-muted-foreground"
          >
            Dashboard
          </span>
        </span>
      )}
    </span>
  );
}