"use client";

import { useEffect, useRef, useState } from "react";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import QRCode from "qrcode";
import {
  RiErrorWarningLine,
  RiCheckLine,
  RiFileCopyLine,
  RiDownloadLine,
  RiImageLine,
  RiLoader4Line,
} from "@remixicon/react";

import {
  getPaymentSettings,
  getPromptPayQr,
  paymentSettingsConfigured,
} from "@/lib/api/payments";
import { formatTHB } from "@/lib/format";
import type { PaymentSettings } from "@/types/api";
import { downloadPaymentSlip } from "@/components/pos/payment-slip";
import { QrSignCard } from "@/components/pos/qr-sign-card";
import { downloadQrSignPoster } from "@/components/pos/qr-sign-poster";
import {
  isMissingReference,
  isOrderEndpointMissing,
  orderErrorMessage,
} from "@/components/pos/pos-errors";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EntitySheet } from "@/components/ui/entity-sheet";

export type PaymentSubmit = {
  amountSatang: number;
  methodCode: string;
  reference: string;
};

export function PosPaymentSheet({
  open,
  onOpenChange,
  draftRef,
  shopName,
  saleDate,
  deliveryChannelLabel,
  payment,
  children,
  amountInvalid,
  saving,
  submitError,
  onSubmit,
  desktopCentered,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Stable correlation ref sent to GET /payments/promptpay. */
  draftRef: string;
  shopName: string;
  saleDate: string;
  deliveryChannelLabel: string;
  payment: PaymentSubmit;
  children: React.ReactNode;
  amountInvalid: boolean;
  saving: boolean;
  submitError: Error | null;
  onSubmit: (payment: PaymentSubmit) => Promise<void>;
  desktopCentered?: boolean;
}) {
  const { amountSatang, reference } = payment;
  const [settings, setSettings] = useState<PaymentSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsError, setSettingsError] = useState(false);

  const requestedAmount = useDebouncedValue(amountSatang, 250);
  const [qr, setQr] = useState<{ amount: number; payload: string } | null>(
    null,
  );
  const qrPayload = qr?.amount === amountSatang ? qr.payload : null;
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState(false);

  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [posterBusy, setPosterBusy] = useState(false);
  const [slipBusy, setSlipBusy] = useState(false);
  const [slipError, setSlipError] = useState<string | null>(null);

  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrImageRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    setCopyFailed(false);
    setSlipError(null);
  }, [open]);

  useEffect(() => {
    if (!open) {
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
  }, [open]);

  useEffect(() => {
    if (!open || amountSatang < 1 || requestedAmount !== amountSatang) {
      setQr(null);
      setQrError(false);
      setQrLoading(false);
      return;
    }

    const controller = new AbortController();
    setQrLoading(true);
    setQrError(false);
    setQr(null);

    getPromptPayQr(amountSatang, draftRef, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) {
          setQr({ amount: amountSatang, payload: response.payload });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setQr(null);
          setQrError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setQrLoading(false);
        }
      });

    return () => controller.abort();
  }, [open, amountSatang, requestedAmount, draftRef]);

  // qrcode renders the server's EMVCo payload locally — no CDN, no QR service.
  useEffect(() => {
    const canvas = qrCanvasRef.current;
    if (!canvas || !qrPayload) {
      return;
    }
    void QRCode.toCanvas(canvas, qrPayload, {
      width: 184,
      margin: 2,
      color: { dark: "#000000", light: "#ffffff" },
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
      margin: 4,
      color: { dark: "#000000", light: "#ffffff" },
    }).catch(() => {
      qrImageRef.current = null;
    });
  }, [qrPayload]);

  function requestClose() {
    if (!saving) onOpenChange(false);
  }
  async function handleCopy() {
    setCopyFailed(false);
    const text = (amountSatang / 100).toFixed(2);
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
    if (amountInvalid || saving) {
      return;
    }
    await onSubmit(payment);
  }

  async function handlePoster() {
    const canvas = qrImageRef.current ?? qrCanvasRef.current;
    if (!canvas || amountSatang < 1 || !settings) {
      return;
    }
    setPosterBusy(true);
    setSlipError(null);
    try {
      await downloadQrSignPoster({
        recipientName:
          settings.promptpay_name.trim() || settings.bank_owner.trim() || "-",
        promptPayPhone: settings.promptpay_id.trim() || "-",
        bankName: settings.bank_name.trim() || "-",
        amountSatang,
        qrCanvas: canvas,
      });
    } catch (error: unknown) {
      setSlipError(
        error instanceof Error
          ? error.message
          : "บันทึกรูปภาพป้าย QR ไม่สำเร็จ",
      );
    } finally {
      setPosterBusy(false);
    }
  }

  async function handleSlip() {
    if (amountInvalid) {
      return;
    }
    setSlipBusy(true);
    setSlipError(null);
    try {
      const configured =
        settings !== null && paymentSettingsConfigured(settings);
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
  const settingsUnavailable =
    settingsError || (!settingsLoading && settings !== null && !configured);

  return (
    <EntitySheet
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
      title="ชำระเงิน"
      description={
        amountSatang > 0
          ? "ตรวจสอบยอดเงินเข้าก่อนบันทึกออเดอร์"
          : "บันทึกออเดอร์โดยยังไม่รับชำระเงิน"
      }
      size="lg"
      desktopCentered={desktopCentered}
      busy={saving}
      footer={{
        secondary: (
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Button
              type="button"
              variant="outline"
              disabled={posterBusy || !qrPayload || amountSatang < 1}
              onClick={handlePoster}
              className="flex-1 sm:flex-none"
            >
              {posterBusy ? (
                <RiLoader4Line className="h-4 w-4 animate-spin" />
              ) : (
                <RiImageLine className="h-4 w-4" />
              )}
              {posterBusy ? "กำลังสร้างป้าย..." : "ดาวน์โหลดป้าย QR"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={slipBusy || amountInvalid}
              onClick={handleSlip}
              className="flex-1 sm:flex-none"
            >
              {slipBusy ? (
                <RiLoader4Line className="h-4 w-4 animate-spin" />
              ) : (
                <RiDownloadLine className="h-4 w-4" />
              )}
              {slipBusy ? "กำลังสร้างรูป..." : "บันทึกรูปภาพ"}
            </Button>
          </div>
        ),
        cancelLabel: "ปิด",
        onCancel: requestClose,
        primary: {
          label: "บันทึกออเดอร์",
          busyLabel: "กำลังบันทึก...",
          onClick: handleSave,
          disabled: saving || amountInvalid,
        },
      }}
    >
      <div
        id="pos-payment-sheet-div-4"
        data-testid="pos-payment-sheet-div-4"
        className="rounded-xl border bg-muted/40 p-4 text-center"
      >
        <p
          id="pos-payment-sheet-p-1"
          data-testid="pos-payment-sheet-p-1"
          className="text-xs uppercase tracking-wide text-muted-foreground"
        >
          ยอดรับชำระ
        </p>
        <p
          id="pos-payment-sheet-p-2"
          data-testid="pos-payment-sheet-p-2"
          className="mt-1 text-3xl font-bold tabular-nums"
        >
          {amountInvalid ? "—" : formatTHB(amountSatang)}
        </p>
        <Button
          data-testid="pos-payment-dialog-Button-1"
          id="pos-payment-dialog-Button-1"
          type="button"
          variant="ghost"
          size="sm"
          className="mt-1"
          disabled={amountInvalid}
          onClick={handleCopy}
        >
          {copied ? (
            <RiCheckLine
              data-testid="pos-payment-dialog-RiCheckLine-1"
              id="pos-payment-dialog-RiCheckLine-1"
              className="h-4 w-4"
            />
          ) : (
            <RiFileCopyLine
              data-testid="pos-payment-dialog-RiFileCopyLine-1"
              id="pos-payment-dialog-RiFileCopyLine-1"
              className="h-4 w-4"
            />
          )}
          {copied ? "คัดลอกแล้ว" : "คัดลอกยอด"}
        </Button>
        {copyFailed && (
          <p
            id="pos-payment-sheet-p-3"
            data-testid="pos-payment-sheet-p-3"
            className="text-xs text-destructive"
          >
            คัดลอกอัตโนมัติไม่ได้ กรุณาคัดลอกตัวเลขด้านบนด้วยตนเอง
          </p>
        )}
      </div>

      {children}
      {amountInvalid ? null : amountSatang === 0 ? (
        <p className="rounded-lg border bg-muted/40 p-4 text-center text-sm">
          ยอดรับชำระ 0 บาท ออเดอร์นี้จะไม่บันทึกรายการรับเงิน
        </p>
      ) : settingsUnavailable || qrError ? (
        <Alert
          data-testid="pos-payment-dialog-Alert-1"
          id="pos-payment-dialog-Alert-1"
          className="pos-payment-dialog-Alert-1"
          variant="warning"
        >
          <RiErrorWarningLine
            data-testid="pos-payment-dialog-RiErrorWarningLine-1"
            id="pos-payment-dialog-RiErrorWarningLine-1"
            className="h-4 w-4"
          />
          <AlertTitle
            data-testid="pos-payment-dialog-AlertTitle-1"
            id="pos-payment-dialog-AlertTitle-1"
            className="pos-payment-dialog-AlertTitle-1"
          >
            ไม่สามารถแสดง QR รับเงินได้
          </AlertTitle>
          <AlertDescription
            data-testid="pos-payment-dialog-AlertDescription-1"
            id="pos-payment-dialog-AlertDescription-1"
            className="pos-payment-dialog-AlertDescription-1"
          >
            ถ้ายังไม่ได้รับเงิน ให้แก้ยอดรับชำระเป็น 0 บาทก่อนบันทึก
          </AlertDescription>
        </Alert>
      ) : (
        <QrSignCard
          qrCanvasRef={qrCanvasRef}
          qrPayload={qrPayload}
          amountSatang={amountSatang}
          amountValid={amountSatang >= 1}
          recipientName={
            settings?.promptpay_name.trim() ||
            settings?.bank_owner.trim() ||
            "-"
          }
          promptPayPhone={settings?.promptpay_id.trim() || "-"}
          bankName={settings?.bank_name.trim() || "-"}
          loading={
            settingsLoading || qrLoading || requestedAmount !== amountSatang
          }
          promptPayConfigured={
            settings !== null && settings.promptpay_id.trim() !== ""
          }
          emptyLabel={
            amountSatang < 1
              ? "ยังไม่มียอดให้สร้าง QR (ยอดต้องมากกว่า 0)"
              : undefined
          }
        />
      )}

      {configured && settings && (
        <dl
          id="pos-payment-sheet-dl-1"
          data-testid="pos-payment-sheet-dl-1"
          className="grid gap-3 rounded-xl border p-4 text-sm sm:grid-cols-2"
        >
          <div
            id="pos-payment-sheet-div-8"
            data-testid="pos-payment-sheet-div-8"
            className="space-y-1"
          >
            <dt
              id="pos-payment-sheet-dt-1"
              data-testid="pos-payment-sheet-dt-1"
              className="text-xs text-muted-foreground"
            >
              ธนาคาร
            </dt>
            <dd
              id="pos-payment-sheet-dd-1"
              data-testid="pos-payment-sheet-dd-1"
              className="font-medium"
            >
              {settings.bank_name || "-"}
            </dd>
          </div>
          <div
            id="pos-payment-sheet-div-9"
            data-testid="pos-payment-sheet-div-9"
            className="space-y-1"
          >
            <dt
              id="pos-payment-sheet-dt-2"
              data-testid="pos-payment-sheet-dt-2"
              className="text-xs text-muted-foreground"
            >
              เลขที่บัญชี
            </dt>
            <dd
              id="pos-payment-sheet-dd-2"
              data-testid="pos-payment-sheet-dd-2"
              className="font-medium tabular-nums"
            >
              {settings.bank_account || "-"}
            </dd>
          </div>
          <div
            id="pos-payment-sheet-div-10"
            data-testid="pos-payment-sheet-div-10"
            className="space-y-1"
          >
            <dt
              id="pos-payment-sheet-dt-3"
              data-testid="pos-payment-sheet-dt-3"
              className="text-xs text-muted-foreground"
            >
              ชื่อบัญชี
            </dt>
            <dd
              id="pos-payment-sheet-dd-3"
              data-testid="pos-payment-sheet-dd-3"
              className="font-medium"
            >
              {settings.bank_owner || "-"}
            </dd>
          </div>
          <div
            id="pos-payment-sheet-div-11"
            data-testid="pos-payment-sheet-div-11"
            className="space-y-1"
          >
            <dt
              id="pos-payment-sheet-dt-4"
              data-testid="pos-payment-sheet-dt-4"
              className="text-xs text-muted-foreground"
            >
              PromptPay
            </dt>
            <dd
              id="pos-payment-sheet-dd-4"
              data-testid="pos-payment-sheet-dd-4"
              className="font-medium"
            >
              {settings.promptpay_name || "-"}
            </dd>
          </div>
        </dl>
      )}

      {slipError && (
        <Alert
          data-testid="pos-payment-dialog-Alert-2"
          id="pos-payment-dialog-Alert-2"
          className="pos-payment-dialog-Alert-2"
          variant="destructive"
        >
          <RiErrorWarningLine
            data-testid="pos-payment-dialog-RiErrorWarningLine-2"
            id="pos-payment-dialog-RiErrorWarningLine-2"
            className="h-4 w-4"
          />
          <AlertTitle
            data-testid="pos-payment-dialog-AlertTitle-2"
            id="pos-payment-dialog-AlertTitle-2"
            className="pos-payment-dialog-AlertTitle-2"
          >
            บันทึกรูปภาพไม่สำเร็จ
          </AlertTitle>
          <AlertDescription
            data-testid="pos-payment-dialog-AlertDescription-2"
            id="pos-payment-dialog-AlertDescription-2"
            className="pos-payment-dialog-AlertDescription-2"
          >
            {slipError}
          </AlertDescription>
        </Alert>
      )}

      {submitError && (
        <Alert
          data-testid="pos-payment-dialog-Alert-3"
          id="pos-payment-dialog-Alert-3"
          className="pos-payment-dialog-Alert-3"
          variant={
            isMissingReference(submitError) ||
            isOrderEndpointMissing(submitError)
              ? "warning"
              : "destructive"
          }
        >
          <RiErrorWarningLine
            data-testid="pos-payment-dialog-RiErrorWarningLine-3"
            id="pos-payment-dialog-RiErrorWarningLine-3"
            className="h-4 w-4"
          />
          <AlertTitle
            data-testid="pos-payment-dialog-AlertTitle-3"
            id="pos-payment-dialog-AlertTitle-3"
            className="pos-payment-dialog-AlertTitle-3"
          >
            {isMissingReference(submitError)
              ? "ข้อมูลอ้างอิงไม่พบ"
              : isOrderEndpointMissing(submitError)
                ? "Endpoint ยังไม่พร้อม"
                : "บันทึกออเดอร์ไม่สำเร็จ"}
          </AlertTitle>
          <AlertDescription
            data-testid="pos-payment-dialog-AlertDescription-3"
            id="pos-payment-dialog-AlertDescription-3"
            className="pos-payment-dialog-AlertDescription-3"
          >
            {orderErrorMessage(submitError, "บันทึกออเดอร์ไม่สำเร็จ")}
          </AlertDescription>
        </Alert>
      )}
    </EntitySheet>
  );
}
