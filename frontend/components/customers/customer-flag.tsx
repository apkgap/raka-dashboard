"use client";

import {
  RiCloseCircleFill,
  RiFlagLine,
  RiVerifiedBadgeFill,
} from "@remixicon/react";

import type { CustomerFlag } from "@/types/api";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const customerFlagOptions: { value: CustomerFlag; label: string }[] = [
  { value: "suspicious", label: "น่าสงสัย" },
  { value: "scammer", label: "หลอกลวง" },
  { value: "verified", label: "ยืนยันแล้ว" },
];

const flagLabels: Record<CustomerFlag, string> = {
  "": "ว่าง",
  suspicious: "น่าสงสัย",
  scammer: "หลอกลวง",
  verified: "ยืนยันแล้ว",
};

export function customerFlagLabel(flag: string): string {
  return flagLabels[flag as CustomerFlag] ?? flag;
}

export function CustomerFlagBadge({
  flag,
  showUnverified = false,
  className,
}: {
  flag: string;
  showUnverified?: boolean;
  className?: string;
}) {
  if (!flag) {
    if (!showUnverified) {
      return null;
    }
    return (
      <span
        data-testid="customers-customer-flag-unverified"
        id="customers-customer-flag-unverified"
        title="ยังไม่ยืนยันตัวตน"
        aria-label="ยังไม่ยืนยันตัวตน"
        className={cn(
          "inline-flex shrink-0 items-center text-[#B42318] dark:text-[#E56A64]",
          className,
        )}
      >
        <RiCloseCircleFill className="h-[18px] w-[18px]" aria-hidden />
      </span>
    );
  }

  if (flag === "scammer") {
    return (
      <Badge data-testid="customers-customer-flag-Badge-1" id="customers-customer-flag-Badge-1"
        variant="destructive"
        className={className ? `gap-1 ${className}` : "gap-1"}
      >
        <RiFlagLine data-testid="customers-customer-flag-RiFlagLine-1" id="customers-customer-flag-RiFlagLine-1" className="h-3 w-3" />
        {customerFlagLabel(flag)}
      </Badge>
    );
  }

  if (flag === "verified") {
    return (
      <span
        data-testid="customers-customer-flag-Badge-2"
        id="customers-customer-flag-Badge-2"
        title={customerFlagLabel(flag)}
        aria-label={customerFlagLabel(flag)}
        className={cn(
          "inline-flex shrink-0 items-center text-[#1D9BF0] dark:text-[#38BDF8]",
          className,
        )}
      >
        <RiVerifiedBadgeFill className="h-[18px] w-[18px]" aria-hidden />
      </span>
    );
  }

  return (
    <span data-testid="customers-customer-flag-Badge-3" id="customers-customer-flag-Badge-3"
      className={
        className
          ? `inline-flex items-center whitespace-nowrap rounded-md border border-[#9B6E29] bg-[#9B6E29] px-2.5 py-0.5 text-xs font-light text-[#FCF7EE] dark:border-[#7A5E2E] dark:bg-[#332919] dark:text-[#F0E1BE] ${className}`
          : "inline-flex items-center whitespace-nowrap rounded-md border border-[#9B6E29] bg-[#9B6E29] px-2.5 py-0.5 text-xs font-light text-[#FCF7EE] dark:border-[#7A5E2E] dark:bg-[#332919] dark:text-[#F0E1BE]"
      }
    >
      {customerFlagLabel(flag)}
    </span>
  );
}
