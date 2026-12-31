"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RiErrorWarningLine, RiBankCardLine, RiRefreshLine, RiCloseLine } from "@remixicon/react";

import { getDimensions } from "@/lib/api/dimensions";
import { uploadOrderAttachment } from "@/lib/api/attachments";
import { createOrder } from "@/lib/api/orders";
import {
  formatBahtInput,
  formatCount,
  formatTHB,
  toDateInput,
} from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type {
  CreateOrderInput,
  CreateOrderLineInput,
  CreateOrderResponse,
  Customer,
  CustomerListItem,
  Dimensions,
  ProductListItem,
} from "@/types/api";
import { CustomerCreateSheet } from "@/components/customers/customer-create-sheet";
import { FilterSelect } from "@/components/dashboard/filter-select";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { PageHeader } from "@/components/layout/page-header";
import { CreateProductSheet } from "@/components/products/product-create-sheet";
import { PosCustomerPicker } from "@/components/pos/customer-picker";
import { PosField } from "@/components/pos/pos-field";
import { PosOrderLines } from "@/components/pos/order-lines";
import {
  OrderPhotosPicker,
  type PendingOrderPhoto,
} from "@/components/pos/order-photos-picker";
import { PosOrderSummary } from "@/components/pos/order-summary";
import { PosPaymentSheet, type PaymentSubmit } from "@/components/pos/payment-dialog";
import { PosProductPicker } from "@/components/pos/product-picker";
import { DatePicker } from "@/components/ui/date-picker";
import {
  bahtOrZero,
  lineCostSatang,
  lineIsBelowCost,
  lineTotalSatang,
  lineUnitSatang,
} from "@/components/pos/pos-money";
import {
  isMissingReference,
  isOrderEndpointMissing,
  orderErrorMessage,
  orderFieldErrors,
} from "@/components/pos/pos-errors";
import type { PosLine } from "@/components/pos/pos-types";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const READ_ROLES = ["owner", "admin", "manager"];
const WRITE_ROLES = ["owner", "admin", "manager"];
const SHOP_NAME = process.env.NEXT_PUBLIC_SHOP_NAME ?? "RAKA GADGET";

function makeDraftRef(): string {
  const day = toDateInput(new Date()).replace(/-/g, "");
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `POS-${day}-${random}`;
}

function customerToListItem(customer: Customer): CustomerListItem {
  return {
    id: customer.id,
    slug: customer.slug,
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    gender_label: customer.gender_label,
    price_grade_code: customer.price_grade_code,
    price_grade_label: customer.price_grade_label,
    talk_grade_code: customer.talk_grade_code,
    talk_grade_label: customer.talk_grade_label,
    urgency_grade_code: customer.urgency_grade_code,
    urgency_grade_label: customer.urgency_grade_label,
    customer_type_label: customer.customer_type_label,
    preferred_channel_label: customer.preferred_channel_label,
    orders_count: customer.orders_count,
    revenue_satang: customer.revenue_satang,
    last_purchase_on: customer.last_purchase_on,
    flag: customer.flag,
    dispositions_count: customer.dispositions_count,
  };
}

