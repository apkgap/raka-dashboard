"use client";

import { Badge } from "@/components/ui/badge";

export const paymentDirectionLabels: Record<string, string> = {
  in: "รับเข้า",
  out: "จ่ายออก",
};

export function PaymentDirectionBadge({ direction }: { direction: string }) {
  return (
    <Badge variant={direction === "in" ? "success" : "destructive"}>
      {paymentDirectionLabels[direction] ?? direction}
    </Badge>
  );
}