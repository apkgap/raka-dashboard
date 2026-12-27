"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  RiDownloadLine,
  RiErrorWarningLine,
  RiImageLine,
  RiLoader4Line,
} from "@remixicon/react";

import {
  getPaymentSettings,
  getPromptPayQr,
  paymentSettingsConfigured,
} from "@/lib/api/payments";
import { formatTHB, toDateInput } from "@/lib/format";
import type { OrderDetailResponse, PaymentSettings } from "@/types/api";
import {
  downloadPaymentSlip,
  renderPaymentSlipCanvas,
} from "@/components/pos/payment-slip";
import { Skeleton } from "@/components/ui/skeleton";
import { QrSignCard } from "@/components/pos/qr-sign-card";
import { downloadQrSignPoster } from "@/components/pos/qr-sign-poster";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EntitySheet } from "@/components/ui/entity-sheet";

export function OrderSlipSheet({
  open,
  onOpenChange,
  detail,
  deliveryChannelLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  detail: OrderDetailResponse;
  deliveryChannelLabel: string;
}) {
  const { order, items } = detail;
  const itemSummary = items
    .map((item) => (item.qty > 1 ? `${item.name} ×${item.qty}` : item.name))
    .join(", ");
  const orderTotalSatang = order.revenue_satang + order.shipping_paid_satang;
  const targetAmountSatang =
    order.due_total_satang > 0 ? order.due_total_satang : orderTotalSatang;

  const [amountMode, setAmountMode] = useState<"due" | "total">(
    order.due_total_satang > 0 && order.due_total_satang !== orderTotalSatang
      ? "due"
      : "total",
  );
  const amountSatang =
    amountMode === "due" && order.due_total_satang > 0
      ? order.due_total_satang
      : orderTotalSatang;
  const amountValid = amountSatang >= 1;

  const [settings, setSettings] = useState<PaymentSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [qrPayload, setQrPayload] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"qr" | "slip">("qr");
  const [slipPreviewUrl, setSlipPreviewUrl] = useState<string | null>(null);
  const [slipRendering, setSlipRendering] = useState(false);
  const [posterBusy, setPosterBusy] = useState(false);
  const [slipBusy, setSlipBusy] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrHiResCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setAmountMode(
      order.due_total_satang > 0 && order.due_total_satang !== orderTotalSatang
        ? "due"
        : "total",
    );
    setDownloadError(null);
  }, [open, order.due_total_satang, orderTotalSatang]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const controller = new AbortController();
    setSettingsLoading(true);
    getPaymentSettings(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) {
          setSettings(value);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSettings(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSettingsLoading(false);
        }
      });
    return () => controller.abort();
  }, [open]);

  const promptPayConfigured =
    settings !== null && settings.promptpay_id.trim() !== "";

  useEffect(() => {
    if (!open || !amountValid || !promptPayConfigured) {
      setQrPayload(null);
      setQrError(null);
      setQrLoading(false);
      return;
    }
    const controller = new AbortController();
    setQrLoading(true);
    setQrError(null);
    getPromptPayQr(amountSatang, order.order_no, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) {
          setQrPayload(response.payload);
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setQrPayload(null);
          setQrError(
            err instanceof Error ? err.message : "สร้าง PromptPay QR ไม่สำเร็จ",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setQrLoading(false);
        }
      });
    return () => controller.abort();
  }, [open, amountSatang, amountValid, promptPayConfigured, order.order_no]);

  useEffect(() => {
    const canvas = qrCanvasRef.current;
    if (!canvas || !qrPayload) {
      return;
    }
    void QRCode.toCanvas(canvas, qrPayload, {
      width: 184,
      margin: 2,
      color: { dark: "#000000", light: "#ffffff" },
    }).catch(() => setQrError("ไม่สามารถวาดรูป QR Code ได้"));
  }, [qrPayload]);

  useEffect(() => {
    if (!qrPayload) {
      qrHiResCanvasRef.current = null;
      return;
    }
    const canvas = document.createElement("canvas");
    qrHiResCanvasRef.current = canvas;
    void QRCode.toCanvas(canvas, qrPayload, {
      width: 480,
      margin: 4,
      color: { dark: "#000000", light: "#ffffff" },
    }).catch(() => {
      qrHiResCanvasRef.current = null;
    });
  }, [qrPayload]);

  const recipientDisplay =
    settings?.promptpay_name.trim() || settings?.bank_owner.trim() || "-";
  const promptPayDisplay = settings?.promptpay_id.trim() || "-";
  const bankDisplay = settings?.bank_name.trim() || "-";

  async function handleDownloadPoster() {
    const canvas = qrHiResCanvasRef.current ?? qrCanvasRef.current;
    if (!canvas || !amountValid || !settings) {
      return;
    }
    setPosterBusy(true);
    setDownloadError(null);
    try {
      await downloadQrSignPoster({
        recipientName: recipientDisplay,
        promptPayPhone: promptPayDisplay,
        bankName: bankDisplay,
        buyerName: order.customer_name,
        itemName: itemSummary || undefined,
        amountSatang,
        qrCanvas: canvas,
      });
    } catch (err: unknown) {
      setDownloadError(
        err instanceof Error ? err.message : "บันทึกรูปภาพป้าย QR ไม่สำเร็จ",
      );
    } finally {
      setPosterBusy(false);
    }
  }

  const configured = settings !== null && paymentSettingsConfigured(settings);
  const shopTitle =
    (configured && settings.promptpay_name.trim()) ||
    (configured && settings.bank_owner.trim()) ||
    "RAKA";

  // Keep the payment slip tab preview 1:1 with the exported PNG.
  useEffect(() => {
    if (!open || activeTab !== "slip" || !amountValid) return;
    let cancelled = false;
    setSlipRendering(true);
    renderPaymentSlipCanvas({
      shopName: shopTitle,
      amountSatang,
      qrCanvas: qrHiResCanvasRef.current ?? qrCanvasRef.current,
      bankName: configured ? settings.bank_name : null,
      accountNumber: configured ? settings.bank_account : null,
      accountOwner: configured ? settings.bank_owner : null,
      promptPayName: configured ? settings.promptpay_name : null,
      deliveryChannel: deliveryChannelLabel || "-",
      saleDate: order.sale_day || toDateInput(new Date()),
      reference: order.order_no,
      buyerName: order.customer_name,
      customerSlug: order.customer_slug,
      itemName: itemSummary || null,
    })
      .then(({ canvas }) => {
        if (!cancelled) setSlipPreviewUrl(canvas.toDataURL("image/png"));
      })
      .catch(() => {
        if (!cancelled) setSlipPreviewUrl(null);
      })
      .finally(() => {
        if (!cancelled) setSlipRendering(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    open,
    activeTab,
    amountValid,
    amountSatang,
    configured,
    settings,
    shopTitle,
    deliveryChannelLabel,
    order.sale_day,
    order.order_no,
    order.customer_name,
    order.customer_slug,
    itemSummary,
    qrPayload,
  ]);

  async function handleDownloadSlip() {
    if (!amountValid) {
      return;
    }
    setSlipBusy(true);
    setDownloadError(null);
    try {
      await downloadPaymentSlip({
        shopName: shopTitle,
        amountSatang,
        qrCanvas: qrHiResCanvasRef.current ?? qrCanvasRef.current,
        bankName: configured ? settings.bank_name : null,
        accountNumber: configured ? settings.bank_account : null,
        accountOwner: configured ? settings.bank_owner : null,
        promptPayName: configured ? settings.promptpay_name : null,
        deliveryChannel: deliveryChannelLabel || "-",
        saleDate: order.sale_day || toDateInput(new Date()),
        reference: order.order_no,
        buyerName: order.customer_name,
        customerSlug: order.customer_slug,
        itemName: itemSummary || null,
      });
    } catch (err: unknown) {
      setDownloadError(
        err instanceof Error ? err.message : "บันทึกรูปภาพสลิปไม่สำเร็จ",
      );
    } finally {
      setSlipBusy(false);
    }
  }

  const showAmountToggle =
    order.due_total_satang > 0 && order.due_total_satang !== orderTotalSatang;

  return (
    <EntitySheet
      open={open}
      onOpenChange={onOpenChange}
      title={`ป้าย QR / สลิป (${order.order_no})`}
      description={`${order.customer_name} · ยอดรวม ${formatTHB(targetAmountSatang)}`}
      size="lg"
      desktopCentered
      footer={{
        secondary:
          activeTab === "qr" ? (
            <Button
              type="button"
              disabled={!qrPayload || !amountValid || qrLoading || posterBusy}
              onClick={handleDownloadPoster}
              className="w-full sm:w-auto"
            >
              {posterBusy ? (
                <RiLoader4Line className="h-4 w-4 animate-spin" />
              ) : (
                <RiImageLine className="h-4 w-4" />
              )}
              {posterBusy ? "กำลังสร้างป้าย..." : "ดาวน์โหลดป้าย QR"}
            </Button>
          ) : (
            <Button
              type="button"
              disabled={slipBusy || !amountValid}
              onClick={handleDownloadSlip}
              className="w-full sm:w-auto"
            >
              {slipBusy ? (
                <RiLoader4Line className="h-4 w-4 animate-spin" />
              ) : (
                <RiDownloadLine className="h-4 w-4" />
              )}
              {slipBusy ? "กำลังสร้างสลิป..." : "บันทึกรูปภาพสลิป"}
            </Button>
          ),
        cancelLabel: "ปิดหน้าต่าง",
      }}
    >
      <div data-testid="orders-order-slip-sheet-div-1"
        id="order-slip-sheet-tabs"
        role="tablist"
        aria-label="เลือกรูปแบบป้าย QR หรือสลิป"
        className="mx-auto flex w-fit items-center rounded-md border bg-muted/40 p-0.5 text-xs"
      >
        {(
          [
            { id: "qr", label: "ป้าย QR ชำระเงิน" },
            { id: "slip", label: "สลิปสรุปการโอน" },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button data-testid="orders-order-slip-sheet-button-1"
              id={`order-slip-sheet-tab-${tab.id}`}
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={
                active
                  ? "rounded-sm bg-background px-3 py-1 font-medium text-foreground shadow-sm"
                  : "rounded-sm px-3 py-1 text-muted-foreground transition-colors hover:text-foreground"
              }
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {showAmountToggle && (
        <div data-testid="orders-order-slip-sheet-div-1" id="orders-order-slip-sheet-div-1" className="flex flex-wrap items-center justify-center gap-2">
          <Button data-testid="orders-order-slip-sheet-Button-1" id="orders-order-slip-sheet-Button-1" className="orders-order-slip-sheet-Button-1"
            type="button"
            size="sm"
            variant={amountMode === "due" ? "default" : "outline"}
            onClick={() => setAmountMode("due")}
          >
            ยอดคงค้าง ({formatTHB(order.due_total_satang)})
          </Button>
          <Button data-testid="orders-order-slip-sheet-Button-2" id="orders-order-slip-sheet-Button-2" className="orders-order-slip-sheet-Button-2"
            type="button"
            size="sm"
            variant={amountMode === "total" ? "default" : "outline"}
            onClick={() => setAmountMode("total")}
          >
            ยอดรวมออเดอร์ ({formatTHB(orderTotalSatang)})
          </Button>
        </div>
      )}

      {qrError && (
        <Alert data-testid="orders-order-slip-sheet-Alert-1" id="orders-order-slip-sheet-Alert-1" className="orders-order-slip-sheet-Alert-1" variant="destructive">
          <RiErrorWarningLine data-testid="orders-order-slip-sheet-RiErrorWarningLine-1" id="orders-order-slip-sheet-RiErrorWarningLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="orders-order-slip-sheet-AlertTitle-1" id="orders-order-slip-sheet-AlertTitle-1" className="orders-order-slip-sheet-AlertTitle-1">สร้าง QR ไม่สำเร็จ</AlertTitle>
          <AlertDescription data-testid="orders-order-slip-sheet-AlertDescription-1" id="orders-order-slip-sheet-AlertDescription-1" className="orders-order-slip-sheet-AlertDescription-1">{qrError}</AlertDescription>
        </Alert>
      )}

      <div data-testid="orders-order-slip-sheet-div-2" id="orders-order-slip-sheet-div-2" className={activeTab === "qr" ? "block" : "hidden"}>
        <QrSignCard
          qrCanvasRef={qrCanvasRef}
          qrPayload={qrPayload}
          amountSatang={amountSatang}
          amountValid={amountValid}
          recipientName={recipientDisplay}
          promptPayPhone={promptPayDisplay}
          bankName={bankDisplay}
          buyerName={order.customer_name}
          itemName={itemSummary || undefined}
          loading={settingsLoading || qrLoading}
          promptPayConfigured={promptPayConfigured}
        />
      </div>

      {activeTab === "slip" && (
        <div data-testid="orders-order-slip-sheet-div-3"
          id="order-slip-preview-wrap"
          className="mx-auto w-full max-w-[440px] border border-border bg-white shadow-md"
        >
          {slipRendering || !slipPreviewUrl ? (
            <Skeleton data-testid="orders-order-slip-sheet-Skeleton-1" id="order-slip-skeleton" className="aspect-[720/1160] w-full rounded-none" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img data-testid="orders-order-slip-sheet-img-1"
              id="order-slip-preview-img"
              src={slipPreviewUrl}
              alt="ตัวอย่างสลิปสรุปการโอน"
              className="block h-auto w-full"
            />
          )}
        </div>
      )}

      {downloadError && (
        <Alert data-testid="orders-order-slip-sheet-Alert-2" id="orders-order-slip-sheet-Alert-2" className="orders-order-slip-sheet-Alert-2" variant="destructive">
          <RiErrorWarningLine data-testid="orders-order-slip-sheet-RiErrorWarningLine-2" id="orders-order-slip-sheet-RiErrorWarningLine-2" className="h-4 w-4" />
          <AlertTitle data-testid="orders-order-slip-sheet-AlertTitle-2" id="orders-order-slip-sheet-AlertTitle-2" className="orders-order-slip-sheet-AlertTitle-2">บันทึกรูปภาพไม่สำเร็จ</AlertTitle>
          <AlertDescription data-testid="orders-order-slip-sheet-AlertDescription-2" id="orders-order-slip-sheet-AlertDescription-2" className="orders-order-slip-sheet-AlertDescription-2">{downloadError}</AlertDescription>
        </Alert>
      )}
    </EntitySheet>
  );
}
