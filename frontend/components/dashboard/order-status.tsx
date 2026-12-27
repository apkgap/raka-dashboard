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
    "border-[#284231] bg-[#284231] text-[#F2ECDC] dark:border-[#3A5243] dark:bg-[#223027] dark:text-[#DCE8DF]",
  paid:
    "border-[#35526B] bg-[#35526B] text-[#F0F4F8] dark:border-[#3C4E5E] dark:bg-[#232D36] dark:text-[#D7E2EC]",
  pending:
    "border-[#9B6E29] bg-[#9B6E29] text-[#FCF7EE] dark:border-[#7A5E2E] dark:bg-[#332919] dark:text-[#F0E1BE]",
  refunded:
    "border-[#8B3A35] bg-[#8B3A35] text-[#FBF2F1] dark:border-[#783B3B] dark:bg-[#341C1C] dark:text-[#EED1D1]",
  cancelled:
    "border-[#8B3A35] bg-[#8B3A35] text-[#FBF2F1] dark:border-[#783B3B] dark:bg-[#341C1C] dark:text-[#EED1D1]",
};

const PAYMENT_STATUS_TONES: Record<string, string> = {
  paid:
    "border-[#284231] bg-[#284231] text-[#F2ECDC] dark:border-[#3A5243] dark:bg-[#223027] dark:text-[#DCE8DF]",
  partial:
    "border-[#9B6E29] bg-[#9B6E29] text-[#FCF7EE] dark:border-[#7A5E2E] dark:bg-[#332919] dark:text-[#F0E1BE]",
  unpaid:
    "border-[#6D675E] bg-[#6D675E] text-[#F6F4EF] dark:border-[#434039] dark:bg-[#23221F] dark:text-[#D0CBC0]",
  refunded:
    "border-[#8B3A35] bg-[#8B3A35] text-[#FBF2F1] dark:border-[#783B3B] dark:bg-[#341C1C] dark:text-[#EED1D1]",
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
