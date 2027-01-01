"use client";

import { formatTHB } from "@/lib/format";
import type { PaymentMethodOption } from "@/types/api";

/**
 * Payment inputs (`payment_method_code`, `amount_satang`, `reference`) remain
 * intact in props/API/DB for future use, but the unused form inputs are removed
 * from the POS sheet so staff only see the net total.
 */
export function PosPaymentBlock({
  totalSatang,
  fieldErrors,
}: {
  methods: PaymentMethodOption[];
  methodCode: string;
  onMethodChange: (code: string) => void;
  amountValue: string;
  onAmountChange: (value: string) => void;
  reference: string;
  onReferenceChange: (value: string) => void;
  totalSatang: number;
  amountSatang: number | null;
  amountTouched: boolean;
  onUseTotal: () => void;
  fieldErrors: Record<string, string>;
  disabled?: boolean;
}) {
  const error =
    fieldErrors["payment.amount_satang"] ??
    fieldErrors.payment ??
    fieldErrors["payment.reference"] ??
    fieldErrors.payment_method_code;

  return (
    <div id="pos-payment-block-div-1" data-testid="pos-payment-block-div-1" className="space-y-2">
      <div
        id="pos-payment-block-net"
        className="flex items-center justify-between rounded-lg border bg-muted/30 px-3.5 py-2.5 text-sm"
      >
        <span id="pos-payment-block-net-label" className="text-muted-foreground">
          ยอดสุทธิที่ต้องชำระ
        </span>
        <span id="pos-payment-block-net-value" className="font-semibold tabular-nums">
          {formatTHB(totalSatang)}
        </span>
      </div>
      {error && (
        <p id="pos-payment-block-error" role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}