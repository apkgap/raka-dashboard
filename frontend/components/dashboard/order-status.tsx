"use client";

import { type BadgeProps } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const orderStatusLabels: Record<string, string> = {
  pending: "รอชำระ",
  paid: "ชำระแล้ว",
  shipped: "จัดส่งแล้ว",
  refunded: "คืนเงิน",
  cancelled: "ยกเลิก",
};

export const paymentStatusLabels: Record<string, string> = {
  unpaid: "ยังไม่ชำระ",
  partial: "มัดจำ/บางส่วน",
  paid: "ชำระครบ",
  refunded: "คืนเงิน",
};

const ORDER_STATUS_TONES: Record<string, string> = {
  shipped:
    "border-[#284231] bg-[#284231] text-[#F2ECDC] dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300",
  paid:
    "border-[#35526B] bg-[#35526B] text-[#F0F4F8] dark:border-sky-700 dark:bg-sky-950/70 dark:text-sky-300",
  pending:
    "border-[#9B6E29] bg-[#9B6E29] text-[#FCF7EE] dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-300",
  refunded:
    "border-[#8B3A35] bg-[#8B3A35] text-[#FBF2F1] dark:border-red-700 dark:bg-red-950/70 dark:text-red-300",
  cancelled:
    "border-[#8B3A35] bg-[#8B3A35] text-[#FBF2F1] dark:border-red-700 dark:bg-red-950/70 dark:text-red-300",
};

const PAYMENT_STATUS_TONES: Record<string, string> = {
  paid:
    "border-[#284231] bg-[#284231] text-[#F2ECDC] dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300",
  partial:
    "border-[#9B6E29] bg-[#9B6E29] text-[#FCF7EE] dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-300",
  unpaid:
    "border-[#6D675E] bg-[#6D675E] text-[#F6F4EF] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
  refunded:
    "border-[#8B3A35] bg-[#8B3A35] text-[#FBF2F1] dark:border-red-700 dark:bg-red-950/70 dark:text-red-300",
};

export function orderStatusVariant(status: string): BadgeProps["variant"] {
  switch (status) {
    case "paid":
    case "shipped":
      return "outline";
    case "pending":
      return "outline";
    case "refunded":
    case "cancelled":
      return "outline";
    default:
      return "outline";
  }
}

export function paymentStatusVariant(status: string): BadgeProps["variant"] {
  switch (status) {
    case "paid":
    case "partial":
    case "refunded":
      return "outline";
    default:
      return "outline";
  }
}

export function OrderStatusBadge({ status }: { status: string }) {
  return (
    <span
      data-testid="dashboard-order-status-Badge-1"
      id="dashboard-order-status-Badge-1"
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-md border px-2.5 py-0.5 text-xs font-light transition-colors",
        ORDER_STATUS_TONES[status] ?? "border-border bg-muted text-foreground",
      )}
    >
      {orderStatusLabels[status] ?? status}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: string }) {
  return (
    <span
      data-testid="dashboard-order-status-Badge-2"
      id="dashboard-order-status-Badge-2"
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-md border px-2.5 py-0.5 text-xs font-light transition-colors",
        PAYMENT_STATUS_TONES[status] ?? "border-border bg-muted text-foreground",
      )}
    >
      {paymentStatusLabels[status] ?? status}
    </span>
  );
}
