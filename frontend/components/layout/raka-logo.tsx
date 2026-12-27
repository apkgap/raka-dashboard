"use client";

import Image from "next/image";

import { cn } from "@/lib/utils";

/**
 * The RAKA GADGET emblem: a quiet-luxury monoline champagne-gold rooster crest
 * seated on deep patina forest green (#1F3123).
 */
export function RakaMark({ className }: { className?: string }) {
  return (
    <span
      id="layout-raka-logo-mark-frame"
      data-testid="layout-raka-logo-mark-frame"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#1F3123] ring-1 ring-[#F0E3C2]/25 dark:ring-[#A67C3B]/45",
        className,
      )}
    >
      <Image
        id="layout-raka-logo-img-mark"
        data-testid="layout-raka-logo-img-mark"
        src="/raka-rooster-mark.jpg"
        alt="RAKA GADGET"
        width={96}
        height={96}
        priority
        className="h-full w-full scale-[1.42] object-cover"
      />
    </span>
  );
}

/**
 * Horizontal luxury lockup: rooster emblem on the left and uniform-weight,
 * wide-tracked uppercase wordmark on the right. No subtitle line.
 */
export function RakaLogo({ collapsed }: { collapsed?: boolean }) {
  return (
    <span
      id="layout-raka-logo-span-lockup"
      data-testid="layout-raka-logo-span-lockup"
      className="flex min-w-0 items-center gap-3"
    >
      <RakaMark className="h-10 w-10" />
      {!collapsed && (
        <span
          id="layout-raka-logo-span-name"
          data-testid="layout-raka-logo-span-name"
          className="truncate whitespace-nowrap text-[15px] font-medium uppercase leading-none tracking-[0.2em]"
        >
          RAKA GADGET
        </span>
      )}
    </span>
  );
}