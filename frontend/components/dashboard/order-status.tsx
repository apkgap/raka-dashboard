"use client";

import { Badge, type BadgeProps } from "@/components/ui/badge";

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

export function orderStatusVariant(status: string): BadgeProps["variant"] {
  switch (status) {
    case "paid":
      return "success";
    case "shipped":
      return "default";
    case "pending":
      return "secondary";
    case "refunded":
    case "cancelled":
      return "destructive";
    default:
      return "outline";
  }
}

export function paymentStatusVariant(status: string): BadgeProps["variant"] {
  switch (status) {
    case "paid":
      return "success";
    case "partial":
      return "secondary";
    case "refunded":
      return "destructive";
    default:
      return "outline";
  }
}

export function OrderStatusBadge({ status }: { status: string }) {
  return (
    <Badge data-testid="dashboard-order-status-Badge-1" id="dashboard-order-status-Badge-1" className="dashboard-order-status-Badge-1" variant={orderStatusVariant(status)}>
      {orderStatusLabels[status] ?? status}
    </Badge>
  );
}

export function PaymentStatusBadge({ status }: { status: string }) {
  return (
    <Badge data-testid="dashboard-order-status-Badge-2" id="dashboard-order-status-Badge-2" className="dashboard-order-status-Badge-2" variant={paymentStatusVariant(status)}>
      {paymentStatusLabels[status] ?? status}
    </Badge>
  );
}