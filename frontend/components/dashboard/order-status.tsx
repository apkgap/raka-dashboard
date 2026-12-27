"use client";

import { Badge, type BadgeProps } from "@/components/ui/badge";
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
    "border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300",
  paid:
    "border-sky-300 bg-sky-100 text-sky-800 dark:border-sky-700 dark:bg-sky-950/70 dark:text-sky-300",
  pending:
    "border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-300",
  refunded:
    "border-red-300 bg-red-100 text-red-800 dark:border-red-700 dark:bg-red-950/70 dark:text-red-300",
  cancelled:
    "border-red-300 bg-red-100 text-red-800 dark:border-red-700 dark:bg-red-950/70 dark:text-red-300",
};

const PAYMENT_STATUS_TONES: Record<string, string> = {
  paid:
    "border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300",
  partial:
    "border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-300",
  unpaid:
    "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
  refunded:
    "border-red-300 bg-red-100 text-red-800 dark:border-red-700 dark:bg-red-950/70 dark:text-red-300",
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
    <Badge
      data-testid="dashboard-order-status-Badge-1"
      id="dashboard-order-status-Badge-1"
      variant={orderStatusVariant(status)}
      className={cn(
        "whitespace-nowrap font-medium",
        ORDER_STATUS_TONES[status],
      )}
    >
      {orderStatusLabels[status] ?? status}
    </Badge>
  );
}

export function PaymentStatusBadge({ status }: { status: string }) {
  return (
    <Badge
      data-testid="dashboard-order-status-Badge-2"
      id="dashboard-order-status-Badge-2"
      variant={paymentStatusVariant(status)}
      className={cn(
        "whitespace-nowrap font-medium",
        PAYMENT_STATUS_TONES[status],
      )}
    >
      {paymentStatusLabels[status] ?? status}
    </Badge>
  );
}
