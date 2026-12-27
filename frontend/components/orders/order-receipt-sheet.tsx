"use client";

import { useEffect, useState } from "react";
import { RiDownloadLine, RiLoader4Line, RiPrinterLine } from "@remixicon/react";

import { getPaymentSettings } from "@/lib/api/payments";
import type { OrderDetailResponse, PaymentSettings } from "@/types/api";
import {
  downloadOrderReceipt,
  downloadThermalReceipt,
  receiptDocNo,
  renderOrderReceiptCanvas,
  renderThermalReceiptCanvas,
} from "@/components/orders/order-receipt";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EntitySheet } from "@/components/ui/entity-sheet";
import { Skeleton } from "@/components/ui/skeleton";

type ReceiptFormat = "a4" | "thermal80";

export function OrderReceiptSheet({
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
  const { order } = detail;
  const [format, setFormat] = useState<ReceiptFormat>("a4");
  const [settings, setSettings] = useState<PaymentSettings | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const docNo = receiptDocNo(order.order_no, order.sale_day);

  useEffect(() => {
    if (!open) return;
    setDownloadError(null);
    setSettingsLoaded(false);
    const controller = new AbortController();
    getPaymentSettings(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setSettings(value);
      })
      .catch(() => {
        if (!controller.signal.aborted) setSettings(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setSettingsLoaded(true);
      });
    return () => controller.abort();
  }, [open]);

  const shopName =
    settings?.promptpay_name.trim() || settings?.bank_owner.trim() || "RAKA";

  // Render exact 1:1 canvas for the active receipt size (A4 or 80mm thermal).
  useEffect(() => {
    if (!open || !settingsLoaded) return;
    let cancelled = false;
    setRendering(true);

    const runner =
      format === "thermal80"
        ? renderThermalReceiptCanvas
        : renderOrderReceiptCanvas;

    runner({
      detail,
      shopName,
      deliveryChannelLabel,
      settings,
    })
      .then(({ canvas }) => {
        if (!cancelled) {
          setPreviewUrl(canvas.toDataURL("image/png"));
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setPreviewUrl(null);
          setDownloadError(
            err instanceof Error ? err.message : "สร้างตัวอย่างใบเสร็จไม่สำเร็จ",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, settingsLoaded, format, detail, shopName, deliveryChannelLabel, settings]);

  async function handleDownload() {
    setBusy(true);
    setDownloadError(null);
    try {
      const fn =
        format === "thermal80" ? downloadThermalReceipt : downloadOrderReceipt;
      await fn({
        detail,
        shopName,
        deliveryChannelLabel,
        settings,
      });
    } catch (err: unknown) {
      setDownloadError(
        err instanceof Error ? err.message : "ดาวน์โหลดใบเสร็จไม่สำเร็จ",
      );
    } finally {
      setBusy(false);
    }
  }

  function handlePrint() {
    if (!previewUrl) return;
    const printWin = window.open("", "_blank", "width=900,height=1100");
    if (!printWin) {
      window.print();
      return;
    }
    const pageCss =
      format === "thermal80"
        ? "@page { size: 80mm auto; margin: 2mm; }"
        : "@page { size: A4 portrait; margin: 0; }";
    printWin.document.open();
    printWin.document.write(`<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>ใบเสร็จรับเงิน ${docNo}</title>
  <style>
    ${pageCss}
    html, body { margin: 0; padding: 0; background: #fff; }
    img { display: block; width: 100%; height: auto; }
  </style>
</head>
<body><img src="${previewUrl}" alt="ใบเสร็จรับเงิน ${docNo}" /></body>
</html>`);
    printWin.document.close();
    printWin.focus();
    window.setTimeout(() => {
      printWin.print();
      printWin.close();
    }, 300);
  }

  return (
    <EntitySheet
      open={open}
      onOpenChange={onOpenChange}
      title={`ใบเสร็จรับเงิน (${docNo})`}
      description={
        format === "thermal80"
          ? `สลิปเครื่องพิมพ์ความร้อน 80mm แบบ 1:1 สำหรับ ${order.customer_name}`
          : `ใบเสร็จขนาด A4 แบบ 1:1 สำหรับ ${order.customer_name}`
      }
      size="lg"
      desktopCentered
      footer={{
        secondary: (
          <div id="order-receipt-actions" className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Button
              id="order-receipt-download-btn"
              type="button"
              disabled={busy || !previewUrl}
              onClick={handleDownload}
              className="flex-1 sm:flex-none"
            >
              {busy ? (
                <RiLoader4Line className="h-4 w-4 animate-spin" />
              ) : (
                <RiDownloadLine className="h-4 w-4" />
              )}
              {busy
                ? "กำลังสร้างใบเสร็จ..."
                : format === "thermal80"
                  ? "ดาวน์โหลด 80mm (PNG)"
                  : "ดาวน์โหลด A4 (PNG)"}
            </Button>
            <Button
              id="order-receipt-print-btn"
              type="button"
              variant="outline"
              disabled={!previewUrl}
              onClick={handlePrint}
              className="flex-1 sm:flex-none"
            >
              <RiPrinterLine className="h-4 w-4" />
              พิมพ์ / PDF
            </Button>
          </div>
        ),
        cancelLabel: "ปิดหน้าต่าง",
      }}
    >
      <div data-testid="orders-order-receipt-sheet-div-1"
        id="order-receipt-format-tabs"
        role="tablist"
        aria-label="เลือกรูปแบบใบเสร็จ"
        className="mx-auto flex w-fit items-center rounded-md border bg-muted/40 p-0.5 text-xs"
      >
        {(
          [
            { id: "a4", label: "A4 ทางการ" },
            { id: "thermal80", label: "80mm เครื่องพิมพ์ใบเสร็จ" },
          ] as const
        ).map((tab) => {
          const active = format === tab.id;
          return (
            <button data-testid="orders-order-receipt-sheet-button-1"
              id={`order-receipt-format-${tab.id}`}
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFormat(tab.id)}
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

      {downloadError && (
        <Alert data-testid="orders-order-receipt-sheet-Alert-1" className="orders-order-receipt-sheet-Alert-1" id="order-receipt-error" variant="destructive">
          <AlertTitle data-testid="orders-order-receipt-sheet-AlertTitle-1" className="orders-order-receipt-sheet-AlertTitle-1" id="order-receipt-error-title">เกิดข้อผิดพลาด</AlertTitle>
          <AlertDescription data-testid="orders-order-receipt-sheet-AlertDescription-1" className="orders-order-receipt-sheet-AlertDescription-1" id="order-receipt-error-desc">{downloadError}</AlertDescription>
        </Alert>
      )}

      <div data-testid="orders-order-receipt-sheet-div-2"
        id="order-receipt-preview-wrap"
        className={
          format === "thermal80"
            ? "mx-auto w-full max-w-[340px] border border-border bg-white shadow-md"
            : "mx-auto w-full max-w-[600px] border border-border bg-white shadow-md"
        }
      >
        {rendering || !previewUrl ? (
          <Skeleton data-testid="orders-order-receipt-sheet-Skeleton-1"
            id="order-receipt-skeleton"
            className={
              format === "thermal80"
                ? "aspect-[576/860] w-full rounded-none"
                : "aspect-[1240/1754] w-full rounded-none"
            }
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img data-testid="orders-order-receipt-sheet-img-1"
            id="order-receipt-preview-img"
            src={previewUrl}
            alt={`ตัวอย่างใบเสร็จรับเงิน ${docNo}`}
            className="block h-auto w-full"
          />
        )}
      </div>
    </EntitySheet>
  );
}
