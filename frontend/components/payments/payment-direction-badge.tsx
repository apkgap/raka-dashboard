"use client";

import { Badge } from "@/components/ui/badge";

export const paymentDirectionLabels: Record<string, string> = {
  in: "รับเข้า",
  out: "จ่ายออก",
};

export function PaymentDirectionBadge({ direction }: { direction: string }) {
  return (
    <Badge data-testid="payments-payment-direction-badge-Badge-1" id="payments-payment-direction-badge-Badge-1" className="payments-payment-direction-badge-Badge-1" variant={direction === "in" ? "success" : "destructive"}>
      {paymentDirectionLabels[direction] ?? direction}
    </Badge>
  );
}