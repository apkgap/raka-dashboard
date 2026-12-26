"use client";

import { RiAlertLine, RiInformationLine } from "@remixicon/react";

import { formatCount, formatTHB } from "@/lib/format";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bahtOrZero } from "@/components/pos/pos-money";

export type BelowCostLine = {
  key: string;
  name: string;
  priceSatang: number;
  costSatang: number;
};

export function PosOrderSummary({
  itemsSubtotalSatang,
  costSatang,
  profitSatang,
  unknownCostLines,
  discountBaht,
  onDiscountChange,
  shippingPaidBaht,
  onShippingPaidChange,
  shippingActualBaht,
  onShippingActualChange,
  feesBaht,
  onFeesChange,
  totalSatang,
  qtyTotal,
  linesCount,
  belowCost,
  fieldErrors,
  disabled,
}: {
  itemsSubtotalSatang: number;
  /** Cost of the lines whose cost is known, in satang. */
  costSatang: number;
  /** Profit of the known-cost lines; null when no line has a known cost. */
  profitSatang: number | null;
  /** Lines still missing a cost, excluded from `profitSatang`. */
  unknownCostLines: number;
  discountBaht: string;
  onDiscountChange: (value: string) => void;
  shippingPaidBaht: string;
  onShippingPaidChange: (value: string) => void;
  shippingActualBaht: string;
  onShippingActualChange: (value: string) => void;
  feesBaht: string;
  onFeesChange: (value: string) => void;
  totalSatang: number;
  qtyTotal: number;
  linesCount: number;
  belowCost: BelowCostLine[];
  fieldErrors: Record<string, string>;
  disabled?: boolean;
}) {
  const discountSatang = bahtOrZero(discountBaht) ?? 0;
  const shippingPaidSatang = bahtOrZero(shippingPaidBaht) ?? 0;
  const shippingActualSatang = bahtOrZero(shippingActualBaht) ?? 0;
  const bargainedSatang = itemsSubtotalSatang - discountSatang;

  const rows: { label: string; value: string; tone?: "muted" | "strong" }[] = [
    {
      label: `ยอดรวมสินค้า (${formatCount(linesCount)} รายการ, ${formatCount(qtyTotal)} ชิ้น)`,
      value: formatTHB(itemsSubtotalSatang),
    },
    {
      label: "ยอดหลังต่อรอง",
      value: formatTHB(bargainedSatang),
      tone: "muted",
    },
    {
      label: "ต้นทุนสินค้า (ประมาณการ)",
      value: formatTHB(costSatang),
      tone: "muted",
    },
    {
      label:
        unknownCostLines > 0
          ? "กำไร (เฉพาะรายการที่ทราบต้นทุน)"
          : "กำไร (ประมาณการ)",
      value: profitSatang === null ? "—" : formatTHB(profitSatang),
      tone: "strong",
    },
  ];

  function moneyInput(
    id: string,
    label: string,
    value: string,
    onChange: (next: string) => void,
    field?: string,
  ) {
    return (
      <div id="pos-order-summary-div-1" data-testid="pos-order-summary-div-1" className="flex items-center justify-between gap-3 border-b py-2 last:border-b-0">
        <Label data-testid="pos-order-summary-Label-1" id="pos-order-summary-Label-1" htmlFor={id} className="min-w-0 flex-1 text-sm font-normal text-muted-foreground">
          {label}
        </Label>
        <div id="pos-order-summary-div-2" data-testid="pos-order-summary-div-2" className="w-28 shrink-0 sm:w-[130px]">
          <Input data-testid="pos-order-summary-Input-1"
            id={id}
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            className="h-8 text-right tabular-nums"
            value={value}
            disabled={disabled}
            aria-invalid={!!(field && fieldErrors[field])}
            onChange={(event) => onChange(event.target.value)}
          />
          {field && fieldErrors[field] && (
            <p id="pos-order-summary-p-3" data-testid="pos-order-summary-p-3" className="mt-1 text-right text-xs text-destructive">
              {fieldErrors[field]}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div id="pos-order-summary-div-3" data-testid="pos-order-summary-div-3" className="flex flex-col gap-3">
      <div id="pos-order-summary-div-4" data-testid="pos-order-summary-div-4" className="text-sm">
        {rows.map((row) => (
          <div id={`pos-order-summary-div-5-${row.label}`} data-testid="pos-order-summary-div-5"
            key={row.label}
            className="flex items-center justify-between gap-3 border-b py-2 last:border-b-0"
          >
            <span id={`pos-order-summary-span-1-${row.label}`} data-testid="pos-order-summary-span-1" className="text-muted-foreground">{row.label}</span>
            <span id={`pos-order-summary-span-2-${row.label}`} data-testid="pos-order-summary-span-2" className="whitespace-nowrap tabular-nums">{row.value}</span>
          </div>
        ))}

        {moneyInput(
          "pos-discount",
          "ส่วนลด (บาท)",
          discountBaht,
          onDiscountChange,
          "discount_satang",
        )}
        {moneyInput(
          "pos-shipping-paid",
          "ค่าส่งที่เก็บลูกค้า (บาท)",
          shippingPaidBaht,
          onShippingPaidChange,
          "shipping_paid_satang",
        )}
        {moneyInput(
          "pos-shipping-actual",
          "ค่าส่งจริง (บาท)",
          shippingActualBaht,
          onShippingActualChange,
          "shipping_actual_satang",
        )}
        {moneyInput(
          "pos-fees",
          "ค่าธรรมเนียม (บาท)",
          feesBaht,
          onFeesChange,
          "fees_satang",
        )}

        <div id="pos-order-summary-div-6" data-testid="pos-order-summary-div-6" className="mt-2 flex items-center justify-between gap-3 border-t pt-3">
          <span id="pos-order-summary-span-3" data-testid="pos-order-summary-span-3" className="font-medium">ยอดที่ต้องชำระ (ประมาณการ)</span>
          <span id="pos-order-summary-span-4" data-testid="pos-order-summary-span-4" className="text-lg font-semibold tabular-nums">
            {formatTHB(totalSatang)}
          </span>
        </div>
      </div>

      <p id="pos-order-summary-p-1" data-testid="pos-order-summary-p-1" className="text-xs text-muted-foreground">
        ยอดที่ต้องชำระ = ยอดหลังต่อรอง + ค่าส่งที่เก็บลูกค้า ส่วนค่าส่งจริงและค่าธรรมเนียมเป็นต้นทุนของร้าน
        จึงไม่ถูกรวมในยอดที่ลูกค้าต้องจ่าย
      </p>

      {unknownCostLines > 0 && (
        <Alert data-testid="pos-order-summary-Alert-1" id="pos-order-summary-Alert-1" className="pos-order-summary-Alert-1" variant="warning">
          <RiAlertLine data-testid="pos-order-summary-RiAlertLine-1" id="pos-order-summary-RiAlertLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="pos-order-summary-AlertTitle-1" id="pos-order-summary-AlertTitle-1" className="pos-order-summary-AlertTitle-1">กำไรยังไม่ครบทุกบรรทัด</AlertTitle>
          <AlertDescription data-testid="pos-order-summary-AlertDescription-1" id="pos-order-summary-AlertDescription-1" className="pos-order-summary-AlertDescription-1">
            มี {formatCount(unknownCostLines)} รายการที่ยังไม่ทราบต้นทุน
            กำไรด้านบนจึงนับเฉพาะรายการที่กรอกหรือมีต้นทุนจากสินค้าแล้ว
            กรอกช่องต้นทุนต่อหน่วยในตารางเพื่อให้ตัวเลขครบ
          </AlertDescription>
        </Alert>
      )}

      <Alert data-testid="pos-order-summary-Alert-2" id="pos-order-summary-Alert-2" className="pos-order-summary-Alert-2">
        <RiInformationLine data-testid="pos-order-summary-RiInformationLine-1" id="pos-order-summary-RiInformationLine-1" className="h-4 w-4" />
        <AlertTitle data-testid="pos-order-summary-AlertTitle-2" id="pos-order-summary-AlertTitle-2" className="pos-order-summary-AlertTitle-2">ยอดนี้เป็นเพียงการคำนวณเบื้องต้น</AlertTitle>
        <AlertDescription data-testid="pos-order-summary-AlertDescription-2" id="pos-order-summary-AlertDescription-2" className="pos-order-summary-AlertDescription-2">
          ระบบหลังบ้านเป็นผู้คำนวณยอดขายจริง ต้นทุน ณ วันขาย และเลขที่ออเดอร์
          หน้าจอนี้ไม่ได้ส่งยอดรวมไปให้เซิร์ฟเวอร์
        </AlertDescription>
      </Alert>

      {belowCost.length > 0 && (
        <Alert data-testid="pos-order-summary-Alert-3" id="pos-order-summary-Alert-3" className="pos-order-summary-Alert-3" variant="warning">
          <RiAlertLine data-testid="pos-order-summary-RiAlertLine-2" id="pos-order-summary-RiAlertLine-2" className="h-4 w-4" />
          <AlertTitle data-testid="pos-order-summary-AlertTitle-3" id="pos-order-summary-AlertTitle-3" className="pos-order-summary-AlertTitle-3">มีรายการที่ตั้งราคาต่ำกว่าต้นทุน</AlertTitle>
          <AlertDescription data-testid="pos-order-summary-AlertDescription-3" id="pos-order-summary-AlertDescription-3" className="pos-order-summary-AlertDescription-3">
            <ul id="pos-order-summary-ul-1" data-testid="pos-order-summary-ul-1" className="list-inside list-disc space-y-1">
              {belowCost.map((line) => (
                <li id={`pos-order-summary-li-1-${line.key}`} className="pos-order-summary-li-1" data-testid="pos-order-summary-li-1" key={line.key}>
                  {line.name}: ตั้งราคา {formatTHB(line.priceSatang)} แต่ต้นทุน{" "}
                  {formatTHB(line.costSatang)}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {shippingActualSatang > shippingPaidSatang && (
        <p id="pos-order-summary-p-2" data-testid="pos-order-summary-p-2" className="text-xs text-muted-foreground">
          ค่าส่งจริงสูงกว่าค่าส่งที่เก็บลูกค้า ต่างกัน{" "}
          {formatTHB(shippingActualSatang - shippingPaidSatang)}
        </p>
      )}
    </div>
  );
}