"use client";

import { PosRange } from "./pos-range";
import { RiAlertLine } from "@remixicon/react";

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

  const profit =
    profitSatang === null
      ? null
      : profitSatang -
        discountSatang +
        shippingPaidSatang -
        shippingActualSatang -
        (bahtOrZero(feesBaht) ?? 0);
  const rows = [
    { label: "ยอดรวมสินค้า", value: formatTHB(itemsSubtotalSatang) },
    ...(discountSatang
      ? [{ label: "ยอดหลังต่อรอง", value: formatTHB(bargainedSatang) }]
      : []),
    { label: "ต้นทุนสินค้า", value: formatTHB(costSatang) },
  ];
  function moneyInput(
    id: string,
    label: string,
    value: string,
    onChange: (next: string) => void,
    field: string,
  ) {
    const discount = field === "discount_satang";
    const limit = discount ? itemsSubtotalSatang : 50000;
    const invalid =
      (bahtOrZero(value) ?? -1) < 0 || (discount && discountSatang > limit);
    return (
      <div className="pt-3 xl:pt-2.5">
        <div
          id={`pos-order-summary-div-1-${id}`}
          data-testid="pos-order-summary-div-1"
          className="flex items-center justify-between gap-2"
        >
          <Label
            data-testid="pos-order-summary-Label-1"
            id={`pos-order-summary-Label-1-${id}`}
            htmlFor={id}
            className="min-w-0 flex-1 text-sm font-normal text-muted-foreground"
          >
            {label}
          </Label>
          <div
            id={`pos-order-summary-div-2-${id}`}
            data-testid="pos-order-summary-div-2"
            className="w-28 shrink-0 sm:w-[130px]"
          >
            <Input
              data-testid="pos-order-summary-Input-1"
              id={id}
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              className="h-9 bg-transparent shadow-none focus:border-ring focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-ring focus-visible:outline focus-visible:outline-ring text-right text-base tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
              onFocus={(e) => e.target.select()}
              value={value}
              disabled={disabled}
              aria-invalid={invalid || !!fieldErrors[field]}
              onChange={(event) => onChange(event.target.value)}
            />
          </div>
        </div>
        <PosRange
          id={id}
          label={label}
          value={value}
          limit={limit}
          fixedLimit={discount}
          onChange={onChange}
          disabled={disabled}
        />
        {(invalid || fieldErrors[field]) && (
          <p className="text-xs text-destructive">
            {invalid
              ? discount && discountSatang > limit
                ? "ส่วนลดเกินยอดสินค้า"
                : "กรอกจำนวนเงินตั้งแต่ 0 บาท"
              : fieldErrors[field]}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      id="pos-order-summary-div-3"
      data-testid="pos-order-summary-div-3"
      className="flex flex-col gap-1"
    >
      <div className="bg-[#183523] px-5 py-4 xl:py-2.5 pr-12 text-[#f0e3c2]">
        <p className="text-sm font-medium">ยอดที่ต้องชำระ</p>
        <p className="break-words text-3xl font-bold tabular-nums text-[#fffaf0]">
          {formatTHB(totalSatang)}
        </p>
        <p className="text-xs">
          {formatCount(linesCount)} รายการ · {formatCount(qtyTotal)} ชิ้น
        </p>
      </div>
      <div className="space-y-2 px-4 pb-4">
        <div className="text-sm">
          {rows.map((row) => (
            <div
              id={`pos-order-summary-div-5-${row.label}`}
              data-testid="pos-order-summary-div-5"
              key={row.label}
              className="flex items-center justify-between gap-3 border-b py-2 last:border-b-0"
            >
              <span
                id={`pos-order-summary-span-1-${row.label}`}
                data-testid="pos-order-summary-span-1"
                className="text-muted-foreground"
              >
                {row.label}
              </span>
              <span
                id={`pos-order-summary-span-2-${row.label}`}
                data-testid="pos-order-summary-span-2"
                className="whitespace-nowrap tabular-nums"
              >
                {row.value}
              </span>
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

          <div
            id="pos-profit"
            className={
              "mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border px-3 py-2.5 font-semibold " +
              (profit !== null && profit < 0
                ? "border-destructive/30 bg-destructive/10 text-destructive"
                : "border-[#b99a55]/50 bg-[#343e23] text-[#f4d990] drop-shadow-[0_2px_4px_rgba(191,148,54,0.28)] dark:drop-shadow-none shadow-[0_2px_10px_rgba(191,148,54,0.28),inset_0_1px_4px_rgba(250,214,123,0.14)] dark:bg-[#2b351e] dark:text-[#f7dc99]")
            }
          >
            <span>
              {unknownCostLines ? "กำไรเฉพาะที่ทราบต้นทุน" : "กำไรโดยประมาณ"}
            </span>
            <span className="ml-auto text-lg font-bold tabular-nums">
              {profit === null ? "—" : formatTHB(profit)}
            </span>
          </div>
        </div>
        {unknownCostLines > 0 && (
          <Alert
            data-testid="pos-order-summary-Alert-1"
            id="pos-order-summary-Alert-1"
            className="pos-order-summary-Alert-1"
            variant="warning"
          >
            <RiAlertLine
              data-testid="pos-order-summary-RiAlertLine-1"
              id="pos-order-summary-RiAlertLine-1"
              className="h-4 w-4"
            />
            <AlertTitle
              data-testid="pos-order-summary-AlertTitle-1"
              id="pos-order-summary-AlertTitle-1"
              className="pos-order-summary-AlertTitle-1"
            >
              กำไรยังไม่ครบทุกบรรทัด
            </AlertTitle>
            <AlertDescription
              data-testid="pos-order-summary-AlertDescription-1"
              id="pos-order-summary-AlertDescription-1"
              className="pos-order-summary-AlertDescription-1"
            >
              มี {formatCount(unknownCostLines)} รายการที่ยังไม่ทราบต้นทุน
              กำไรด้านบนจึงนับเฉพาะรายการที่กรอกหรือมีต้นทุนจากสินค้าแล้ว
              กรอกช่องต้นทุนต่อหน่วยในรายการสินค้าเพื่อให้ตัวเลขครบ
            </AlertDescription>
          </Alert>
        )}

        {belowCost.length > 0 && (
          <Alert
            data-testid="pos-order-summary-Alert-3"
            id="pos-order-summary-Alert-3"
            className="pos-order-summary-Alert-3"
            variant="warning"
          >
            <RiAlertLine
              data-testid="pos-order-summary-RiAlertLine-2"
              id="pos-order-summary-RiAlertLine-2"
              className="h-4 w-4"
            />
            <AlertTitle
              data-testid="pos-order-summary-AlertTitle-3"
              id="pos-order-summary-AlertTitle-3"
              className="pos-order-summary-AlertTitle-3"
            >
              มีรายการที่ตั้งราคาต่ำกว่าต้นทุน
            </AlertTitle>
            <AlertDescription
              data-testid="pos-order-summary-AlertDescription-3"
              id="pos-order-summary-AlertDescription-3"
              className="pos-order-summary-AlertDescription-3"
            >
              <ul
                id="pos-order-summary-ul-1"
                data-testid="pos-order-summary-ul-1"
                className="list-inside list-disc space-y-1"
              >
                {belowCost.map((line) => (
                  <li
                    id={`pos-order-summary-li-1-${line.key}`}
                    className="pos-order-summary-li-1"
                    data-testid="pos-order-summary-li-1"
                    key={line.key}
                  >
                    {line.name}: ตั้งราคา {formatTHB(line.priceSatang)}{" "}
                    แต่ต้นทุน {formatTHB(line.costSatang)}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        {shippingActualSatang > shippingPaidSatang && (
          <p
            id="pos-order-summary-p-2"
            data-testid="pos-order-summary-p-2"
            className="text-xs text-muted-foreground"
          >
            ค่าส่งจริงสูงกว่าค่าส่งที่เก็บลูกค้า ต่างกัน{" "}
            {formatTHB(shippingActualSatang - shippingPaidSatang)}
          </p>
        )}
      </div>
    </div>
  );
}