export default function NewOrderPage() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && READ_ROLES.includes(role);
  const canWrite = !!role && WRITE_ROLES.includes(role);

  const lineKey = useRef(0);

  const [dimensions, setDimensions] = useState<Dimensions | null>(null);
  const [dimensionsError, setDimensionsError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [customer, setCustomer] = useState<CustomerListItem | null>(null);
  const [lines, setLines] = useState<PosLine[]>([]);
  const [saleDate, setSaleDate] = useState(toDateInput(new Date()));
  const [deliveryChannel, setDeliveryChannel] = useState("");
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<PendingOrderPhoto[]>([]);

  const [discount, setDiscount] = useState("0");
  const [shippingPaid, setShippingPaid] = useState("0");
  const [shippingActual, setShippingActual] = useState("0");
  const [fees, setFees] = useState("0");

  const [draftRef, setDraftRef] = useState(makeDraftRef);
  const [paymentOpen, setPaymentOpen] = useState(false);

  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<Error | null>(null);
  const [result, setResult] = useState<CreateOrderResponse | null>(null);

  useEffect(() => {
    if (!allowed) {
      return;
    }

    const controller = new AbortController();
    setDimensionsError(null);

    getDimensions(controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) {
          setDimensions(response);
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setDimensionsError(
            err instanceof Error
              ? err
              : new Error("ไม่สามารถโหลดตัวเลือกวิธีชำระเงินได้"),
          );
        }
      });

    return () => controller.abort();
  }, [allowed, reloadKey]);

  const itemsSubtotalSatang = useMemo(
    () =>
      lines.reduce((sum, line) => {
        const total = lineTotalSatang(line);
        return total === null ? sum : sum + total;
      }, 0),
    [lines],
  );

  const qtyTotal = useMemo(
    () => lines.reduce((sum, line) => sum + line.qty, 0),
    [lines],
  );

  const costSummary = useMemo(() => {
    let costSatang = 0;
    let revenueSatang = 0;
    let knownLines = 0;
    let unknownCostLines = 0;

    for (const line of lines) {
      const cost = lineCostSatang(line);
      const total = lineTotalSatang(line);
      if (cost === null) {
        unknownCostLines += 1;
        continue;
      }
      if (total === null) {
        continue;
      }
      knownLines += 1;
      costSatang += cost * line.qty;
      revenueSatang += total;
    }

    return {
      costSatang,
      profitSatang: knownLines > 0 ? revenueSatang - costSatang : null,
      unknownCostLines,
    };
  }, [lines]);

  const discountSatang = bahtOrZero(discount);
  const shippingPaidSatang = bahtOrZero(shippingPaid);
  const shippingActualSatang = bahtOrZero(shippingActual);
  const feesSatang = bahtOrZero(fees);

  // Mirrors orders.due_total_satang: bargained total + shipping collected.
  // Actual shipping and fees are shop costs, so they stay out of the amount the
  // customer owes and out of the default payment.
  const previewTotalSatang =
    itemsSubtotalSatang -
    (discountSatang ?? 0) +
    (shippingPaidSatang ?? 0);

  const belowCost = useMemo(
    () =>
      lines
        .filter((line) => lineIsBelowCost(line))
        .map((line) => ({
          key: line.key,
          name: line.product.name,
          priceSatang: lineUnitSatang(line) ?? 0,
          costSatang: lineCostSatang(line) ?? line.product.cost_satang,
        })),
    [lines],
  );

  const moneyInvalid =
    discountSatang === null ||
    shippingPaidSatang === null ||
    shippingActualSatang === null ||
    feesSatang === null;

  const linesInvalid = lines.some(
    (line) => lineUnitSatang(line) === null || line.qty < 1,
  );

  const canOpenPayment =
    canWrite && !!customer && lines.length > 0 && !saving;

  const deliveryChannelLabel =
    (dimensions?.delivery_channels ?? []).find(
      (channel) => channel.code === deliveryChannel,
    )?.label_th ?? "";

  const fieldErrors = orderFieldErrors(submitError);

  function handleAddProduct(product: ProductListItem) {
    setSubmitError(null);
    setLines((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      if (existing) {
        return current.map((line) =>
          line.key === existing.key ? { ...line, qty: line.qty + 1 } : line,
        );
      }
      lineKey.current += 1;
      return [
        ...current,
        {
          key: `${product.id}-${lineKey.current}`,
          product,
          qty: 1,
          priceBaht: formatBahtInput(product.price_satang),
          costBaht:
            product.cost_satang > 0
              ? formatBahtInput(product.cost_satang)
              : "",
          notes: "",
        },
      ];
    });
  }

  function handleLineChange(key: string, patch: Partial<PosLine>) {
    setSubmitError(null);
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  }

  function handleRemoveLine(key: string) {
    setSubmitError(null);
    setLines((current) => current.filter((line) => line.key !== key));
  }

  function resetDraft() {
    setCustomer(null);
    setLines([]);
    setSaleDate(toDateInput(new Date()));
    setDeliveryChannel("");
    setNotes("");
    setPhotos((current) => {
      current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      return [];
    });
    setDiscount("0");
    setShippingPaid("0");
    setShippingActual("0");
    setFees("0");
    setDraftRef(makeDraftRef());
    setPaymentOpen(false);
    setSubmitError(null);
    setResult(null);
  }

  function handleCancelOrder() {
    if (saving) {
      return;
    }
    const hasDraft =
      !!customer ||
      lines.length > 0 ||
      photos.length > 0 ||
      notes.trim() !== "" ||
      deliveryChannel !== "" ||
      discount !== "0" ||
      shippingPaid !== "0" ||
      shippingActual !== "0" ||
      fees !== "0";

    if (
      hasDraft &&
      !window.confirm(
        "ยกเลิกออเดอร์นี้? รายการสินค้า ลูกค้า และข้อมูลทั้งหมดที่กรอกจะถูกล้าง (ยังไม่ได้บันทึก)",
      )
    ) {
      return;
    }

    resetDraft();
  }

  function openPayment() {
    if (!canOpenPayment) {
      return;
    }
    setSubmitError(null);
    setResult(null);
    setPaymentOpen(true);
  }

  function handlePaymentOpenChange(next: boolean) {
    setPaymentOpen(next);
    if (!next && result) {
      resetDraft();
    }
  }

  async function handleSubmit(payment: PaymentSubmit) {
    setSubmitError(null);

    if (!customer) {
      setSubmitError(new Error("กรุณาเลือกลูกค้าก่อนบันทึกออเดอร์"));
      return;
    }
    if (lines.length === 0) {
      setSubmitError(new Error("ต้องมีรายการสินค้าอย่างน้อย 1 รายการ"));
      return;
    }
    if (linesInvalid) {
      setSubmitError(new Error("มีรายการที่จำนวนหรือราคาไม่ถูกต้อง"));
      return;
    }
    if (moneyInvalid) {
      setSubmitError(
        new Error("ส่วนลด ค่าส่ง หรือค่าธรรมเนียมไม่ใช่ตัวเลขที่ถูกต้อง"),
      );
      return;
    }
    if (payment.amountSatang < 0) {
      setSubmitError(new Error("ยอดรับชำระไม่ใช่ตัวเลขที่ถูกต้อง"));
      return;
    }

    const items: CreateOrderLineInput[] = lines.map((line) => {
      const unit = lineUnitSatang(line);
      const cost = lineCostSatang(line);
      const item: CreateOrderLineInput = {
        product_id: line.product.id,
        qty: line.qty,
        notes: line.notes.trim() === "" ? null : line.notes.trim(),
      };
      if (unit !== null) {
        item.unit_price_satang = unit;
      }
      if (line.costBaht.trim() !== "" && cost !== null) {
        item.unit_cost_satang = cost;
      }
      return item;
    });

    const input: CreateOrderInput = {
      customer_id: customer.id,
      sale_date: saleDate,
      items,
      discount_satang: discountSatang ?? 0,
      shipping_paid_satang: shippingPaidSatang ?? 0,
      shipping_actual_satang: shippingActualSatang ?? 0,
      fees_satang: feesSatang ?? 0,
      notes: notes.trim() === "" ? null : notes.trim(),
      delivery_channel_code: deliveryChannel === "" ? null : deliveryChannel,
      payment_method_code: payment.methodCode === "" ? null : payment.methodCode,
      payment:
        payment.amountSatang > 0
          ? {
              amount_satang: payment.amountSatang,
              reference:
                payment.reference === "" ? null : payment.reference,
            }
          : null,
    };

    setSaving(true);
    try {
      const response = await createOrder(input);
      if (photos.length > 0) {
        const orderRef = response.order.order.order_no || response.order.order.id;
        for (const photo of photos) {
          try {
            await uploadOrderAttachment(orderRef, photo.blob, photo.filename, "evidence");
          } catch {
            // Do not fail the already-created order if an optional photo upload fails.
          }
        }
      }
      setResult(response);
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error ? err : new Error("บันทึกออเดอร์ไม่สำเร็จ"),
      );
    } finally {
      setSaving(false);
    }
  }

  if (!allowed) {
    return (
      <div id="orders-new-div-1" data-testid="orders-new-div-1" className="space-y-4">
        <PageHeader
          title="สร้างออเดอร์ (POS)"
          description="คีย์ขายหน้าร้าน เลือกสินค้า ลูกค้า และบันทึกการชำระเงิน"
        />
        <NoAccess
          title="ไม่มีสิทธิ์ใช้หน้าขายหน้าร้าน"
          description="หน้าขายหน้าร้านเปิดให้ owner, admin, manager และ viewer สำหรับค้นหาข้อมูลลูกค้าและสินค้า"
        />
      </div>
    );
  }

  const header = (
    <PageHeader
      title="สร้างออเดอร์ (POS)"
      description="คีย์ขายหน้าร้าน: เลือกลูกค้า เพิ่มสินค้า ตั้งราคา และบันทึกการชำระเงิน"
      actions={
        <div id="orders-new-header-actions" data-testid="orders-new-header-actions" className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <Button
            variant="outline"
            size="sm"
            className="w-full sm:w-auto"
            onClick={handleCancelOrder}
            disabled={saving}
          >
            <RiCloseLine data-icon="inline-start" className="h-4 w-4" />
            ยกเลิก
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => setReloadKey((value) => value + 1)}
            disabled={saving}
          >
            <RiRefreshLine data-icon="inline-start" className="h-4 w-4" />
            โหลดตัวเลือกใหม่
          </Button>
        </div>
      }
    />
  );

  const restErrors = Object.entries(fieldErrors.rest).filter(
    ([field]) => !field.startsWith("items."),
  );

  return (
    <div id="orders-new-div-3" data-testid="orders-new-div-3" className="flex flex-col gap-4 pb-24 xl:pb-0">
      {header}

      {dimensionsError && (
        <LoadError
          error={dimensionsError}
          notReadyPath="/api/v1/dimensions"
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      )}

      {!canWrite && (
        <Alert data-testid="orders-new-Alert-1" id="orders-new-Alert-1" className="orders-new-Alert-1" variant="warning">
          <RiErrorWarningLine data-testid="orders-new-RiErrorWarningLine-1" id="orders-new-RiErrorWarningLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="orders-new-AlertTitle-1" id="orders-new-AlertTitle-1" className="orders-new-AlertTitle-1">บัญชีนี้ดูข้อมูลได้แต่บันทึกออเดอร์ไม่ได้</AlertTitle>
          <AlertDescription data-testid="orders-new-AlertDescription-1" id="orders-new-AlertDescription-1" className="orders-new-AlertDescription-1">
            การสร้างออเดอร์เปิดให้ owner, admin และ manager เท่านั้น
            คุณยังค้นหาลูกค้าและสินค้าเพื่อดูข้อมูลได้ตามปกติ
          </AlertDescription>
        </Alert>
      )}

      {submitError && !paymentOpen && (
        <Alert data-testid="orders-new-Alert-2" id="orders-new-Alert-2" className="orders-new-Alert-2"
          variant={
            isMissingReference(submitError) || isOrderEndpointMissing(submitError)
              ? "warning"
              : "destructive"
          }
        >
          <RiErrorWarningLine data-testid="orders-new-RiErrorWarningLine-2" id="orders-new-RiErrorWarningLine-2" className="h-4 w-4" />
          <AlertTitle data-testid="orders-new-AlertTitle-2" id="orders-new-AlertTitle-2" className="orders-new-AlertTitle-2">
            {isMissingReference(submitError)
              ? "ข้อมูลอ้างอิงไม่พบ"
              : isOrderEndpointMissing(submitError)
                ? "Endpoint ยังไม่พร้อม"
                : "บันทึกออเดอร์ไม่สำเร็จ"}
          </AlertTitle>
          <AlertDescription data-testid="orders-new-AlertDescription-2" id="orders-new-AlertDescription-2" className="space-y-2">
            <p id="orders-new-p-1" className="orders-new-p-1" data-testid="orders-new-p-1">{orderErrorMessage(submitError, "บันทึกออเดอร์ไม่สำเร็จ")}</p>
            {restErrors.length > 0 && (
              <ul id="orders-new-ul-1" data-testid="orders-new-ul-1" className="list-inside list-disc space-y-1 text-xs">
                {restErrors.map(([field, message]) => (
                  <li id={`orders-new-li-1-${field}`} className="orders-new-li-1" data-testid="orders-new-li-1" key={field}>
                    {field}: {message}
                  </li>
                ))}
              </ul>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div id="orders-new-div-4" data-testid="orders-new-div-4" className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div id="orders-new-div-5" data-testid="orders-new-div-5" className="flex flex-col gap-4">
          <Card data-testid="orders-new-Card-1" id="orders-new-Card-1" className="orders-new-Card-1">
            <CardHeader data-testid="orders-new-CardHeader-1" id="orders-new-CardHeader-1" className="orders-new-CardHeader-1">
              <div id="orders-new-div-6" data-testid="orders-new-div-6" className="flex flex-wrap items-center gap-2">
                <CardTitle data-testid="orders-new-CardTitle-1" id="orders-new-CardTitle-1" className="orders-new-CardTitle-1">ลูกค้า</CardTitle>
                <Badge data-testid="orders-new-Badge-1" id="orders-new-Badge-1" className="orders-new-Badge-1" variant="secondary">จำเป็น</Badge>
              </div>
              <CardDescription data-testid="orders-new-CardDescription-1" id="orders-new-CardDescription-1" className="orders-new-CardDescription-1">
                ออเดอร์ทุกใบต้องมีเจ้าของ เพราะประวัติการขายต้องอ้างอิงลูกค้าได้
              </CardDescription>
            </CardHeader>
            <CardContent data-testid="orders-new-CardContent-1" id="orders-new-CardContent-1" className="orders-new-CardContent-1">
              <PosCustomerPicker
                value={customer}
                onChange={(next) => {
                  setSubmitError(null);
                  setCustomer(next);
                }}
                disabled={saving}
                action={
                  <CustomerCreateSheet
                    desktopCentered
                    dimensions={dimensions}
                    disabled={!canWrite || saving}
                    onCreated={(created) => {
                      setSubmitError(null);
                      setCustomer(customerToListItem(created));
                    }}
                  />
                }
              />
            </CardContent>
          </Card>

          <Card data-testid="orders-new-Card-2" id="orders-new-Card-2" className="orders-new-Card-2">
            <CardHeader data-testid="orders-new-CardHeader-2" id="orders-new-CardHeader-2" className="orders-new-CardHeader-2">
              <CardTitle data-testid="orders-new-CardTitle-2" id="orders-new-CardTitle-2" className="orders-new-CardTitle-2">รายละเอียดออเดอร์</CardTitle>
              <CardDescription data-testid="orders-new-CardDescription-2" id="orders-new-CardDescription-2" className="orders-new-CardDescription-2">
                วันที่ขายใช้กำหนดรอบเลขออเดอร์ของวันนั้น
              </CardDescription>
            </CardHeader>
            <CardContent data-testid="orders-new-CardContent-2" id="orders-new-CardContent-2" className="space-y-3">
              <div id="orders-new-div-7" data-testid="orders-new-div-7" className="grid gap-3 sm:grid-cols-2">
                <PosField
                  label="วันที่ขาย"
                  htmlFor="pos-sale-date"
                  hint="เลือกจากปฏิทิน"
                  error={fieldErrors.rest.sale_date}
                >
                  <DatePicker
                    id="pos-sale-date"
                    data-testid="orders-new-Input-1"
                    aria-label="วันที่ขาย"
                    className="orders-new-Input-1 h-11 border-0 bg-muted dark:border dark:border-border dark:bg-background/90"
                    value={saleDate}
                    disabled={saving}
                    onChange={setSaleDate}
                  />
                </PosField>

                <PosField
                  label="ช่องทางส่ง"
                  htmlFor="pos-delivery-channel"
                  hint="ไม่บังคับ"
                  error={fieldErrors.rest.delivery_channel_code}
                >
                  <FilterSelect
                    id="pos-delivery-channel"
                    value={deliveryChannel}
                    onChange={setDeliveryChannel}
                    placeholder="ไม่ระบุช่องทาง"
                    disabled={saving || !dimensions}
                    options={(dimensions?.delivery_channels ?? []).map(
                      (channel) => ({
                        value: channel.code,
                        label: channel.label_th,
                      }),
                    )}
                    className="h-11 w-full"
                  />
                </PosField>
              </div>

              <PosField
                label="หมายเหตุ"
                htmlFor="pos-notes"
                hint="ไม่บังคับ เช่น เงื่อนไขพิเศษที่ตกลงกับลูกค้า"
                error={fieldErrors.rest.notes}
              >
                <Input data-testid="orders-new-Input-2" className="orders-new-Input-2 h-11 border-0 bg-muted dark:border dark:border-border dark:bg-background/90"
                  id="pos-notes"
                  value={notes}
                  disabled={saving}
                  maxLength={500}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </PosField>
            </CardContent>
          </Card>

          <Card data-testid="orders-new-Card-3" id="orders-new-Card-3" className="orders-new-Card-3">
            <CardHeader data-testid="orders-new-CardHeader-3" id="orders-new-CardHeader-3" className="orders-new-CardHeader-3">
              <div id="orders-new-div-8" data-testid="orders-new-div-8" className="flex flex-wrap items-center gap-2">
                <CardTitle data-testid="orders-new-CardTitle-3" id="orders-new-CardTitle-3" className="orders-new-CardTitle-3">รายการสินค้า</CardTitle>
                {lines.length > 0 && (
                  <Badge data-testid="orders-new-Badge-2" id="orders-new-Badge-2" className="orders-new-Badge-2" variant="outline">
                    {formatCount(lines.length)} รายการ ·{" "}
                    {formatCount(qtyTotal)} ชิ้น
                  </Badge>
                )}
              </div>
              <CardDescription data-testid="orders-new-CardDescription-3" id="orders-new-CardDescription-3" className="orders-new-CardDescription-3">
                ค้นหาสินค้าที่เปิดขาย ปรับจำนวน ราคา และต้นทุนต่อหน่วยได้
              </CardDescription>
            </CardHeader>
            <CardContent data-testid="orders-new-CardContent-3" id="orders-new-CardContent-3" className="space-y-4">
              <PosProductPicker
                onAdd={handleAddProduct}
                disabled={saving}
                action={
                  <CreateProductSheet
                    desktopCentered
                    disabled={!canWrite || saving}
                    onCreated={(product) => handleAddProduct(product)}
                  />
                }
              />

              <PosOrderLines
                lines={lines}
                rowErrors={fieldErrors.rows}
                onChange={handleLineChange}
                onRemove={handleRemoveLine}
              />
            </CardContent>
          </Card>

          <Card data-testid="orders-new-photos-card" id="orders-new-photos-card">
            <CardHeader>
              <CardTitle className="text-base">รูปภาพ / หลักฐาน (ไม่บังคับ)</CardTitle>
              <CardDescription>
                ถ่ายรูปจากกล้องหรือเลือกจากเครื่อง — รูปจะถูกบีบเป็น WebP ≤ 100 KB และอัปโหลดตอนบันทึกออเดอร์เสร็จสิ้น
              </CardDescription>
            </CardHeader>
            <CardContent>
              <OrderPhotosPicker
                photos={photos}
                onChange={setPhotos}
                disabled={saving}
              />
            </CardContent>
          </Card>
        </div>

        <div id="orders-new-div-9" data-testid="orders-new-div-9" className="flex flex-col gap-4">
          <Card data-testid="orders-new-Card-4" id="orders-new-Card-4" className="orders-new-Card-4">
            <CardHeader data-testid="orders-new-CardHeader-4" id="orders-new-CardHeader-4" className="orders-new-CardHeader-4">
              <CardTitle data-testid="orders-new-CardTitle-4" id="orders-new-CardTitle-4" className="orders-new-CardTitle-4">สรุปยอด</CardTitle>
              <CardDescription data-testid="orders-new-CardDescription-4" id="orders-new-CardDescription-4" className="orders-new-CardDescription-4">
                กรอกส่วนลดและค่าส่งเป็นบาท ระบบจะแปลงเป็นสตางค์ตอนบันทึก
              </CardDescription>
            </CardHeader>
            <CardContent data-testid="orders-new-CardContent-4" id="orders-new-CardContent-4" className="orders-new-CardContent-4">
              <PosOrderSummary
                itemsSubtotalSatang={itemsSubtotalSatang}
                costSatang={costSummary.costSatang}
                profitSatang={costSummary.profitSatang}
                unknownCostLines={costSummary.unknownCostLines}
                discountBaht={discount}
                onDiscountChange={setDiscount}
                shippingPaidBaht={shippingPaid}
                onShippingPaidChange={setShippingPaid}
                shippingActualBaht={shippingActual}
                onShippingActualChange={setShippingActual}
                feesBaht={fees}
                onFeesChange={setFees}
                totalSatang={previewTotalSatang}
                qtyTotal={qtyTotal}
                linesCount={lines.length}
                belowCost={belowCost}
                fieldErrors={fieldErrors.rest}
                disabled={saving}
              />
            </CardContent>
          </Card>

          <Card data-testid="orders-new-Card-5" id="orders-new-Card-5" className="orders-new-Card-5">
            <CardHeader data-testid="orders-new-CardHeader-5" id="orders-new-CardHeader-5" className="orders-new-CardHeader-5">
              <div id="orders-new-div-10" data-testid="orders-new-div-10" className="flex flex-wrap items-center gap-2">
                <CardTitle data-testid="orders-new-CardTitle-5" id="orders-new-CardTitle-5" className="orders-new-CardTitle-5">ชำระเงิน</CardTitle>
                <Badge data-testid="orders-new-Badge-3" id="orders-new-Badge-3" className="orders-new-Badge-3" variant="outline">
                  {customer && lines.length > 0 ? "พร้อมชำระ" : "รอข้อมูล"}
                </Badge>
              </div>
              <CardDescription data-testid="orders-new-CardDescription-5" id="orders-new-CardDescription-5" className="orders-new-CardDescription-5">
                เปิดหน้าต่างชำระเงินเพื่อสแกน PromptPay บันทึกรูปสลิป
                และบันทึกออเดอร์ในครั้งเดียว
              </CardDescription>
            </CardHeader>
            <CardContent data-testid="orders-new-CardContent-5" id="orders-new-CardContent-5" className="space-y-3">
              <div id="orders-new-div-11" data-testid="orders-new-div-11" className="space-y-1 rounded-lg border bg-muted/30 p-3 text-sm">
                <div id="orders-new-div-12" data-testid="orders-new-div-12" className="flex items-center justify-between gap-3">
                  <span id="orders-new-span-1" data-testid="orders-new-span-1" className="text-muted-foreground">ยอดที่ต้องชำระ</span>
                  <span id="orders-new-span-2" data-testid="orders-new-span-2" className="text-lg font-semibold tabular-nums">
                    {formatTHB(previewTotalSatang)}
                  </span>
                </div>
                <p id="orders-new-p-2" data-testid="orders-new-p-2" className="text-xs text-muted-foreground">
                  {customer ? `ลูกค้า: ${customer.name}` : "ยังไม่เลือกลูกค้า"} ·{" "}
                  {formatCount(lines.length)} รายการ
                </p>
              </div>

              <Button data-testid="orders-new-Button-1" id="orders-new-Button-1"
                className="w-full"
                onClick={openPayment}
                disabled={!canOpenPayment}
                title={
                  !canWrite
                    ? "การบันทึกออเดอร์เปิดให้ owner, admin และ manager เท่านั้น"
                    : !customer
                      ? "เลือกลูกค้าก่อน"
                      : lines.length === 0
                        ? "เพิ่มสินค้าอย่างน้อย 1 รายการก่อน"
                        : undefined
                }
              >
                <RiBankCardLine data-testid="orders-new-RiBankCardLine-1" id="orders-new-RiBankCardLine-1" className="h-4 w-4" />
                ชำระเงิน
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Mobile sticky payment bar */}
      <div
        id="orders-new-mobile-pay-bar"
        data-testid="orders-new-mobile-pay-bar"
        className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 xl:hidden"
      >
        <div id="orders-new-mobile-pay-inner" data-testid="orders-new-mobile-pay-inner" className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div id="orders-new-mobile-pay-meta" data-testid="orders-new-mobile-pay-meta" className="min-w-0">
            <p data-testid="orders-new-p-1" id="orders-new-p-1" className="text-xs text-muted-foreground">
              {customer ? customer.name : "ยังไม่เลือกลูกค้า"} · {formatCount(lines.length)} รายการ
            </p>
            <p data-testid="orders-new-p-2" id="orders-new-p-2" className="text-base font-semibold tabular-nums leading-tight">
              {formatTHB(previewTotalSatang)}
            </p>
          </div>
          <Button
            id="orders-new-mobile-pay-button"
            data-testid="orders-new-mobile-pay-button"
            className="shrink-0"
            onClick={openPayment}
            disabled={!canOpenPayment}
          >
            <RiBankCardLine data-testid="orders-new-RiBankCardLine-1" id="orders-new-RiBankCardLine-1" data-icon="inline-start" className="h-4 w-4" />
            ชำระเงิน
          </Button>
        </div>
      </div>

      <PosPaymentSheet
        desktopCentered
        open={paymentOpen}
        onOpenChange={handlePaymentOpenChange}
        totalSatang={previewTotalSatang}
        draftRef={draftRef}
        shopName={SHOP_NAME}
        saleDate={saleDate}
        deliveryChannelLabel={deliveryChannelLabel}
        methods={dimensions?.payment_methods ?? []}
        initialMethodCode=""
        initialReference=""
        saving={saving}
        submitError={submitError}
        fieldErrors={fieldErrors.rest}
        result={result}
        onSubmit={handleSubmit}
        onNewOrder={resetDraft}
      />
    </div>
  );
}