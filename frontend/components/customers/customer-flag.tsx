"use client";

import { RiFlagLine } from "@remixicon/react";

import type { CustomerFlag } from "@/types/api";
import { Badge } from "@/components/ui/badge";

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
  className,
}: {
  flag: string;
  className?: string;
}) {
  if (!flag) {
    return null;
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
      <Badge data-testid="customers-customer-flag-Badge-2" id="customers-customer-flag-Badge-2" variant="success" className={className}>
        {customerFlagLabel(flag)}
      </Badge>
    );
  }

  return (
    <Badge data-testid="customers-customer-flag-Badge-3" id="customers-customer-flag-Badge-3"
      variant="outline"
      className={
        className
          ? `border-amber-500/50 text-amber-700 dark:text-amber-300 ${className}`
          : "border-amber-500/50 text-amber-700 dark:text-amber-300"
      }
    >
      {customerFlagLabel(flag)}
    </Badge>
  );
}