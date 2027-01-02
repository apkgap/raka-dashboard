"use client";

import { useEffect, useMemo, useState } from "react";

import { getCustomers } from "@/lib/api/customers";
import { getDimensions } from "@/lib/api/dimensions";
import {
  orderStatusValues,
  updateOrder,
  type UpdateOrderInput,
} from "@/lib/api/orders";
import { formatTHB } from "@/lib/format";
import type {
  CustomerListItem,
  Dimensions,
  OrderDetailResponse,
  OrderStatus,
} from "@/types/api";
import {
  orderStatusLabels,
  paymentStatusLabels,
} from "@/components/dashboard/order-status";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { DatePicker, DateTimePicker } from "@/components/ui/date-picker";
import { EntitySheet } from "@/components/ui/entity-sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type EditableItem = {
  id: number;
  name: string;
  sku: string | null;
  qty: string;
  unitPriceBaht: string;
  unitCostBaht: string;
};

function satangToBahtInput(satang: number | null | undefined): string {
  if (satang === null || satang === undefined) return "0";
  const baht = satang / 100;
  return Number.isInteger(baht) ? String(baht) : baht.toFixed(2);
}

function parseBahtToSatang(raw: string): number {
  const num = Number(raw.replace(/,/g, "").trim());
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

export function OrderEditSheet({
  open,
  onOpenChange,
  detail,
  canSeeMargin,
  onUpdated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  detail: OrderDetailResponse;
  canSeeMargin: boolean;
  onUpdated: (next: OrderDetailResponse) => void;
}) {
  const [status, setStatus] = useState<OrderStatus>(detail.order.status);
  const [paymentStatus, setPaymentStatus] = useState<
    "unpaid" | "partial" | "paid" | "refunded"
  >(detail.order.payment_status);
  const [paidBaht, setPaidBaht] = useState<string>(
    satangToBahtInput(detail.order.paid_satang),
  );
  const [customerId, setCustomerId] = useState<number>(detail.order.customer_id);
  const [customerLabel, setCustomerLabel] = useState<string>(detail.order.customer_name);
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerOptions, setCustomerOptions] = useState<CustomerListItem[]>([]);
  const [dimensions, setDimensions] = useState<Dimensions | null>(null);
  const [saleDate, setSaleDate] = useState<string>(
    detail.order.sale_date ?? `${detail.order.sale_day}T12:00`,
  );
  const [deliveryChannelCode, setDeliveryChannelCode] = useState<string>(
    detail.order.delivery_channel_code ?? "",
  );
  const [paymentMethodCode, setPaymentMethodCode] = useState<string>(
    detail.order.payment_method_code ?? "",
  );
  const [shippingAddress, setShippingAddress] = useState<string>(
    detail.order.shipping_address ?? "",
  );
  const [isPersonal, setIsPersonal] = useState<boolean>(
    Boolean(detail.order.is_personal),
  );
  const [isInstallment, setIsInstallment] = useState<boolean>(
    Boolean(detail.order.is_installment),
  );
  const [installmentValue, setInstallmentValue] = useState<string>(
    String(detail.order.installment_interval_value ?? 1),
  );
  const [installmentUnit, setInstallmentUnit] = useState<
    "day" | "week" | "month"
  >(detail.order.installment_interval_unit ?? "week");
  const [installmentCount, setInstallmentCount] = useState<string>(
    String(detail.order.installment_count ?? 1),
  );
  const [installmentDueDate, setInstallmentDueDate] = useState<string>(
    detail.order.installment_due_date ?? "",
  );
  const [bargainedBaht, setBargainedBaht] = useState(
    satangToBahtInput(detail.order.revenue_satang),
  );
  const [shippingPaidBaht, setShippingPaidBaht] = useState(
    satangToBahtInput(detail.order.shipping_paid_satang),
  );
  const [shippingActualBaht, setShippingActualBaht] = useState(
    satangToBahtInput(detail.order.shipping_actual_satang),
  );
  const [feesBaht, setFeesBaht] = useState(
    satangToBahtInput(detail.order.fees_satang),
  );
  const [trackingNo, setTrackingNo] = useState(detail.order.tracking_no ?? "");
  const [notes, setNotes] = useState(detail.order.notes ?? "");
  const [items, setItems] = useState<EditableItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStatus(detail.order.status);
    setPaymentStatus(detail.order.payment_status);
    setPaidBaht(satangToBahtInput(detail.order.paid_satang));
    setCustomerId(detail.order.customer_id);
    setCustomerLabel(detail.order.customer_name);
    setCustomerQuery("");
    setCustomerOptions([]);
    setSaleDate(detail.order.sale_date ?? `${detail.order.sale_day}T12:00`);
    setDeliveryChannelCode(detail.order.delivery_channel_code ?? "");
    setPaymentMethodCode(detail.order.payment_method_code ?? "");
    setShippingAddress(detail.order.shipping_address ?? "");
    setIsPersonal(Boolean(detail.order.is_personal));
    setIsInstallment(Boolean(detail.order.is_installment));
    setInstallmentValue(String(detail.order.installment_interval_value ?? 1));
    setInstallmentUnit(detail.order.installment_interval_unit ?? "week");
    setInstallmentCount(String(detail.order.installment_count ?? 1));
    setInstallmentDueDate(detail.order.installment_due_date ?? "");
    setBargainedBaht(satangToBahtInput(detail.order.revenue_satang));
    void getDimensions().then(setDimensions).catch(() => {});
    setShippingPaidBaht(satangToBahtInput(detail.order.shipping_paid_satang));
    setShippingActualBaht(
      satangToBahtInput(detail.order.shipping_actual_satang),
    );
    setFeesBaht(satangToBahtInput(detail.order.fees_satang));
    setTrackingNo(detail.order.tracking_no ?? "");
    setNotes(detail.order.notes ?? "");
    setItems(
      detail.items.map((item) => ({
        id: item.id,
        name: item.name,
        sku: item.sku,
        qty: String(item.qty),
        unitPriceBaht: satangToBahtInput(item.unit_price_satang),
        unitCostBaht: satangToBahtInput(item.unit_cost_satang),
      })),
    );
    setError(null);
  }, [open, detail]);

  useEffect(() => {
    if (!open) return;
    const q = customerQuery.trim();
    if (!q) {
      setCustomerOptions([]);
      return;
    }
    const timer = setTimeout(() => {
      void getCustomers({ query: q, page: 1, limit: 8 })
        .then((res) => setCustomerOptions(res.items))
        .catch(() => setCustomerOptions([]));
    }, 200);
    return () => clearTimeout(timer);
  }, [open, customerQuery]);

  const preview = useMemo(() => {
    let itemsSubtotal = 0;
    let itemsCost = 0;
    for (const item of items) {
      const qty = Math.max(1, Math.floor(Number(item.qty) || 1));
      itemsSubtotal += qty * parseBahtToSatang(item.unitPriceBaht);
      itemsCost += qty * parseBahtToSatang(item.unitCostBaht);
    }
    const bargained = parseBahtToSatang(bargainedBaht);
    const shipPaid = parseBahtToSatang(shippingPaidBaht);
    const shipActual = parseBahtToSatang(shippingActualBaht);
    const fees = parseBahtToSatang(feesBaht);
    const profit = bargained + shipPaid - itemsCost - shipActual - fees;
    return { itemsSubtotal, itemsCost, bargained, profit };
  }, [items, bargainedBaht, shippingPaidBaht, shippingActualBaht, feesBaht]);

  function updateItemField(
    index: number,
    field: "qty" | "unitPriceBaht" | "unitCostBaht",
    value: string,
  ) {
    setItems((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }

  async function handleSave() {
    setSaving(true);
    setError(null);

    try {
      const intervalVal = Math.max(1, Math.floor(Number(installmentValue) || 1));
      const countVal = Math.max(1, Math.floor(Number(installmentCount) || 1));
      const payload: UpdateOrderInput = {
        customer_id: customerId,
        sale_date: saleDate,
        delivery_channel_code: deliveryChannelCode,
        payment_method_code: paymentMethodCode,
        shipping_address: shippingAddress,
        is_personal: isPersonal,
        is_installment: isInstallment,
        installment_interval_value: isInstallment ? intervalVal : null,
        installment_interval_unit: isInstallment ? installmentUnit : null,
        installment_count: isInstallment ? countVal : null,
        installment_due_date: isInstallment ? (installmentDueDate || null) : null,
        status,
        payment_status: paymentStatus,
        paid_total_satang: parseBahtToSatang(paidBaht),
        bargained_total_satang: parseBahtToSatang(bargainedBaht),
        shipping_paid_satang: parseBahtToSatang(shippingPaidBaht),
        shipping_actual_satang: parseBahtToSatang(shippingActualBaht),
        fees_satang: parseBahtToSatang(feesBaht),
        tracking_no: trackingNo,
        notes,
        items: items.map((item) => ({
          id: item.id,
          qty: Math.max(1, Math.floor(Number(item.qty) || 1)),
          unit_price_satang: parseBahtToSatang(item.unitPriceBaht),
          unit_cost_satang: parseBahtToSatang(item.unitCostBaht),
        })),
      };

      const updated = await updateOrder(detail.order.order_no, payload);
      onUpdated(updated);
      onOpenChange(false);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "ไม่สามารถบันทึกการแก้ไขออเดอร์ได้",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <EntitySheet
      open={open}
      onOpenChange={onOpenChange}
      title={`แก้ไขออเดอร์ ${detail.order.order_no}`}
      description="ปรับราคาสินค้า ต้นทุน ค่าส่ง สถานะ และเลขพัสดุ ระบบจะคำนวณกำไรใหม่ให้อัตโนมัติ"
      size="lg"
      desktopCentered
      busy={saving}
      footer={{
        cancelLabel: "ยกเลิก",
        primary: {
          label: "บันทึกการแก้ไข",
          busyLabel: "กำลังบันทึก...",
          onClick: () => {
            void handleSave();
          },
        },
      }}
    >
      <form
        id="orders-edit-sheet-form-1"
        data-testid="orders-edit-sheet-form-1"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSave();
        }}
        className="space-y-5"
      >
        {error && (
          <Alert className="orders-edit-sheet-Alert-1"
            id="orders-edit-sheet-Alert-1"
            data-testid="orders-edit-sheet-Alert-1"
            variant="destructive"
          >
            <AlertTitle className="orders-edit-sheet-AlertTitle-1"
              id="orders-edit-sheet-AlertTitle-1"
              data-testid="orders-edit-sheet-AlertTitle-1"
            >
              บันทึกไม่สำเร็จ
            </AlertTitle>
            <AlertDescription className="orders-edit-sheet-AlertDescription-1"
              id="orders-edit-sheet-AlertDescription-1"
              data-testid="orders-edit-sheet-AlertDescription-1"
            >
              {error}
            </AlertDescription>
          </Alert>
        )}

        <div
          id="orders-edit-sheet-div-1"
          data-testid="orders-edit-sheet-div-1"
          className="space-y-2.5"
        >
          <div
            id="orders-edit-sheet-div-2"
            data-testid="orders-edit-sheet-div-2"
            className="flex items-center justify-between gap-2"
          >
            <Label
              id="orders-edit-sheet-Label-1"
              data-testid="orders-edit-sheet-Label-1"
              className="text-sm font-semibold"
            >
              รายการสินค้า ({items.length})
            </Label>
            <span
              id="orders-edit-sheet-span-1"
              data-testid="orders-edit-sheet-span-1"
              className="text-xs text-muted-foreground tabular-nums"
            >
              รวมสินค้า {formatTHB(preview.itemsSubtotal)}
              {canSeeMargin ? ` · ต้นทุนรวม ${formatTHB(preview.itemsCost)}` : ""}
            </span>
          </div>

          <div
            id="orders-edit-sheet-div-3"
            data-testid="orders-edit-sheet-div-3"
            className="space-y-2.5"
          >
            {items.map((item, idx) => (
              <div
                id={`orders-edit-sheet-div-4-${item.id}`}
                data-testid="orders-edit-sheet-div-4"
                key={item.id}
                className="space-y-2 rounded-lg border border-border/80 bg-muted/30 p-3 dark:border-border dark:bg-card"
              >
                <p
                  id={`orders-edit-sheet-p-1-${item.id}`}
                  data-testid="orders-edit-sheet-p-1"
                  className="truncate text-sm font-medium"
                >
                  {item.name}
                </p>
                <div
                  id={`orders-edit-sheet-div-5-${item.id}`}
                  data-testid="orders-edit-sheet-div-5"
                  className={
                    canSeeMargin
                      ? "grid grid-cols-[68px_1fr_1fr] items-end gap-2 sm:grid-cols-3"
                      : "grid grid-cols-[76px_1fr] items-end gap-2 sm:grid-cols-2"
                  }
                >
                  <div
                    id={`orders-edit-sheet-div-6-${item.id}`}
                    data-testid="orders-edit-sheet-div-6"
                    className="space-y-1"
                  >
                    <Label
                      id={`orders-edit-sheet-Label-2-${item.id}`}
                      data-testid="orders-edit-sheet-Label-2"
                      htmlFor={`item-qty-${item.id}`}
                      className="text-xs text-muted-foreground"
                    >
                      จำนวน
                    </Label>
                    <Input
                      id={`item-qty-${item.id}`}
                      data-testid="orders-edit-sheet-Input-1"
                      type="number"
                      min={1}
                      step={1}
                      value={item.qty}
                      onChange={(e) =>
                        updateItemField(idx, "qty", e.target.value)
                      }
                      className="h-9 tabular-nums"
                    />
                  </div>
                  <div
                    id={`orders-edit-sheet-div-7-${item.id}`}
                    data-testid="orders-edit-sheet-div-7"
                    className="space-y-1"
                  >
                    <Label
                      id={`orders-edit-sheet-Label-3-${item.id}`}
                      data-testid="orders-edit-sheet-Label-3"
                      htmlFor={`item-price-${item.id}`}
                      className="whitespace-nowrap text-xs text-muted-foreground"
                    >
                      <span className="sm:hidden">ราคาขาย</span>
                      <span className="hidden sm:inline">ราคาขาย/หน่วย (บาท)</span>
                    </Label>
                    <Input
                      id={`item-price-${item.id}`}
                      data-testid="orders-edit-sheet-Input-2"
                      type="number"
                      min={0}
                      step="0.01"
                      value={item.unitPriceBaht}
                      onChange={(e) =>
                        updateItemField(idx, "unitPriceBaht", e.target.value)
                      }
                      className="h-9 tabular-nums"
                    />
                  </div>
                  {canSeeMargin && (
                    <div
                      id={`orders-edit-sheet-div-8-${item.id}`}
                      data-testid="orders-edit-sheet-div-8"
                      className="space-y-1"
                    >
                      <Label
                        id={`orders-edit-sheet-Label-4-${item.id}`}
                        data-testid="orders-edit-sheet-Label-4"
                        htmlFor={`item-cost-${item.id}`}
                        className="whitespace-nowrap text-xs text-muted-foreground"
                      >
                        <span className="sm:hidden">ต้นทุน</span>
                        <span className="hidden sm:inline">ต้นทุน/หน่วย (บาท)</span>
                      </Label>
                      <Input
                        id={`item-cost-${item.id}`}
                        data-testid="orders-edit-sheet-Input-3"
                        type="number"
                        min={0}
                        step="0.01"
                        value={item.unitCostBaht}
                        onChange={(e) =>
                          updateItemField(idx, "unitCostBaht", e.target.value)
                        }
                        className="h-9 tabular-nums"
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div
          id="orders-edit-sheet-div-9"
          data-testid="orders-edit-sheet-div-9"
          className="grid grid-cols-2 items-end gap-3"
        >
          <div
            id="orders-edit-sheet-div-10"
            data-testid="orders-edit-sheet-div-10"
            className="space-y-1.5"
          >
            <div
              id="orders-edit-sheet-div-11"
              data-testid="orders-edit-sheet-div-11"
              className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5"
            >
              <Label className="orders-edit-sheet-Label-5 whitespace-nowrap"
                id="orders-edit-sheet-Label-5"
                data-testid="orders-edit-sheet-Label-5"
                htmlFor="order-bargained"
              >
                ยอดขายจริง (บาท)
              </Label>
              <button
                id="orders-edit-sheet-button-1"
                data-testid="orders-edit-sheet-button-1"
                type="button"
                onClick={() =>
                  setBargainedBaht(satangToBahtInput(preview.itemsSubtotal))
                }
                className="whitespace-nowrap text-[11px] text-primary underline-offset-4 hover:underline"
              >
                ใช้ยอดรวม
              </button>
            </div>
            <Input
              id="order-bargained"
              data-testid="orders-edit-sheet-Input-4"
              type="number"
              min={0}
              step="0.01"
              value={bargainedBaht}
              onChange={(e) => setBargainedBaht(e.target.value)}
              className="tabular-nums"
            />
          </div>

          <div
            id="orders-edit-sheet-div-12"
            data-testid="orders-edit-sheet-div-12"
            className="space-y-1.5"
          >
            <Label className="orders-edit-sheet-Label-6"
              id="orders-edit-sheet-Label-6"
              data-testid="orders-edit-sheet-Label-6"
              htmlFor="order-status"
            >
              สถานะออเดอร์
            </Label>
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as OrderStatus)}
            >
              <SelectTrigger className="orders-edit-sheet-SelectTrigger-1"
                id="order-status"
                data-testid="orders-edit-sheet-SelectTrigger-1"
              >
                <SelectValue className="orders-edit-sheet-SelectValue-1"
                  id="orders-edit-sheet-SelectValue-1"
                  data-testid="orders-edit-sheet-SelectValue-1"
                />
              </SelectTrigger>
              <SelectContent className="orders-edit-sheet-SelectContent-1"
                id="orders-edit-sheet-SelectContent-1"
                data-testid="orders-edit-sheet-SelectContent-1"
              >
                {orderStatusValues.map((value) => (
                  <SelectItem className="orders-edit-sheet-SelectItem-1"
                    id={`orders-edit-sheet-SelectItem-1-${value}`}
                    data-testid="orders-edit-sheet-SelectItem-1"
                    key={value}
                    value={value}
                  >
                    {orderStatusLabels[value] ?? value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div
            id="orders-edit-sheet-div-13"
            data-testid="orders-edit-sheet-div-13"
            className="space-y-1.5"
          >
            <Label className="orders-edit-sheet-Label-7"
              id="orders-edit-sheet-Label-7"
              data-testid="orders-edit-sheet-Label-7"
              htmlFor="order-ship-paid"
            >
              ค่าส่งที่เก็บลูกค้า (บาท)
            </Label>
            <Input
              id="order-ship-paid"
              data-testid="orders-edit-sheet-Input-5"
              type="number"
              min={0}
              step="0.01"
              value={shippingPaidBaht}
              onChange={(e) => setShippingPaidBaht(e.target.value)}
              className="tabular-nums"
            />
          </div>

          <div
            id="orders-edit-sheet-div-14"
            data-testid="orders-edit-sheet-div-14"
            className="space-y-1.5"
          >
            <Label className="orders-edit-sheet-Label-8"
              id="orders-edit-sheet-Label-8"
              data-testid="orders-edit-sheet-Label-8"
              htmlFor="order-ship-actual"
            >
              ค่าส่งจริงที่ร้านจ่าย (บาท)
            </Label>
            <Input
              id="order-ship-actual"
              data-testid="orders-edit-sheet-Input-6"
              type="number"
              min={0}
              step="0.01"
              value={shippingActualBaht}
              onChange={(e) => setShippingActualBaht(e.target.value)}
              className="tabular-nums"
            />
          </div>

          <div
            id="orders-edit-sheet-div-15"
            data-testid="orders-edit-sheet-div-15"
            className="space-y-1.5"
          >
            <Label className="orders-edit-sheet-Label-9"
              id="orders-edit-sheet-Label-9"
              data-testid="orders-edit-sheet-Label-9"
              htmlFor="order-fees"
            >
              ค่าธรรมเนียม (บาท)
            </Label>
            <Input
              id="order-fees"
              data-testid="orders-edit-sheet-Input-7"
              type="number"
              min={0}
              step="0.01"
              value={feesBaht}
              onChange={(e) => setFeesBaht(e.target.value)}
              className="tabular-nums"
            />
          </div>

          <div
            id="orders-edit-sheet-div-16"
            data-testid="orders-edit-sheet-div-16"
            className="space-y-1.5"
          >
            <Label className="orders-edit-sheet-Label-10"
              id="orders-edit-sheet-Label-10"
              data-testid="orders-edit-sheet-Label-10"
              htmlFor="order-tracking"
            >
              เลขพัสดุ
            </Label>
            <Input className="orders-edit-sheet-Input-8"
              id="order-tracking"
              data-testid="orders-edit-sheet-Input-8"
              value={trackingNo}
              onChange={(e) => setTrackingNo(e.target.value)}
              placeholder="เช่น TH0123456789"
            />
          </div>
        </div>

        <div
          id="orders-edit-sheet-meta-section"
          data-testid="orders-edit-sheet-meta-section"
          className="space-y-3 rounded-lg border border-border/80 bg-muted/30 p-3 dark:border-border dark:bg-card"
        >
          <div id="orders-edit-sheet-customer-wrap" data-testid="orders-edit-sheet-customer-wrap" className="space-y-1.5">
            <Label className="orders-edit-sheet-customer-label" id="orders-edit-sheet-customer-label" data-testid="orders-edit-sheet-customer-label" htmlFor="order-customer-search">
              ลูกค้าเจ้าของออเดอร์ (ปัจจุบัน: {customerLabel})
            </Label>
            <Input className="orders-edit-sheet-customer-input"
              id="order-customer-search"
              data-testid="orders-edit-sheet-customer-input"
              value={customerQuery}
              onChange={(e) => setCustomerQuery(e.target.value)}
              placeholder="พิมพ์ชื่อลูกค้าเพื่อย้ายเจ้าของออเดอร์..."
            />
            {customerOptions.length > 0 && (
              <div id="orders-edit-sheet-customer-list" data-testid="orders-edit-sheet-customer-list" className="max-h-40 overflow-y-auto rounded-md border border-border bg-popover p-1">
                {customerOptions.map((c) => (
                  <button
                    key={c.id}
                    id={`orders-edit-sheet-customer-opt-${c.id}`}
                    data-testid="orders-edit-sheet-customer-opt"
                    type="button"
                    onClick={() => {
                      setCustomerId(c.id);
                      setCustomerLabel(c.name);
                      setCustomerQuery("");
                      setCustomerOptions([]);
                    }}
                    className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs hover:bg-muted"
                  >
                    <span id={`orders-edit-sheet-customer-opt-name-${c.id}`} data-testid="orders-edit-sheet-customer-opt-name" className="font-medium">{c.name}</span>
                    <span id={`orders-edit-sheet-customer-opt-meta-${c.id}`} data-testid="orders-edit-sheet-customer-opt-meta" className="text-muted-foreground">{c.phone ?? c.slug}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div id="orders-edit-sheet-meta-grid" data-testid="orders-edit-sheet-meta-grid" className="grid gap-3 sm:grid-cols-3">
            <div id="orders-edit-sheet-saledate-wrap" data-testid="orders-edit-sheet-saledate-wrap" className="space-y-1.5">
              <Label className="orders-edit-sheet-saledate-label" id="orders-edit-sheet-saledate-label" data-testid="orders-edit-sheet-saledate-label" htmlFor="order-sale-date">
                วันที่ขาย / เวลา
              </Label>
              <DateTimePicker
                id="order-sale-date"
                data-testid="orders-edit-sheet-saledate-input"
                aria-label="วันที่ขาย / เวลา"
                className="orders-edit-sheet-saledate-input"
                value={saleDate}
                onChange={setSaleDate}
              />
            </div>

            <div id="orders-edit-sheet-channel-wrap" data-testid="orders-edit-sheet-channel-wrap" className="space-y-1.5">
              <Label className="orders-edit-sheet-channel-label" id="orders-edit-sheet-channel-label" data-testid="orders-edit-sheet-channel-label" htmlFor="order-delivery-channel">
                ประเภท / ช่องทางส่ง
              </Label>
              <Select
                value={deliveryChannelCode || "__none__"}
                onValueChange={(v) => setDeliveryChannelCode(v === "__none__" ? "" : v)}
              >
                <SelectTrigger className="orders-edit-sheet-channel-trigger" id="order-delivery-channel" data-testid="orders-edit-sheet-channel-trigger">
                  <SelectValue className="orders-edit-sheet-channel-val" id="orders-edit-sheet-channel-val" data-testid="orders-edit-sheet-channel-val" placeholder="ไม่ระบุ" />
                </SelectTrigger>
                <SelectContent className="orders-edit-sheet-channel-content" id="orders-edit-sheet-channel-content" data-testid="orders-edit-sheet-channel-content">
                  <SelectItem className="orders-edit-sheet-channel-none" id="orders-edit-sheet-channel-none" data-testid="orders-edit-sheet-channel-none" value="__none__">ไม่ระบุ</SelectItem>
                  {(dimensions?.delivery_channels ?? []).map((ch) => (
                    <SelectItem className="orders-edit-sheet-channel-item"
                      key={ch.code}
                      id={`orders-edit-sheet-channel-item-${ch.code}`}
                      data-testid="orders-edit-sheet-channel-item"
                      value={ch.code}
                    >
                      {ch.label_th}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div id="orders-edit-sheet-paymethod-wrap" data-testid="orders-edit-sheet-paymethod-wrap" className="space-y-1.5">
              <Label className="orders-edit-sheet-paymethod-label" id="orders-edit-sheet-paymethod-label" data-testid="orders-edit-sheet-paymethod-label" htmlFor="order-payment-method">
                ช่องทาง / รูปแบบชำระ
              </Label>
              <Select
                value={paymentMethodCode || "__none__"}
                onValueChange={(v) => setPaymentMethodCode(v === "__none__" ? "" : v)}
              >
                <SelectTrigger className="orders-edit-sheet-paymethod-trigger" id="order-payment-method" data-testid="orders-edit-sheet-paymethod-trigger">
                  <SelectValue className="orders-edit-sheet-paymethod-val" id="orders-edit-sheet-paymethod-val" data-testid="orders-edit-sheet-paymethod-val" placeholder="ไม่ระบุ" />
                </SelectTrigger>
                <SelectContent className="orders-edit-sheet-paymethod-content" id="orders-edit-sheet-paymethod-content" data-testid="orders-edit-sheet-paymethod-content">
                  <SelectItem className="orders-edit-sheet-paymethod-none" id="orders-edit-sheet-paymethod-none" data-testid="orders-edit-sheet-paymethod-none" value="__none__">ไม่ระบุ</SelectItem>
                  {(dimensions?.payment_methods ?? []).map((pm) => (
                    <SelectItem className="orders-edit-sheet-paymethod-item"
                      key={pm.code}
                      id={`orders-edit-sheet-paymethod-item-${pm.code}`}
                      data-testid="orders-edit-sheet-paymethod-item"
                      value={pm.code}
                    >
                      {pm.label_th}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div id="orders-edit-sheet-paystatus-grid" data-testid="orders-edit-sheet-paystatus-grid" className="grid grid-cols-2 items-end gap-3">
            <div id="orders-edit-sheet-paystatus-wrap" data-testid="orders-edit-sheet-paystatus-wrap" className="space-y-1.5">
              <Label className="orders-edit-sheet-paystatus-label" id="orders-edit-sheet-paystatus-label" data-testid="orders-edit-sheet-paystatus-label" htmlFor="order-payment-status">
                สถานะการชำระ (มัดจำ / ผ่อน / ครบ)
              </Label>
              <Select
                value={paymentStatus}
                onValueChange={(v) => {
                  const next = v as "unpaid" | "partial" | "paid" | "refunded";
                  setPaymentStatus(next);
                  if (next === "paid") {
                    const total = parseBahtToSatang(bargainedBaht) + parseBahtToSatang(shippingPaidBaht);
                    setPaidBaht(satangToBahtInput(total));
                  } else if (next === "unpaid") {
                    setPaidBaht("0");
                  }
                }}
              >
                <SelectTrigger className="orders-edit-sheet-paystatus-trigger" id="order-payment-status" data-testid="orders-edit-sheet-paystatus-trigger">
                  <SelectValue className="orders-edit-sheet-paystatus-val" id="orders-edit-sheet-paystatus-val" data-testid="orders-edit-sheet-paystatus-val" />
                </SelectTrigger>
                <SelectContent className="orders-edit-sheet-paystatus-content" id="orders-edit-sheet-paystatus-content" data-testid="orders-edit-sheet-paystatus-content">
                  {(["unpaid", "partial", "paid", "refunded"] as const).map((ps) => (
                    <SelectItem className="orders-edit-sheet-paystatus-item"
                      key={ps}
                      id={`orders-edit-sheet-paystatus-item-${ps}`}
                      data-testid="orders-edit-sheet-paystatus-item"
                      value={ps}
                    >
                      {paymentStatusLabels[ps]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div id="orders-edit-sheet-paid-wrap" data-testid="orders-edit-sheet-paid-wrap" className="space-y-1.5">
              <Label className="orders-edit-sheet-paid-label" id="orders-edit-sheet-paid-label" data-testid="orders-edit-sheet-paid-label" htmlFor="order-paid-baht">
                ยอดที่รับชำระแล้ว (บาท)
              </Label>
              <Input
                id="order-paid-baht"
                data-testid="orders-edit-sheet-paid-input"
                type="number"
                min={0}
                step="0.01"
                value={paidBaht}
                onChange={(e) => setPaidBaht(e.target.value)}
                className="tabular-nums"
              />
            </div>
          </div>

          <div id="orders-edit-sheet-personal-wrap" className="rounded-md border border-border/80 bg-background/60 p-3">
            <label id="orders-edit-sheet-personal-lbl" className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input
                id="order-is-personal"
                type="checkbox"
                checked={isPersonal}
                onChange={(e) => setIsPersonal(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span id="orders-edit-sheet-personal-txt">ไม่เกี่ยวกับบัญชีร้าน (บัญชีส่วนตัว)</span>
            </label>
          </div>

          <div id="orders-edit-sheet-installment-wrap" data-testid="orders-edit-sheet-installment-wrap" className="space-y-3 rounded-md border border-border/80 bg-background/60 p-3">
            <label id="orders-edit-sheet-installment-toggle-lbl" data-testid="orders-edit-sheet-installment-toggle-lbl" className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input
                id="order-is-installment"
                data-testid="orders-edit-sheet-installment-checkbox"
                type="checkbox"
                checked={isInstallment}
                onChange={(e) => setIsInstallment(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span className="orders-edit-sheet-installment-toggle-txt" id="orders-edit-sheet-installment-toggle-txt" data-testid="orders-edit-sheet-installment-toggle-txt">ผ่อนชำระ (แยกจากช่องทางชำระ)</span>
            </label>

            {isInstallment && (
              <div id="orders-edit-sheet-installment-fields" data-testid="orders-edit-sheet-installment-fields" className="space-y-3 border-t border-border/60 pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-muted-foreground">เลือกเร็ว:</span>
                  {[
                    { label: "3 วัน", val: "3", unit: "day" as const, days: 3 },
                    { label: "1 อาทิตย์ (7 วัน)", val: "1", unit: "week" as const, days: 7 },
                    { label: "14 วัน", val: "2", unit: "week" as const, days: 14 },
                    { label: "1 เดือน", val: "1", unit: "month" as const, days: 30 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setInstallmentValue(preset.val);
                        setInstallmentUnit(preset.unit);
                        setInstallmentCount("1");
                        const baseStr = (saleDate || detail.order.sale_day).slice(0, 10);
                        const d = new Date(`${baseStr}T00:00:00`);
                        if (!Number.isNaN(d.getTime())) {
                          if (preset.unit === "month") d.setMonth(d.getMonth() + 1);
                          else d.setDate(d.getDate() + preset.days);
                          const yyyy = d.getFullYear();
                          const mm = String(d.getMonth() + 1).padStart(2, "0");
                          const dd = String(d.getDate()).padStart(2, "0");
                          setInstallmentDueDate(`${yyyy}-${mm}-${dd}`);
                        }
                      }}
                      className="rounded-md border border-border bg-card px-2 py-1 text-[11px] font-light text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div id="orders-edit-sheet-installment-grid" data-testid="orders-edit-sheet-installment-grid" className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4">
                  <div id="orders-edit-sheet-inst-val-wrap" data-testid="orders-edit-sheet-inst-val-wrap" className="space-y-1.5">
                    <Label className="orders-edit-sheet-inst-val-lbl" id="orders-edit-sheet-inst-val-lbl" data-testid="orders-edit-sheet-inst-val-lbl" htmlFor="order-inst-value">
                      ระยะเวลา
                    </Label>
                    <Input
                      id="order-inst-value"
                      data-testid="orders-edit-sheet-inst-val-input"
                      type="number"
                      min={1}
                      step={1}
                      value={installmentValue}
                      onChange={(e) => setInstallmentValue(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                  <div id="orders-edit-sheet-inst-unit-wrap" data-testid="orders-edit-sheet-inst-unit-wrap" className="space-y-1.5">
                    <Label className="orders-edit-sheet-inst-unit-lbl" id="orders-edit-sheet-inst-unit-lbl" data-testid="orders-edit-sheet-inst-unit-lbl" htmlFor="order-inst-unit">
                      หน่วย
                    </Label>
                    <Select
                      value={installmentUnit}
                      onValueChange={(v) => setInstallmentUnit(v as "day" | "week" | "month")}
                    >
                      <SelectTrigger className="orders-edit-sheet-inst-unit-trigger" id="order-inst-unit" data-testid="orders-edit-sheet-inst-unit-trigger">
                        <SelectValue className="orders-edit-sheet-inst-unit-val" id="orders-edit-sheet-inst-unit-val" data-testid="orders-edit-sheet-inst-unit-val" />
                      </SelectTrigger>
                      <SelectContent className="orders-edit-sheet-inst-unit-content" id="orders-edit-sheet-inst-unit-content" data-testid="orders-edit-sheet-inst-unit-content">
                        <SelectItem className="orders-edit-sheet-inst-unit-day" id="orders-edit-sheet-inst-unit-day" data-testid="orders-edit-sheet-inst-unit-day" value="day">วัน</SelectItem>
                        <SelectItem className="orders-edit-sheet-inst-unit-week" id="orders-edit-sheet-inst-unit-week" data-testid="orders-edit-sheet-inst-unit-week" value="week">อาทิตย์</SelectItem>
                        <SelectItem className="orders-edit-sheet-inst-unit-month" id="orders-edit-sheet-inst-unit-month" data-testid="orders-edit-sheet-inst-unit-month" value="month">เดือน</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div id="orders-edit-sheet-inst-cnt-wrap" data-testid="orders-edit-sheet-inst-cnt-wrap" className="space-y-1.5">
                    <Label className="orders-edit-sheet-inst-cnt-lbl" id="orders-edit-sheet-inst-cnt-lbl" data-testid="orders-edit-sheet-inst-cnt-lbl" htmlFor="order-inst-count">
                      จำนวนงวด
                    </Label>
                    <Input
                      id="order-inst-count"
                      data-testid="orders-edit-sheet-inst-cnt-input"
                      type="number"
                      min={1}
                      step={1}
                      value={installmentCount}
                      onChange={(e) => setInstallmentCount(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                  <div id="orders-edit-sheet-inst-due-wrap" data-testid="orders-edit-sheet-inst-due-wrap" className="space-y-1.5">
                    <Label className="orders-edit-sheet-inst-due-lbl" id="orders-edit-sheet-inst-due-lbl" data-testid="orders-edit-sheet-inst-due-lbl" htmlFor="order-inst-due">
                      ครบกำหนดชำระ
                    </Label>
                    <DatePicker
                      id="order-inst-due"
                      data-testid="orders-edit-sheet-inst-due-input"
                      aria-label="ครบกำหนดชำระ"
                      className="orders-edit-sheet-inst-due-input"
                      clearable
                      value={installmentDueDate}
                      onChange={setInstallmentDueDate}
                    />
                  </div>
                </div>

                {(() => {
                  const total = parseBahtToSatang(bargainedBaht) + parseBahtToSatang(shippingPaidBaht);
                  const paid = parseBahtToSatang(paidBaht);
                  const due = Math.max(0, total - paid);
                  const cnt = Math.max(1, Math.floor(Number(installmentCount) || 1));
                  const unitLabel =
                    installmentUnit === "day"
                      ? "วัน"
                      : installmentUnit === "week"
                        ? "อาทิตย์"
                        : "เดือน";
                  return (
                    <div id="orders-edit-sheet-inst-summary" data-testid="orders-edit-sheet-inst-summary" className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="orders-edit-sheet-inst-summary-text" id="orders-edit-sheet-inst-summary-text" data-testid="orders-edit-sheet-inst-summary-text">
                        ผ่อน {Math.max(1, Math.floor(Number(installmentValue) || 1))} {unitLabel} · {cnt} งวด · ยอดค้าง {formatTHB(due)} (เฉลี่ยงวดละ {formatTHB(Math.round(due / cnt))})
                      </span>
                      <button
                        id="orders-edit-sheet-inst-auto-due"
                        data-testid="orders-edit-sheet-inst-auto-due"
                        type="button"
                        onClick={() => {
                          const baseStr = (saleDate || detail.order.sale_day).slice(0, 10);
                          const d = new Date(`${baseStr}T00:00:00`);
                          if (Number.isNaN(d.getTime())) return;
                          const step = Math.max(1, Math.floor(Number(installmentValue) || 1));
                          if (installmentUnit === "day") d.setDate(d.getDate() + step * cnt);
                          else if (installmentUnit === "week") d.setDate(d.getDate() + step * 7 * cnt);
                          else d.setMonth(d.getMonth() + step * cnt);
                          const yyyy = d.getFullYear();
                          const mm = String(d.getMonth() + 1).padStart(2, "0");
                          const dd = String(d.getDate()).padStart(2, "0");
                          setInstallmentDueDate(`${yyyy}-${mm}-${dd}`);
                        }}
                        className="font-medium text-foreground underline underline-offset-4 hover:opacity-80"
                      >
                        คำนวณวันอัตโนมัติ
                      </button>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          <div id="orders-edit-sheet-address-wrap" data-testid="orders-edit-sheet-address-wrap" className="space-y-1.5">
            <Label className="orders-edit-sheet-address-label" id="orders-edit-sheet-address-label" data-testid="orders-edit-sheet-address-label" htmlFor="order-shipping-address">
              ที่อยู่จัดส่ง / สถานที่นัดรับ
            </Label>
            <textarea
              id="order-shipping-address"
              data-testid="orders-edit-sheet-address-textarea"
              rows={2}
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
              placeholder="เช่น บ้านเลขที่ ซอย ถนน เขต/อำเภอ จังหวัด รหัสไปรษณีย์ หรือจุดนัดรับ"
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>
        </div>

        <div
          id="orders-edit-sheet-div-17"
          data-testid="orders-edit-sheet-div-17"
          className="space-y-1.5"
        >
          <Label className="orders-edit-sheet-Label-11"
            id="orders-edit-sheet-Label-11"
            data-testid="orders-edit-sheet-Label-11"
            htmlFor="order-notes"
          >
            หมายเหตุ
          </Label>
          <Input className="orders-edit-sheet-Input-9"
            id="order-notes"
            data-testid="orders-edit-sheet-Input-9"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="หมายเหตุเพิ่มเติมของออเดอร์"
          />
        </div>

        {canSeeMargin && (
          <div
            id="orders-edit-sheet-div-18"
            data-testid="orders-edit-sheet-div-18"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#284231]/35 bg-[#284231]/10 px-3.5 py-2.5 text-sm dark:border-[#3A5243]/70 dark:bg-[#223027]/60"
          >
            <span
              id="orders-edit-sheet-span-2"
              data-testid="orders-edit-sheet-span-2"
              className="text-muted-foreground"
            >
              กำไรสุทธิโดยประมาณหลังบันทึก
            </span>
            <span
              id="orders-edit-sheet-span-3"
              data-testid="orders-edit-sheet-span-3"
              className="font-semibold tabular-nums text-[#284231] dark:text-[#8FB098]"
            >
              {formatTHB(preview.profit)}
            </span>
          </div>
        )}
      </form>
    </EntitySheet>
  );
}
