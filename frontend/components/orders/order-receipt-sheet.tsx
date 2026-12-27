"use client";

import { useEffect, useState } from "react";
import { RiDownloadLine, RiLoader4Line, RiPrinterLine } from "@remixicon/react";

import { getPaymentSettings } from "@/lib/api/payments";
import type { OrderDetailResponse, PaymentSettings } from "@/types/api";
import {
  downloadOrderReceipt,
  receiptDocNo,
  renderOrderReceiptCanvas,
} from "@/components/orders/order-receipt";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EntitySheet } from "@/components/ui/entity-sheet";
import { Skeleton } from "@/components/ui/skeleton";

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

  // Render the exact same A4 canvas used for PNG download so preview is 1:1 WYSIWYG.
  useEffect(() => {
    if (!open || !settingsLoaded) return;
    let cancelled = false;
    setRendering(true);

    renderOrderReceiptCanvas({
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
  }, [open, settingsLoaded, detail, shopName, deliveryChannelLabel, settings]);

  async function handleDownload() {
    setBusy(true);
    setDownloadError(null);
    try {
      await downloadOrderReceipt({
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
    printWin.document.open();
    printWin.document.write(`<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>ใบเสร็จรับเงิน ${docNo}</title>
  <style>
    @page { size: A4 portrait; margin: 0; }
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
      description={`ตัวอย่างใบเสร็จขนาด A4 แบบ 1:1 สำหรับ ${order.customer_name}`}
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
              {busy ? "กำลังสร้างใบเสร็จ..." : "ดาวน์โหลดใบเสร็จ (PNG)"}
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
      {downloadError && (
        <Alert data-testid="orders-order-receipt-sheet-Alert-1" className="orders-order-receipt-sheet-Alert-1" id="order-receipt-error" variant="destructive">
          <AlertTitle data-testid="orders-order-receipt-sheet-AlertTitle-1" className="orders-order-receipt-sheet-AlertTitle-1" id="order-receipt-error-title">เกิดข้อผิดพลาด</AlertTitle>
          <AlertDescription data-testid="orders-order-receipt-sheet-AlertDescription-1" className="orders-order-receipt-sheet-AlertDescription-1" id="order-receipt-error-desc">{downloadError}</AlertDescription>
        </Alert>
      )}

      <div data-testid="orders-order-receipt-sheet-div-1"
        id="order-receipt-preview-wrap"
        className="mx-auto w-full max-w-[600px] border border-border bg-white shadow-md"
      >
        {rendering || !previewUrl ? (
          <Skeleton data-testid="orders-order-receipt-sheet-Skeleton-1" id="order-receipt-skeleton" className="aspect-[1240/1754] w-full rounded-none" />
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
