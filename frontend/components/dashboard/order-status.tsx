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
    "border-[#8FA395] bg-[#E5ECE6] text-[#1F3123] dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300",
  paid:
    "border-[#8EA0AF] bg-[#E7ECF0] text-[#283B4B] dark:border-sky-700 dark:bg-sky-950/70 dark:text-sky-300",
  pending:
    "border-[#C8A878] bg-[#F5ECDD] text-[#6B4A1C] dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-300",
  refunded:
    "border-[#C38A83] bg-[#F3E5E3] text-[#6E2C26] dark:border-red-700 dark:bg-red-950/70 dark:text-red-300",
  cancelled:
    "border-[#C38A83] bg-[#F3E5E3] text-[#6E2C26] dark:border-red-700 dark:bg-red-950/70 dark:text-red-300",
};

const PAYMENT_STATUS_TONES: Record<string, string> = {
  paid:
    "border-[#8FA395] bg-[#E5ECE6] text-[#1F3123] dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300",
  partial:
    "border-[#C8A878] bg-[#F5ECDD] text-[#6B4A1C] dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-300",
  unpaid:
    "border-[#C7C2B8] bg-[#ECEAE4] text-[#4C473F] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
  refunded:
    "border-[#C38A83] bg-[#F3E5E3] text-[#6E2C26] dark:border-red-700 dark:bg-red-950/70 dark:text-red-300",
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
