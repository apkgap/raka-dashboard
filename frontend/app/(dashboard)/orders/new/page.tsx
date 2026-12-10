"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, RefreshCw, ShoppingCart } from "lucide-react";

import { getDimensions } from "@/lib/api/dimensions";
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
  CustomerListItem,
  Dimensions,
  ProductListItem,
} from "@/types/api";
import { FilterSelect } from "@/components/dashboard/filter-select";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { PageHeader } from "@/components/layout/page-header";
import { PosCustomerPicker } from "@/components/pos/customer-picker";
import { PosField } from "@/components/pos/pos-field";
import { PosOrderLines } from "@/components/pos/order-lines";
import { PosOrderResult } from "@/components/pos/order-result";
import { PosOrderSummary } from "@/components/pos/order-summary";
import { PosPaymentBlock } from "@/components/pos/payment-block";
import { PosProductPicker } from "@/components/pos/product-picker";
import {
  bahtOrZero,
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

const READ_ROLES = ["owner", "admin", "manager", "viewer"];
const WRITE_ROLES = ["owner", "admin", "manager"];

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

  const [discount, setDiscount] = useState("0");
  const [shippingPaid, setShippingPaid] = useState("0");
  const [shippingActual, setShippingActual] = useState("0");
  const [fees, setFees] = useState("0");

  const [methodCode, setMethodCode] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [amountTouched, setAmountTouched] = useState(false);
  const [reference, setReference] = useState("");

  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<Error | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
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

  const paymentAmountSatang = amountTouched
    ? bahtOrZero(amountInput)
    : previewTotalSatang;

  const belowCost = useMemo(
    () =>
      lines
        .filter((line) => lineIsBelowCost(line))
        .map((line) => ({
          key: line.key,
          name: line.product.name,
          priceSatang: lineUnitSatang(line) ?? 0,
          costSatang: line.product.cost_satang,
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

  const amountInvalid = amountTouched && paymentAmountSatang === null;
  const canSave =
    canWrite &&
    !!customer &&
    lines.length > 0 &&
    !linesInvalid &&
    !moneyInvalid &&
    !amountInvalid &&
    !saving;

  const fieldErrors = orderFieldErrors(submitError);

  function handleAddProduct(product: ProductListItem) {
    setFormError(null);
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
    setDiscount("0");
    setShippingPaid("0");
    setShippingActual("0");
    setFees("0");
    setMethodCode("");
    setAmountInput("");
    setAmountTouched(false);
    setReference("");
    setSubmitError(null);
    setFormError(null);
    setResult(null);
  }

  async function handleSubmit() {
    setFormError(null);
    setSubmitError(null);

    if (!customer) {
      setFormError("กรุณาเลือกลูกค้าก่อนบันทึกออเดอร์");
      return;
    }
    if (lines.length === 0) {
      setFormError("ต้องมีรายการสินค้าอย่างน้อย 1 รายการ");
      return;
    }
    if (linesInvalid) {
      setFormError("มีรายการที่จำนวนหรือราคาไม่ถูกต้อง");
      return;
    }
    if (moneyInvalid) {
      setFormError("ส่วนลด ค่าส่ง หรือค่าธรรมเนียมไม่ใช่ตัวเลขที่ถูกต้อง");
      return;
    }
    if (paymentAmountSatang === null) {
      setFormError("ยอดรับชำระไม่ใช่ตัวเลขที่ถูกต้อง");
      return;
    }

    const items: CreateOrderLineInput[] = lines.map((line) => {
      const unit = lineUnitSatang(line);
      const item: CreateOrderLineInput = {
        product_id: line.product.id,
        qty: line.qty,
        notes: line.notes.trim() === "" ? null : line.notes.trim(),
      };
      if (unit !== null) {
        item.unit_price_satang = unit;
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
      payment_method_code: methodCode === "" ? null : methodCode,
      payment:
        paymentAmountSatang > 0
          ? {
              amount_satang: paymentAmountSatang,
              reference: reference.trim() === "" ? null : reference.trim(),
            }
          : null,
    };

    setSaving(true);
    try {
      const response = await createOrder(input);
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
      <div data-testid="orders-new-div-1" className="space-y-4">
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
        <Button
          variant="outline"
          size="sm"
          onClick={() => setReloadKey((value) => value + 1)}
          disabled={saving}
        >
          <RefreshCw className="h-4 w-4" />
          โหลดตัวเลือกใหม่
        </Button>
      }
    />
  );

  if (result) {
    return (
      <div data-testid="orders-new-div-2" className="space-y-4">
        {header}
        <PosOrderResult result={result} onNewOrder={resetDraft} />
      </div>
    );
  }

  const restErrors = Object.entries(fieldErrors.rest).filter(
    ([field]) => !field.startsWith("items."),
  );

  return (
    <div data-testid="orders-new-div-3" className="space-y-4">
      {header}

      {dimensionsError && (
        <LoadError
          error={dimensionsError}
          notReadyPath="/api/v1/dimensions"
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      )}

      {!canWrite && (
        <Alert variant="warning">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>บัญชีนี้ดูข้อมูลได้แต่บันทึกออเดอร์ไม่ได้</AlertTitle>
          <AlertDescription>
            การสร้างออเดอร์เปิดให้ owner, admin และ manager เท่านั้น
            คุณยังค้นหาลูกค้าและสินค้าเพื่อดูข้อมูลได้ตามปกติ
          </AlertDescription>
        </Alert>
      )}

      {formError && (
        <Alert variant="warning">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>ยังบันทึกไม่ได้</AlertTitle>
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      {submitError && (
        <Alert
          variant={
            isMissingReference(submitError) || isOrderEndpointMissing(submitError)
              ? "warning"
              : "destructive"
          }
        >
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>
            {isMissingReference(submitError)
              ? "ข้อมูลอ้างอิงไม่พบ"
              : isOrderEndpointMissing(submitError)
                ? "Endpoint ยังไม่พร้อม"
                : "บันทึกออเดอร์ไม่สำเร็จ"}
          </AlertTitle>
          <AlertDescription className="space-y-2">
            <p data-testid="orders-new-p-1">{orderErrorMessage(submitError, "บันทึกออเดอร์ไม่สำเร็จ")}</p>
            {restErrors.length > 0 && (
              <ul data-testid="orders-new-ul-1" className="list-inside list-disc space-y-1 text-xs">
                {restErrors.map(([field, message]) => (
                  <li data-testid="orders-new-li-1" key={field}>
                    {field}: {message}
                  </li>
                ))}
              </ul>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div data-testid="orders-new-div-4" className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div data-testid="orders-new-div-5" className="space-y-4">
          <Card>
            <CardHeader>
              <div data-testid="orders-new-div-6" className="flex flex-wrap items-center gap-2">
                <CardTitle>ลูกค้า</CardTitle>
                <Badge variant="secondary">จำเป็น</Badge>
              </div>
              <CardDescription>
                ออเดอร์ทุกใบต้องมีเจ้าของ เพราะประวัติการขายต้องอ้างอิงลูกค้าได้
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PosCustomerPicker
                value={customer}
                onChange={(next) => {
                  setSubmitError(null);
                  setCustomer(next);
                }}
                disabled={saving}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>รายละเอียดออเดอร์</CardTitle>
              <CardDescription>
                วันที่ขายใช้กำหนดรอบเลขออเดอร์ของวันนั้น
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div data-testid="orders-new-div-7" className="grid gap-3 sm:grid-cols-2">
                <PosField
                  label="วันที่ขาย"
                  htmlFor="pos-sale-date"
                  hint="รูปแบบ YYYY-MM-DD"
                  error={fieldErrors.rest.sale_date}
                >
                  <Input
                    id="pos-sale-date"
                    type="date"
                    value={saleDate}
                    disabled={saving}
                    onChange={(event) => setSaleDate(event.target.value)}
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
                    className="h-9 w-full"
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
                  id="pos-notes"
                  value={notes}
                  disabled={saving}
                  maxLength={500}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </PosField>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div data-testid="orders-new-div-8" className="flex flex-wrap items-center gap-2">
                <CardTitle>รายการสินค้า</CardTitle>
                {lines.length > 0 && (
                  <Badge variant="outline">
                    {formatCount(lines.length)} รายการ ·{" "}
                    {formatCount(qtyTotal)} ชิ้น
                  </Badge>
                )}
              </div>
              <CardDescription>
                ค้นหาสินค้าที่เปิดขาย แล้วปรับจำนวนหรือราคาต่อหน่วยได้
                ราคาที่แก้จะถูกส่งไปเป็น unit_price_satang
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <PosProductPicker onAdd={handleAddProduct} disabled={saving} />

              <PosOrderLines
                lines={lines}
                rowErrors={fieldErrors.rows}
                onChange={handleLineChange}
                onRemove={handleRemoveLine}
              />
            </CardContent>
          </Card>
        </div>

        <div data-testid="orders-new-div-9" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>สรุปยอด</CardTitle>
              <CardDescription>
                กรอกส่วนลดและค่าส่งเป็นบาท ระบบจะแปลงเป็นสตางค์ตอนบันทึก
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PosOrderSummary
                itemsSubtotalSatang={itemsSubtotalSatang}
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

          <Card>
            <CardHeader>
              <div data-testid="orders-new-div-10" className="flex flex-wrap items-center gap-2">
                <CardTitle>การชำระเงิน</CardTitle>
                <Badge variant="outline">ไม่บังคับ</Badge>
              </div>
              <CardDescription>
                บันทึกได้หนึ่งรายการต่อออเดอร์ ถ้าไม่กรอก
                ออเดอร์จะถูกบันทึกเป็นรอชำระ
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <PosPaymentBlock
                methods={dimensions?.payment_methods ?? []}
                methodCode={methodCode}
                onMethodChange={setMethodCode}
                amountValue={
                  amountTouched ? amountInput : formatBahtInput(previewTotalSatang)
                }
                onAmountChange={(value) => {
                  setAmountTouched(true);
                  setAmountInput(value);
                }}
                reference={reference}
                onReferenceChange={setReference}
                totalSatang={previewTotalSatang}
                amountSatang={paymentAmountSatang}
                amountTouched={amountTouched}
                onUseTotal={() => {
                  setAmountTouched(false);
                  setAmountInput("");
                }}
                fieldErrors={fieldErrors.rest}
                disabled={saving}
              />

              <Button
                className="w-full"
                onClick={handleSubmit}
                disabled={!canSave}
                title={
                  canWrite
                    ? undefined
                    : "การบันทึกออเดอร์เปิดให้ owner, admin และ manager เท่านั้น"
                }
              >
                <ShoppingCart className="h-4 w-4" />
                {saving ? "กำลังบันทึก..." : "บันทึกออเดอร์"}
              </Button>

              <p data-testid="orders-new-p-2" className="text-xs text-muted-foreground">
                เซิร์ฟเวอร์เป็นผู้คำนวณยอดขาย ต้นทุน และเลขออเดอร์
                หน้าจอนี้ไม่ได้ส่งยอดรวมไป
                {previewTotalSatang > 0
                  ? ` (ยอดประมาณการ ${formatTHB(previewTotalSatang)})`
                  : ""}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}