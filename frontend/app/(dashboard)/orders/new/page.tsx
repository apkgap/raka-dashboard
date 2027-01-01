"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PosPaymentBlock } from "@/components/pos/payment-block";
import * as Dialog from "@radix-ui/react-dialog";
import {
  RiBox3Line,
  RiArrowRightLine,
  RiArrowLeftLine,
  RiUserLine,
  RiArrowUpSLine,
  RiArrowDownSLine,
  RiErrorWarningLine,
  RiBankCardLine,
  RiRefreshLine,
  RiCloseLine,
} from "@remixicon/react";

import { getDimensions } from "@/lib/api/dimensions";
import { uploadOrderAttachment } from "@/lib/api/attachments";
import { createOrder } from "@/lib/api/orders";
import {
  formatBahtInput,
  parseBahtInput,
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
import { SkuLabelScanner } from "@/components/products/sku-label-scanner";
import { PosCustomerPicker } from "@/components/pos/customer-picker";
import { PosField } from "@/components/pos/pos-field";
import { PosOrderLines } from "@/components/pos/order-lines";
import {
  OrderPhotosPicker,
  type PendingOrderPhoto,
} from "@/components/pos/order-photos-picker";
import { PosOrderSummary } from "@/components/pos/order-summary";
import {
  PosPaymentSheet,
  type PaymentSubmit,
} from "@/components/pos/payment-dialog";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [methodCode, setMethodCode] = useState("");
  const [amountInput, setAmountInput] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [failedPhotos, setFailedPhotos] = useState(0);
  const submitting = useRef(false);
  const router = useRouter();
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1280px)");
    function sync() {
      setDesktop(query.matches);
      if (query.matches) setSummaryOpen(false);
    }
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  const [paymentOpen, setPaymentOpen] = useState(false);

  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<Error | null>(null);
  const [result, setResult] = useState<CreateOrderResponse | null>(null);

  useEffect(() => {
    if (!result) return;
    const orderNo = result.order.order.order_no;
    const timer = window.setTimeout(
      () => {
        try {
          sessionStorage.setItem("pos-receipt:" + orderNo, String(Date.now()));
        } catch {
          /* Receipt remains available on the order. */
        }
        router.replace("/orders/" + encodeURIComponent(orderNo));
      },
      failedPhotos ? 3200 : 1400,
    );
    return () => window.clearTimeout(timer);
  }, [result, router, failedPhotos]);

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
    itemsSubtotalSatang - (discountSatang ?? 0) + (shippingPaidSatang ?? 0);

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
    feesSatang === null ||
    discountSatang > itemsSubtotalSatang ||
    Math.min(
      discountSatang,
      shippingPaidSatang,
      shippingActualSatang,
      feesSatang,
    ) < 0;

  const linesInvalid = lines.some(
    (line) =>
      (lineUnitSatang(line) ?? -1) < 0 ||
      (line.costBaht.trim() !== "" && (lineCostSatang(line) ?? -1) < 0) ||
      line.qty < 1,
  );

  const amountSatang =
    amountInput === null ? previewTotalSatang : parseBahtInput(amountInput);
  const amountInvalid = amountSatang === null || amountSatang < 0;
  const canOpenPayment =
    canWrite &&
    !!customer &&
    lines.length > 0 &&
    !saving &&
    !moneyInvalid &&
    !linesInvalid;

  const deliveryChannelLabel =
    (dimensions?.delivery_channels ?? []).find(
      (channel) => channel.code === deliveryChannel,
    )?.label_th ?? "";

  const fieldErrors = orderFieldErrors(submitError);

  function handleAddProduct(product: ProductListItem) {
    setSubmitError(null);
    const key = `${product.id}-${++lineKey.current}`;
    setLines((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      if (existing) {
        return current.map((line) =>
          line.key === existing.key ? { ...line, qty: line.qty + 1 } : line,
        );
      }

      return [
        ...current,
        {
          key,
          product,
          qty: 1,
          priceBaht: formatBahtInput(product.price_satang),
          costBaht:
            product.cost_satang > 0 ? formatBahtInput(product.cost_satang) : "",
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
    setStep(1);
    setMethodCode("");
    setAmountInput(null);
    setReference("");
    setFailedPhotos(0);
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
    if (!canOpenPayment || result) {
      return;
    }
    setSubmitError(null);
    setResult(null);
    setSummaryOpen(false);
    setPaymentOpen(true);
  }

  function handlePaymentOpenChange(next: boolean) {
    setPaymentOpen(next);
    if (!next && Object.keys(fieldErrors.rows).length) changeStep(1);
    else if (
      !next &&
      (fieldErrors.rest.sale_date ||
        fieldErrors.rest.delivery_channel_code ||
        fieldErrors.rest.notes)
    )
      changeStep(2);
  }

  async function handleSubmit(payment: PaymentSubmit) {
    if (submitting.current || result) return;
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
      payment_method_code:
        payment.methodCode === "" ? null : payment.methodCode,
      payment:
        payment.amountSatang > 0
          ? {
              amount_satang: payment.amountSatang,
              reference: payment.reference === "" ? null : payment.reference,
            }
          : null,
    };

    submitting.current = true;
    setSaving(true);
    try {
      const response = await createOrder(input);
      let failures = 0;
      if (photos.length > 0) {
        const orderRef =
          response.order.order.order_no || response.order.order.id;
        for (const photo of photos) {
          try {
            await uploadOrderAttachment(
              orderRef,
              photo.blob,
              photo.filename,
              "evidence",
            );
          } catch {
            failures++;
          }
        }
      }
      setFailedPhotos(failures);
      setPaymentOpen(false);
      setResult(response);
      photos.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
    } catch (err: unknown) {
      submitting.current = false;
      setSubmitError(
        err instanceof Error ? err : new Error("บันทึกออเดอร์ไม่สำเร็จ"),
      );
    } finally {
      setSaving(false);
    }
  }

  if (!allowed) {
    return (
      <div
        id="orders-new-div-1"
        data-testid="orders-new-div-1"
        className="space-y-4"
      >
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

  const actions = (
    <div
      id="orders-new-header-actions"
      data-testid="orders-new-header-actions"
      className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto"
    >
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
  );

  const canContinue =
    !!customer && lines.length > 0 && !linesInvalid && !saving;
  function changeStep(next: 1 | 2) {
    setSummaryOpen(false);
    setStep(next);
    window.scrollTo({ top: 0, behavior: "instant" });
    document.getElementById("pos-step-" + next)?.focus({ preventScroll: true });
  }
  const canAdvance = step === 1 ? canContinue : canOpenPayment;
  function advance() {
    if (!canAdvance) return;
    if (step === 2) openPayment();
    else changeStep(2);
  }
  const checkout = (
    <>
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        <PosOrderSummary
          itemsSubtotalSatang={itemsSubtotalSatang}
          costSatang={costSummary.costSatang}
          profitSatang={costSummary.profitSatang}
          unknownCostLines={costSummary.unknownCostLines}
          discountBaht={discount}
          onDiscountChange={(value) => {
            setSubmitError(null);
            setDiscount(value);
          }}
          shippingPaidBaht={shippingPaid}
          onShippingPaidChange={(value) => {
            setSubmitError(null);
            setShippingPaid(value);
          }}
          shippingActualBaht={shippingActual}
          onShippingActualChange={(value) => {
            setSubmitError(null);
            setShippingActual(value);
          }}
          feesBaht={fees}
          onFeesChange={(value) => {
            setSubmitError(null);
            setFees(value);
          }}
          totalSatang={previewTotalSatang}
          qtyTotal={qtyTotal}
          linesCount={lines.length}
          belowCost={belowCost}
          fieldErrors={fieldErrors.rest}
          disabled={saving}
        />
      </div>
      <div className="shrink-0 border-t p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {(!customer || !lines.length || linesInvalid) && (
          <p className="mb-2 text-center text-xs text-muted-foreground">
            {!customer
              ? "เลือกลูกค้าก่อนชำระเงิน"
              : !lines.length
                ? "เพิ่มสินค้าเพื่อเริ่มขาย"
                : "ตรวจสอบราคาและต้นทุนสินค้า"}
          </p>
        )}
        <div className="flex gap-2">
          {step !== 1 && (
            <Button
              variant="outline"
              className="h-12"
              onClick={() => changeStep(1)}
              disabled={saving}
            >
              <RiArrowLeftLine className="size-4" />
              ย้อนกลับ
            </Button>
          )}
          <Button
            id={step === 2 ? "orders-new-Button-1" : "pos-next"}
            className="h-12 flex-1 bg-[#1f3826] text-base text-[#f0e3c2] hover:bg-[#294a33]"
            onClick={advance}
            disabled={!canAdvance}
          >
            {step === 2 ? (
              <>
                <RiBankCardLine className="size-4" />
                ชำระเงิน
              </>
            ) : (
              <>
                ถัดไป · รายละเอียดออเดอร์
                <RiArrowRightLine className="size-4" />
              </>
            )}
          </Button>
        </div>
      </div>
    </>
  );
  const restErrors = Object.entries(fieldErrors.rest).filter(
    ([field]) => !field.startsWith("items."),
  );

  return (
    <div
      id="orders-new-div-3"
      data-testid="orders-new-div-3"
      className="flex min-w-0 flex-col gap-3 pb-32 xl:pb-0"
    >
      <div className="flex items-center justify-between gap-3">
        <nav
          aria-label="ขั้นตอนสร้างออเดอร์"
          className="flex w-full items-center gap-1 rounded-xl border bg-card p-1 xl:w-auto"
        >
          {(["ลูกค้าและสินค้า", "รายละเอียดและหลักฐาน"] as const).map(
            (label, i) => {
              const number = i === 0 ? 1 : 2;
              return (
                <button
                  key={label}
                  type="button"
                  id={"pos-step-" + number}
                  aria-current={step === number ? "step" : undefined}
                  aria-controls={"pos-panel-" + number}
                  disabled={saving || (number === 2 && !canContinue)}
                  onClick={() => changeStep(number)}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg px-1 py-2 text-xs font-medium text-muted-foreground sm:gap-2 sm:px-3 sm:text-sm xl:flex-none transition-colors hover:bg-muted focus-visible:outline-ring disabled:opacity-60 aria-[current=step]:bg-primary aria-[current=step]:text-primary-foreground"
                >
                  <span className="grid size-5 place-items-center rounded-full border border-current text-xs">
                    {number}
                  </span>
                  <span className="hidden sm:inline">{label}</span>
                  <span className="sm:hidden">
                    {["รายการ", "รายละเอียด"][i]}
                  </span>
                </button>
              );
            },
          )}
        </nav>
        {desktop && actions}
      </div>

      {dimensionsError && (
        <LoadError
          error={dimensionsError}
          notReadyPath="/api/v1/dimensions"
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      )}

      {!canWrite && (
        <Alert
          data-testid="orders-new-Alert-1"
          id="orders-new-Alert-1"
          className="orders-new-Alert-1"
          variant="warning"
        >
          <RiErrorWarningLine
            data-testid="orders-new-RiErrorWarningLine-1"
            id="orders-new-RiErrorWarningLine-1"
            className="h-4 w-4"
          />
          <AlertTitle
            data-testid="orders-new-AlertTitle-1"
            id="orders-new-AlertTitle-1"
            className="orders-new-AlertTitle-1"
          >
            บัญชีนี้ดูข้อมูลได้แต่บันทึกออเดอร์ไม่ได้
          </AlertTitle>
          <AlertDescription
            data-testid="orders-new-AlertDescription-1"
            id="orders-new-AlertDescription-1"
            className="orders-new-AlertDescription-1"
          >
            การสร้างออเดอร์เปิดให้ owner, admin และ manager เท่านั้น
            คุณยังค้นหาลูกค้าและสินค้าเพื่อดูข้อมูลได้ตามปกติ
          </AlertDescription>
        </Alert>
      )}

      {submitError && !paymentOpen && (
        <Alert
          data-testid="orders-new-Alert-2"
          id="orders-new-Alert-2"
          className="orders-new-Alert-2"
          variant={
            isMissingReference(submitError) ||
            isOrderEndpointMissing(submitError)
              ? "warning"
              : "destructive"
          }
        >
          <RiErrorWarningLine
            data-testid="orders-new-RiErrorWarningLine-2"
            id="orders-new-RiErrorWarningLine-2"
            className="h-4 w-4"
          />
          <AlertTitle
            data-testid="orders-new-AlertTitle-2"
            id="orders-new-AlertTitle-2"
            className="orders-new-AlertTitle-2"
          >
            {isMissingReference(submitError)
              ? "ข้อมูลอ้างอิงไม่พบ"
              : isOrderEndpointMissing(submitError)
                ? "Endpoint ยังไม่พร้อม"
                : "บันทึกออเดอร์ไม่สำเร็จ"}
          </AlertTitle>
          <AlertDescription
            data-testid="orders-new-AlertDescription-2"
            id="orders-new-AlertDescription-2"
            className="space-y-2"
          >
            <p
              id="orders-new-p-1"
              className="orders-new-p-1"
              data-testid="orders-new-p-1"
            >
              {orderErrorMessage(submitError, "บันทึกออเดอร์ไม่สำเร็จ")}
            </p>
            {restErrors.length > 0 && (
              <ul
                id="orders-new-ul-1"
                data-testid="orders-new-ul-1"
                className="list-inside list-disc space-y-1 text-xs"
              >
                {restErrors.map(([field, message]) => (
                  <li
                    id={`orders-new-li-1-${field}`}
                    className="orders-new-li-1"
                    data-testid="orders-new-li-1"
                    key={field}
                  >
                    {field}: {message}
                  </li>
                ))}
              </ul>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div
        id="orders-new-div-4"
        data-testid="orders-new-div-4"
        className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]"
      >
        <div
          id="orders-new-div-5"
          data-testid="orders-new-div-5"
          className="flex min-w-0 flex-col gap-3"
        >
          <div id="pos-panel-1" hidden={step !== 1} className="space-y-3">
            <Card
              data-testid="orders-new-Card-1"
              id="orders-new-Card-1"
              className="orders-new-Card-1"
            >
              <CardHeader
                data-testid="orders-new-CardHeader-1"
                id="orders-new-CardHeader-1"
                className="p-4 pb-3"
              >
                <div
                  id="orders-new-div-6"
                  data-testid="orders-new-div-6"
                  className="flex flex-wrap items-center gap-2"
                >
                  <CardTitle
                    data-testid="orders-new-CardTitle-1"
                    id="orders-new-CardTitle-1"
                    className="flex items-center gap-2"
                  >
                    <RiUserLine className="size-5" />
                    ลูกค้า
                  </CardTitle>
                  <Badge
                    data-testid="orders-new-Badge-1"
                    id="orders-new-Badge-1"
                    className={customer ? "hidden" : "orders-new-Badge-1"}
                    variant="secondary"
                  >
                    จำเป็น
                  </Badge>
                </div>
              </CardHeader>
              <CardContent
                data-testid="orders-new-CardContent-1"
                id="orders-new-CardContent-1"
                className="px-4 pb-4"
              >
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
            <Card
              data-testid="orders-new-Card-3"
              id="orders-new-Card-3"
              className="orders-new-Card-3"
            >
              <CardHeader
                data-testid="orders-new-CardHeader-3"
                id="orders-new-CardHeader-3"
                className="p-4 pb-3"
              >
                <div
                  id="orders-new-div-8"
                  data-testid="orders-new-div-8"
                  className="flex flex-wrap items-center gap-2"
                >
                  <CardTitle
                    data-testid="orders-new-CardTitle-3"
                    id="orders-new-CardTitle-3"
                    className="flex items-center gap-2"
                  >
                    <RiBox3Line className="size-5" />
                    รายการสินค้า
                  </CardTitle>
                  {lines.length > 0 && (
                    <Badge
                      data-testid="orders-new-Badge-2"
                      id="orders-new-Badge-2"
                      className="orders-new-Badge-2"
                      variant="outline"
                    >
                      {formatCount(lines.length)} รายการ ·{" "}
                      {formatCount(qtyTotal)} ชิ้น
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent
                data-testid="orders-new-CardContent-3"
                id="orders-new-CardContent-3"
                className="space-y-3 px-3 pb-3 sm:px-4 sm:pb-4"
              >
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

            <Card id="pos-sku-scan-card" data-testid="pos-sku-scan-card">
              <CardContent id="pos-sku-scan-content" className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div id="pos-sku-scan-meta" className="space-y-0.5">
                  <p id="pos-sku-scan-title" className="text-sm font-semibold">
                    สแกนฉลาก SKU เพิ่มสินค้า
                  </p>
                  <p id="pos-sku-scan-desc" className="text-xs text-muted-foreground">
                    อ่านรหัส SKU จากสติ๊กเกอร์เพื่อเพิ่มเข้าออเดอร์นี้ (คนละส่วนกับรูปถ่ายหลักฐานสินค้า)
                  </p>
                </div>
                <SkuLabelScanner
                  mode="select-product"
                  triggerLabel="สแกนฉลาก SKU"
                  triggerVariant="outline"
                  triggerSize="sm"
                  triggerClassName="shrink-0 gap-1.5"
                  disabled={saving}
                  onSelectProduct={handleAddProduct}
                />
              </CardContent>
            </Card>
          </div>
          <div id="pos-panel-2" hidden={step !== 2} className="space-y-3">
            <details className="group rounded-xl border bg-card shadow-sm" open>
              <summary className="flex cursor-pointer list-none items-center justify-between p-4 font-semibold [&::-webkit-details-marker]:hidden">
                รายละเอียดออเดอร์
                <RiArrowDownSLine className="size-5 group-open:rotate-180" />
              </summary>
              <CardContent
                data-testid="orders-new-CardContent-2"
                id="orders-new-CardContent-2"
                className="space-y-3"
              >
                <div
                  id="orders-new-div-7"
                  data-testid="orders-new-div-7"
                  className="grid gap-3 sm:grid-cols-2"
                >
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
                  <Input
                    data-testid="orders-new-Input-2"
                    className="orders-new-Input-2 h-11 border-0 bg-muted dark:border dark:border-border dark:bg-background/90"
                    id="pos-notes"
                    value={notes}
                    disabled={saving}
                    maxLength={500}
                    onChange={(event) => setNotes(event.target.value)}
                  />
                </PosField>
              </CardContent>
            </details>
            <details open className="group rounded-xl border bg-card shadow-sm">
              <summary className="flex cursor-pointer list-none items-center justify-between p-4 font-semibold [&::-webkit-details-marker]:hidden">
                รูปภาพ / หลักฐาน ({photos.length})
                <RiArrowDownSLine className="size-5 group-open:rotate-180" />
              </summary>
              <CardContent>
                <OrderPhotosPicker
                  photos={photos}
                  onChange={setPhotos}
                  disabled={saving}
                />
              </CardContent>
            </details>
          </div>
          {!desktop && actions}
        </div>

        {desktop ? (
          <aside className="sticky top-20 flex max-h-[calc(100dvh-10rem)] min-w-0 flex-col self-start overflow-hidden rounded-2xl border bg-card shadow-sm">
            {checkout}
          </aside>
        ) : null}
      </div>
      {!desktop && (
        <Dialog.Root open={summaryOpen} onOpenChange={setSummaryOpen}>
          <div
            id="orders-new-mobile-pay-bar"
            className="fixed inset-x-0 bottom-0 z-30 border-t bg-card px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-5px_22px_#0000000a] xl:hidden"
          >
            <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
              <Dialog.Trigger
                id="orders-new-mobile-pay-meta"
                className="min-w-0 text-left"
              >
                <span className="flex items-center gap-1 text-sm font-medium">
                  ดูสรุปยอด <RiArrowUpSLine className="size-4" />
                </span>
                <span
                  className={
                    "block break-words text-xl font-bold tabular-nums " +
                    (moneyInvalid ? "text-destructive" : "")
                  }
                >
                  {moneyInvalid ? "ตรวจสอบยอด" : formatTHB(previewTotalSatang)}
                </span>
              </Dialog.Trigger>
              <Button
                id="orders-new-mobile-pay-button"
                data-testid="orders-new-mobile-pay-button"
                className="h-12 w-[46%] shrink-0 bg-[#1f3826] text-base text-[#f0e3c2] hover:bg-[#294a33]"
                onClick={advance}
                disabled={!canAdvance}
              >
                {step === 2 ? (
                  <>
                    <RiBankCardLine className="size-5" />
                    ชำระเงิน
                  </>
                ) : (
                  <>
                    ถัดไป
                    <RiArrowRightLine className="size-4" />
                  </>
                )}
              </Button>
            </div>
          </div>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
            <Dialog.Content
              aria-describedby={undefined}
              onOpenAutoFocus={(e) => {
                e.preventDefault();
                if (e.currentTarget instanceof HTMLElement)
                  e.currentTarget.focus();
              }}
              className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[90dvh] max-w-xl flex-col overflow-hidden rounded-t-3xl bg-card shadow-xl outline-none"
            >
              <Dialog.Title className="sr-only">สรุปยอดออเดอร์</Dialog.Title>
              <div className="flex shrink-0 justify-center bg-[#183523] pt-3">
                <span className="h-1 w-10 rounded-full bg-white/60" />
              </div>
              {checkout}
              <Dialog.Close
                aria-label="ปิดสรุปยอด"
                className="absolute right-2 top-3 grid size-11 place-items-center rounded-full bg-[#183523] text-white"
              >
                <RiCloseLine className="size-5" />
              </Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}

      <PosPaymentSheet
        desktopCentered
        open={paymentOpen}
        onOpenChange={handlePaymentOpenChange}
        payment={{
          amountSatang: amountSatang ?? 0,
          methodCode,
          reference: reference.trim(),
        }}
        draftRef={draftRef}
        shopName={SHOP_NAME}
        saleDate={saleDate}
        deliveryChannelLabel={deliveryChannelLabel}
        saving={saving}
        submitError={submitError}
        onSubmit={handleSubmit}
        amountInvalid={amountInvalid}
      >
        <PosPaymentBlock
          methods={dimensions?.payment_methods ?? []}
          methodCode={methodCode}
          onMethodChange={setMethodCode}
          amountValue={amountInput ?? formatBahtInput(previewTotalSatang)}
          onAmountChange={setAmountInput}
          reference={reference}
          onReferenceChange={setReference}
          totalSatang={previewTotalSatang}
          amountSatang={amountSatang}
          amountTouched={amountInput !== null}
          onUseTotal={() => setAmountInput(null)}
          fieldErrors={fieldErrors.rest}
          disabled={saving}
        />
        {amountInvalid && (
          <p role="alert" className="text-sm text-destructive">
            กรอกยอดรับชำระตั้งแต่ 0 บาท
          </p>
        )}
      </PosPaymentSheet>
      <Dialog.Root open={!!result}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(90vw,390px)] -translate-x-1/2 -translate-y-1/2 space-y-2 rounded-2xl border bg-card p-6 text-center shadow-lg">
            <Dialog.Title className="text-xl font-semibold">
              บันทึกออเดอร์สำเร็จ
            </Dialog.Title>
            <Dialog.Description>
              {result?.order.order.order_no} · กำลังเปิดใบเสร็จเพื่อพิมพ์
            </Dialog.Description>
            {failedPhotos > 0 && (
              <p className="text-destructive">
                อัปโหลดไม่สำเร็จ {failedPhotos} รูป
                กรุณาแนบอีกครั้งในหน้าออเดอร์
              </p>
            )}
            {result?.summary?.below_cost && <p>มีรายการขายต่ำกว่าต้นทุน</p>}
            {result && !result.stock_deducted && (
              <p className="text-sm text-muted-foreground">ยังไม่ได้ตัดสต็อก</p>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
