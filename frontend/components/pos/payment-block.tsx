"use client";

import { formatTHB } from "@/lib/format";
import type { PaymentMethodOption } from "@/types/api";
import { FilterSelect } from "@/components/dashboard/filter-select";
import { PosField } from "@/components/pos/pos-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function PosPaymentBlock({
  methods,
  methodCode,
  onMethodChange,
  amountValue,
  onAmountChange,
  reference,
  onReferenceChange,
  totalSatang,
  amountSatang,
  amountTouched,
  onUseTotal,
  fieldErrors,
  disabled,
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
  const amountError =
    fieldErrors["payment.amount_satang"] ?? fieldErrors.payment;
  const remaining =
    amountSatang === null ? null : totalSatang - amountSatang;

  return (
    <div id="pos-payment-block-div-1" data-testid="pos-payment-block-div-1" className="space-y-3">
      <PosField
        label="วิธีชำระเงิน"
        htmlFor="pos-payment-method"
        hint="เลือกช่องทางที่ลูกค้าใช้ชำระเงิน"
        error={fieldErrors.payment_method_code}
      >
        <FilterSelect
          id="pos-payment-method"
          value={methodCode}
          onChange={onMethodChange}
          placeholder="ไม่ระบุวิธีชำระ"
          disabled={disabled || methods.length === 0}
          options={methods.map((method) => ({
            value: method.code,
            label: method.label_th,
          }))}
          className="h-9 w-full"
        />
      </PosField>

      <PosField
        label="ยอดรับชำระ (บาท)"
        htmlFor="pos-payment-amount"
        hint={`ค่าเริ่มต้นคือยอดรวมประมาณการ ${formatTHB(totalSatang)} · ใส่ 0 เพื่อไม่บันทึกการชำระ`}
        error={amountError}
      >
        <div id="pos-payment-block-div-2" data-testid="pos-payment-block-div-2" className="flex items-center gap-2">
          <Input data-testid="pos-payment-block-Input-1"
            id="pos-payment-amount"
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            className="tabular-nums focus:border-ring focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-ring focus-visible:outline focus-visible:outline-ring"
            value={amountValue}
            disabled={disabled}
            aria-invalid={!!amountError}
            onChange={(event) => onAmountChange(event.target.value)}
          />
          {amountTouched && (
            <Button data-testid="pos-payment-block-Button-1" id="pos-payment-block-Button-1" className="pos-payment-block-Button-1"
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={onUseTotal}
            >
              ใช้ยอดรวม
            </Button>
          )}
        </div>
      </PosField>

      <PosField
        label="เลขอ้างอิงการโอน (ไม่บังคับ)"
        htmlFor="pos-payment-reference"
        hint="เช่น เลขที่สลิป หรือรหัสอ้างอิงจากธนาคาร"
        error={fieldErrors["payment.reference"]}
      >
        <Input data-testid="pos-payment-block-Input-2" className="pos-payment-block-Input-2"
          id="pos-payment-reference"
          value={reference}
          disabled={disabled}
          maxLength={120}
          onChange={(event) => onReferenceChange(event.target.value)}
          placeholder="เช่น 0142xxxxxxx"
        />
      </PosField>

      {remaining !== null && (
        <p id="pos-payment-block-p-1" data-testid="pos-payment-block-p-1" className="text-xs text-muted-foreground">
          {remaining > 0
            ? `ยังไม่ครบ ยอดคงค้างประมาณ ${formatTHB(remaining)} ออเดอร์จะถูกบันทึกเป็นรอชำระ`
            : remaining === 0
              ? "ชำระครบพอดีกับยอดประมาณการ"
              : `รับเกินยอดประมาณการ ${formatTHB(-remaining)}`}
        </p>
      )}
    </div>
  );
}