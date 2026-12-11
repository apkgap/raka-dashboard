"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Loader2,
  QrCode,
} from "lucide-react";

import {
  getPaymentSettings,
  getPromptPayQr,
  paymentSettingsConfigured,
} from "@/lib/api/payments";
import { formatBahtInput, formatTHB, parseBahtInput } from "@/lib/format";
import type {
  CreateOrderResponse,
  PaymentMethodOption,
  PaymentSettings,
} from "@/types/api";
import { PosOrderResult } from "@/components/pos/order-result";
import { PosPaymentBlock } from "@/components/pos/payment-block";
import { downloadPaymentSlip } from "@/components/pos/payment-slip";
import {
  isMissingReference,
  isOrderEndpointMissing,
  orderErrorMessage,
} from "@/components/pos/pos-errors";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export type PaymentSubmit = {
  amountSatang: number;
  methodCode: string;
  reference: string;
};

export function PosPaymentSheet({
  open,
  onOpenChange,
  totalSatang,
  draftRef,
  shopName,
  saleDate,
  deliveryChannelLabel,
  methods,
  initialMethodCode,
  initialReference,
  saving,
  submitError,
  fieldErrors,
  result,
  onSubmit,
  onNewOrder,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Amount the customer must pay, in satang. Defaults the payment amount. */
  totalSatang: number;
  /** Stable correlation ref sent to GET /payments/promptpay. */
  draftRef: string;
  shopName: string;
  saleDate: string;
  deliveryChannelLabel: string;
  methods: PaymentMethodOption[];
  initialMethodCode: string;
  initialReference: string;
  saving: boolean;
  submitError: Error | null;
  fieldErrors: Record<string, string>;
  result: CreateOrderResponse | null;
  onSubmit: (payment: PaymentSubmit) => Promise<void>;
  onNewOrder: () => void;
}) {
  const [methodCode, setMethodCode] = useState(initialMethodCode);
  const [amountInput, setAmountInput] = useState("");
  const [amountTouched, setAmountTouched] = useState(false);
  const [reference, setReference] = useState(initialReference);

  const [settings, setSettings] = useState<PaymentSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsError, setSettingsError] = useState(false);

  const [qrPayload, setQrPayload] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState(false);

  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [slipBusy, setSlipBusy] = useState(false);
  const [slipError, setSlipError] = useState<string | null>(null);

  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrImageRef = useRef<HTMLCanvasElement | null>(null);

  // Every open starts from the draft's current payment values.
  useEffect(() => {
    if (!open) {
      return;
    }
    setMethodCode(initialMethodCode);
    setAmountInput("");
    setAmountTouched(false);
    setReference(initialReference);
    setCopied(false);
    setCopyFailed(false);
    setSlipError(null);
  }, [open, initialMethodCode, initialReference]);

  useEffect(() => {
    if (!open || result) {
      return;
    }

    const controller = new AbortController();
    setSettingsLoading(true);
    setSettingsError(false);

    getPaymentSettings(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) {
          setSettings(value);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSettings(null);
          setSettingsError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSettingsLoading(false);
        }
      });

    return () => controller.abort();
  }, [open, result]);

  useEffect(() => {
    if (!open || result || totalSatang < 1) {
      setQrPayload(null);
      setQrError(false);
      setQrLoading(false);
      return;
    }

    const controller = new AbortController();
    setQrLoading(true);
    setQrError(false);
    setQrPayload(null);

    getPromptPayQr(totalSatang, draftRef, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) {
          setQrPayload(response.payload);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setQrPayload(null);
          setQrError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setQrLoading(false);
        }
      });

    return () => controller.abort();
  }, [open, result, totalSatang, draftRef]);

  // qrcode renders the server's EMVCo payload locally — no CDN, no QR service.
  useEffect(() => {
    const canvas = qrCanvasRef.current;
    if (!canvas || !qrPayload) {
      return;
    }
    void QRCode.toCanvas(canvas, qrPayload, {
      width: 240,
      margin: 1,
      color: { dark: "#111827", light: "#ffffff" },
    }).catch(() => setQrError(true));
  }, [qrPayload]);

  // A detached copy gives the slip a QR even when the on-screen block is hidden.
  useEffect(() => {
    if (!qrPayload) {
      qrImageRef.current = null;
      return;
    }
    const canvas = document.createElement("canvas");
    qrImageRef.current = canvas;
    void QRCode.toCanvas(canvas, qrPayload, {
      width: 480,
      margin: 1,
      color: { dark: "#111827", light: "#ffffff" },
    }).catch(() => {
      qrImageRef.current = null;
    });
  }, [qrPayload]);

  const amountSatang = amountTouched
    ? parseBahtInput(amountInput)
    : totalSatang;
  const amountInvalid = amountSatang === null || amountSatang < 0;
  const dirty =
    amountTouched ||
    reference.trim() !== initialReference.trim() ||
    methodCode !== initialMethodCode;

  function requestClose() {
    if (saving) {
      return;
    }
    if (!result && dirty) {
      const confirmed = window.confirm(
        "ปิดหน้าชำระเงิน? ยอด วิธีชำระ และเลขอ้างอิงที่กรอกในหน้านี้จะไม่ถูกบันทึก (รายการสินค้าและลูกค้ายังอยู่ครบ)",
      );
      if (!confirmed) {
        return;
      }
    }
    onOpenChange(false);
  }

  function handleOpenChange(next: boolean) {
    if (next) {
      onOpenChange(true);
      return;
    }
    requestClose();
  }

  async function handleCopy() {
    setCopyFailed(false);
    const text = (totalSatang / 100).toFixed(2);
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error("clipboard unavailable");
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopyFailed(true);
    }
  }

  async function handleSave() {
    if (amountSatang === null || amountSatang < 0 || saving) {
      return;
    }
    await onSubmit({
      amountSatang,
      methodCode,
      reference: reference.trim(),
    });
  }

  async function handleSlip() {
    if (amountSatang === null || amountSatang < 0) {
      return;
    }
    setSlipBusy(true);
    setSlipError(null);
    try {
      const configured = settings !== null && paymentSettingsConfigured(settings);
      await downloadPaymentSlip({
        shopName,
        amountSatang,
        qrCanvas: qrImageRef.current ?? qrCanvasRef.current,
        bankName: configured ? settings.bank_name : null,
        accountNumber: configured ? settings.bank_account : null,
        accountOwner: configured ? settings.bank_owner : null,
        promptPayName: configured ? settings.promptpay_name : null,
        deliveryChannel: deliveryChannelLabel,
        saleDate,
        reference: reference.trim() === "" ? null : reference.trim(),
      });
    } catch (error: unknown) {
      setSlipError(
        error instanceof Error ? error.message : "บันทึกรูปภาพสลิปไม่สำเร็จ",
      );
    } finally {
      setSlipBusy(false);
    }
  }

  const configured = settings !== null && paymentSettingsConfigured(settings);
  const settingsUnavailable = settingsError || (!settingsLoading && settings !== null && !configured);

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>ชำระเงิน</SheetTitle>
          <SheetDescription>
            ตรวจยอดและสแกน PromptPay หรือบันทึกออเดอร์โดยไม่รับชำระ
            ระบบหลังบ้านเป็นผู้คำนวณยอดจริงและเลขออเดอร์
          </SheetDescription>
        </SheetHeader>

        {result ? (
          <div data-testid="pos-payment-sheet-div-1" className="flex-1 overflow-y-auto py-4">
            <PosOrderResult
              result={result}
              onNewOrder={() => {
                onNewOrder();
                onOpenChange(false);
              }}
            />
            <div data-testid="pos-payment-sheet-div-2" className="pt-2">
              <Button variant="outline" className="w-full" onClick={requestClose}>
                ปิดหน้าต่าง
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div data-testid="pos-payment-sheet-div-3" className="flex-1 space-y-5 overflow-y-auto py-4">
              <div data-testid="pos-payment-sheet-div-4" className="rounded-xl border bg-muted/40 p-4 text-center">
                <p data-testid="pos-payment-sheet-p-1" className="text-xs uppercase tracking-wide text-muted-foreground">
                  ยอดที่ต้องชำระ
                </p>
                <p data-testid="pos-payment-sheet-p-2" className="mt-1 text-3xl font-bold tabular-nums">
                  {formatTHB(totalSatang)}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mt-1"
                  onClick={handleCopy}
                >
                  {copied ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  {copied ? "คัดลอกแล้ว" : "คัดลอกยอด"}
                </Button>
                {copyFailed && (
                  <p data-testid="pos-payment-sheet-p-3" className="text-xs text-destructive">
                    คัดลอกอัตโนมัติไม่ได้ กรุณาคัดลอกตัวเลขด้านบนด้วยตนเอง
                  </p>
                )}
              </div>

              <div data-testid="pos-payment-sheet-div-5" className="rounded-xl border p-4">
                <div data-testid="pos-payment-sheet-div-6" className="mb-3 flex items-center gap-2">
                  <QrCode className="h-4 w-4 text-muted-foreground" />
                  <p data-testid="pos-payment-sheet-p-4" className="text-sm font-medium">
                    PromptPay QR
                  </p>
                  {qrLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                </div>

                {settingsUnavailable || qrError ? (
                  <Alert variant="warning">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>ยังไม่ตั้งค่าการรับเงิน</AlertTitle>
                    <AlertDescription>
                      ยังโหลดข้อมูลบัญชีหรือ PromptPay ไม่ได้ในขณะนี้
                      บันทึกออเดอร์ได้ตามปกติ แล้วรับชำระภายหลัง
                    </AlertDescription>
                  </Alert>
                ) : (
                  <div data-testid="pos-payment-sheet-div-7" className="flex flex-col items-center gap-3">
                    {qrPayload && (
                      <canvas data-testid="pos-payment-dialog-canvas-1"
                        ref={qrCanvasRef}
                        aria-label="PromptPay QR สำหรับยอดนี้"
                        className="h-[240px] w-[240px] rounded-md bg-white"
                      />
                    )}
                    {!qrPayload && qrLoading && (
                      <p data-testid="pos-payment-sheet-p-5" className="text-xs text-muted-foreground">
                        กำลังสร้าง QR...
                      </p>
                    )}
                    {!qrPayload && !qrLoading && totalSatang < 1 && (
                      <p data-testid="pos-payment-sheet-p-6" className="text-xs text-muted-foreground">
                        ยังไม่มียอดให้สร้าง QR (ยอดต้องมากกว่า 0)
                      </p>
                    )}
                    {settingsLoading && (
                      <p data-testid="pos-payment-sheet-p-7" className="text-xs text-muted-foreground">
                        กำลังโหลดข้อมูลบัญชี...
                      </p>
                    )}
                  </div>
                )}
              </div>

              {configured && settings && (
                <dl data-testid="pos-payment-sheet-dl-1" className="grid gap-3 rounded-xl border p-4 text-sm sm:grid-cols-2">
                  <div data-testid="pos-payment-sheet-div-8" className="space-y-1">
                    <dt data-testid="pos-payment-sheet-dt-1" className="text-xs text-muted-foreground">ธนาคาร</dt>
                    <dd data-testid="pos-payment-sheet-dd-1" className="font-medium">
                      {settings.bank_name || "-"}
                    </dd>
                  </div>
                  <div data-testid="pos-payment-sheet-div-9" className="space-y-1">
                    <dt data-testid="pos-payment-sheet-dt-2" className="text-xs text-muted-foreground">เลขที่บัญชี</dt>
                    <dd data-testid="pos-payment-sheet-dd-2" className="font-medium tabular-nums">
                      {settings.bank_account || "-"}
                    </dd>
                  </div>
                  <div data-testid="pos-payment-sheet-div-10" className="space-y-1">
                    <dt data-testid="pos-payment-sheet-dt-3" className="text-xs text-muted-foreground">ชื่อบัญชี</dt>
                    <dd data-testid="pos-payment-sheet-dd-3" className="font-medium">
                      {settings.bank_owner || "-"}
                    </dd>
                  </div>
                  <div data-testid="pos-payment-sheet-div-11" className="space-y-1">
                    <dt data-testid="pos-payment-sheet-dt-4" className="text-xs text-muted-foreground">PromptPay</dt>
                    <dd data-testid="pos-payment-sheet-dd-4" className="font-medium">
                      {settings.promptpay_name || "-"}
                    </dd>
                  </div>
                </dl>
              )}

              <PosPaymentBlock
                methods={methods}
                methodCode={methodCode}
                onMethodChange={setMethodCode}
                amountValue={amountTouched ? amountInput : formatBahtInput(totalSatang)}
                onAmountChange={(value) => {
                  setAmountTouched(true);
                  setAmountInput(value);
                }}
                reference={reference}
                onReferenceChange={setReference}
                totalSatang={totalSatang}
                amountSatang={amountSatang}
                amountTouched={amountTouched}
                onUseTotal={() => {
                  setAmountTouched(false);
                  setAmountInput("");
                }}
                fieldErrors={fieldErrors}
                disabled={saving}
              />

              {slipError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>บันทึกรูปภาพไม่สำเร็จ</AlertTitle>
                  <AlertDescription>{slipError}</AlertDescription>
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
                  <AlertDescription>
                    {orderErrorMessage(submitError, "บันทึกออเดอร์ไม่สำเร็จ")}
                  </AlertDescription>
                </Alert>
              )}
            </div>

            <SheetFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={requestClose}
              >
                ยกเลิก
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={slipBusy || amountInvalid}
                onClick={handleSlip}
              >
                {slipBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                {slipBusy ? "กำลังสร้างรูป..." : "บันทึกรูปภาพ"}
              </Button>
              <Button
                type="button"
                disabled={saving || amountInvalid}
                onClick={handleSave}
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {saving ? "กำลังบันทึก..." : "บันทึกออเดอร์"}
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}