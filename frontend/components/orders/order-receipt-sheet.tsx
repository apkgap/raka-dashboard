"use client";

import { useEffect, useState, useRef } from "react";
import { RiDownloadLine, RiLoader4Line, RiPrinterLine } from "@remixicon/react";

import { getPaymentSettings } from "@/lib/api/payments";
import { getWarrantyPolicy, type WarrantyPolicy } from "@/lib/api/warranty";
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

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function warrantySectionNumber(title: string, fallbackIndex: number): string {
  const match = title.match(/^\s*(\d+)/);
  return match ? match[1] : String(fallbackIndex + 1);
}

function formatThaiDocDate(value?: string | null): string {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("th-TH", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function buildWarrantyPageCss(): string {
  return `
    .warranty-page {
      page-break-before: always;
      break-before: page;
      box-sizing: border-box;
      padding: 10mm 13mm;
      font-family: system-ui, -apple-system, "Segoe UI", "Noto Sans Thai", "Sarabun", sans-serif;
      color: #171717;
      background: #fff;
    }
    .warranty-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      border-bottom: 1px solid #171717;
      padding-bottom: 8px;
    }
    .warranty-header h1 {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
      color: #0a0a0a;
    }
    .warranty-shop {
      margin: 2px 0 0;
      font-size: 11px;
      color: #404040;
    }
    .warranty-meta {
      text-align: right;
      font-size: 9.5px;
      line-height: 1.4;
      color: #525252;
    }
    .warranty-meta p { margin: 0; }
    .warranty-intro {
      margin: 10px 0 0;
      font-size: 10.5px;
      line-height: 1.48;
      color: #262626;
    }
    .warranty-sections {
      margin-top: 11px;
    }
    .warranty-section {
      margin-bottom: 9px;
      break-inside: avoid;
    }
    .warranty-section h2 {
      margin: 0;
      font-size: 11.5px;
      font-weight: 600;
      color: #0a0a0a;
    }
    .warranty-section ol {
      list-style: none;
      margin: 4px 0 0;
      padding: 0;
      font-size: 10px;
      line-height: 1.44;
      color: #262626;
    }
    .warranty-section li {
      display: grid;
      grid-template-columns: 28px minmax(0, 1fr);
      margin-bottom: 2px;
    }
    .warranty-footer {
      margin-top: 12px;
      border-top: 1px solid #d4d4d4;
      padding-top: 7px;
      font-size: 9.5px;
      line-height: 1.4;
      color: #404040;
      break-inside: avoid;
    }
    .warranty-footer p { margin: 2px 0; }
    .warranty-footer-ref { margin-top: 5px; font-size: 9px; color: #737373; }
  `;
}

function buildWarrantyPageHtml(policy: WarrantyPolicy, orderDocNo: string): string {
  const sectionsHtml = (policy.sections ?? [])
    .map((sec, idx) => {
      const num = warrantySectionNumber(sec.title, idx);
      const itemsHtml = (sec.items ?? [])
        .map(
          (item, itemIdx) =>
            `<li><span>${num}.${itemIdx + 1}.</span><span>${escapeHtml(item)}</span></li>`,
        )
        .join("");
      return `<section class="warranty-section"><h2>${escapeHtml(sec.title)}</h2><ol>${itemsHtml}</ol></section>`;
    })
    .join("");

  return `
    <article class="warranty-page">
      <header class="warranty-header">
        <div>
          <h1>${escapeHtml(policy.doc_title)}</h1>
          <p class="warranty-shop">${escapeHtml(policy.shop_name)}</p>
        </div>
        <div class="warranty-meta">
          <p>รหัสเอกสาร: ${escapeHtml(policy.doc_code)}</p>
          <p>อ้างอิงออเดอร์: ${escapeHtml(orderDocNo)}</p>
          <p>ระยะเวลารับประกัน: ${policy.warranty_days} วัน</p>
        </div>
      </header>
      ${policy.intro_text ? `<p class="warranty-intro">${escapeHtml(policy.intro_text)}</p>` : ""}
      <div class="warranty-sections">${sectionsHtml}</div>
      <footer class="warranty-footer">
        ${policy.footer_note ? `<p>${escapeHtml(policy.footer_note)}</p>` : ""}
        ${policy.contact_text ? `<p>${escapeHtml(policy.contact_text)}</p>` : ""}
        <p class="warranty-footer-ref">${escapeHtml(policy.shop_name)} · ${escapeHtml(policy.doc_code)} · ออกเอกสารเมื่อ ${escapeHtml(formatThaiDocDate(null))}</p>
      </footer>
    </article>`;
}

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
  const [warranty, setWarranty] = useState<WarrantyPolicy | null>(null);
  const [includeWarranty, setIncludeWarranty] = useState(true);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const docNo = receiptDocNo(order.order_no, order.sale_day);

  const autoPrint = useRef(false);
  useEffect(() => {
    // Only the tab that just saved this order should open the print dialog.
    const key = "pos-receipt:" + order.order_no;
    try {
      const created = Number(sessionStorage.getItem(key));
      if (!created) return;
      sessionStorage.removeItem(key);
      if (Date.now() - created > 120000) return;
    } catch {
      return;
    }
    autoPrint.current = true;
    setFormat("a4");
    onOpenChange(true);
  }, [order.order_no, onOpenChange]);

  useEffect(() => {
    if (
      !open ||
      !autoPrint.current ||
      !previewUrl ||
      rendering ||
      !settingsLoaded
    )
      return;
    // Print the rendered receipt alone, without opening a second browser tab.
    const frame = document.createElement("iframe");
    frame.title = "ใบเสร็จรับเงิน";
    frame.style.cssText =
      "position:fixed;left:-10000px;width:794px;height:1123px;border:0";
    document.body.appendChild(frame);
    const target = frame.contentWindow;
    if (!target) {
      frame.remove();
      autoPrint.current = false;
      setDownloadError("เปิดหน้าพิมพ์ไม่ได้ กรุณากดพิมพ์อีกครั้ง");
      return;
    }
    const doc = target.document;
    doc.title = "ใบเสร็จรับเงิน " + docNo;
    const style = doc.createElement("style");
    style.textContent =
      "@page{size:A4 portrait;margin:0}body{margin:0;background:#fff}img{display:block;width:100%;max-height:296.8mm;object-fit:contain}" +
      (includeWarranty && warranty ? buildWarrantyPageCss() : "");
    doc.head.appendChild(style);
    const image = doc.createElement("img");
    image.alt = doc.title;
    doc.body.appendChild(image);
    if (includeWarranty && warranty) {
      doc.body.insertAdjacentHTML("beforeend", buildWarrantyPageHtml(warranty, docNo));
    }
    let cancelled = false;
    const fail = () => {
      if (cancelled) return;
      autoPrint.current = false;
      setDownloadError("เปิดหน้าพิมพ์ไม่ได้ กรุณากดพิมพ์อีกครั้ง");
    };
    image.onerror = fail;
    image.onload = () => {
      if (cancelled || !autoPrint.current) return;
      autoPrint.current = false;
      target.onafterprint = () => {
        if (!cancelled) onOpenChange(false);
      };
      try {
        target.focus();
        target.print();
      } catch {
        fail();
      }
    };
    image.src = previewUrl;
    return () => {
      cancelled = true;
      frame.remove();
    };
  }, [open, previewUrl, rendering, settingsLoaded, docNo, onOpenChange, includeWarranty, warranty]);

  useEffect(() => {
    if (!open) {
      setPreviewUrl(null);
      setSettingsLoaded(false);
      return;
    }
    setDownloadError(null);
    setSettingsLoaded(false);
    const controller = new AbortController();
    Promise.all([
      getPaymentSettings(controller.signal).catch(() => null),
      getWarrantyPolicy().catch(() => null),
    ])
      .then(([payVal, warVal]) => {
        if (!controller.signal.aborted) {
          setSettings(payVal);
          setWarranty(warVal);
        }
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
            err instanceof Error
              ? err.message
              : "สร้างตัวอย่างใบเสร็จไม่สำเร็จ",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    open,
    settingsLoaded,
    format,
    detail,
    shopName,
    deliveryChannelLabel,
    settings,
  ]);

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
    const attachWarranty = format === "a4" && includeWarranty && warranty !== null;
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
    ${attachWarranty ? buildWarrantyPageCss() : ""}
  </style>
</head>
<body><img src="${previewUrl}" alt="ใบเสร็จรับเงิน ${docNo}" />${attachWarranty && warranty ? buildWarrantyPageHtml(warranty, docNo) : ""}</body>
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
          <div
            id="order-receipt-actions"
            className="flex w-full flex-wrap gap-2 sm:w-auto"
          >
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
      <div
        data-testid="orders-order-receipt-sheet-div-1"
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
            <button
              data-testid="orders-order-receipt-sheet-button-1"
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

      {format === "a4" && warranty && (
        <label
          htmlFor="order-receipt-include-warranty"
          className="mx-auto flex w-fit cursor-pointer items-center gap-2 text-xs text-muted-foreground"
        >
          <input
            id="order-receipt-include-warranty"
            type="checkbox"
            checked={includeWarranty}
            onChange={(e) => setIncludeWarranty(e.target.checked)}
            className="h-3.5 w-3.5 accent-primary"
          />
          แนบเงื่อนไขการรับประกัน {warranty.warranty_days} วัน (หน้า 2) เมื่อพิมพ์ / PDF
        </label>
      )}

      {downloadError && (
        <Alert
          data-testid="orders-order-receipt-sheet-Alert-1"
          className="orders-order-receipt-sheet-Alert-1"
          id="order-receipt-error"
          variant="destructive"
        >
          <AlertTitle
            data-testid="orders-order-receipt-sheet-AlertTitle-1"
            className="orders-order-receipt-sheet-AlertTitle-1"
            id="order-receipt-error-title"
          >
            เกิดข้อผิดพลาด
          </AlertTitle>
          <AlertDescription
            data-testid="orders-order-receipt-sheet-AlertDescription-1"
            className="orders-order-receipt-sheet-AlertDescription-1"
            id="order-receipt-error-desc"
          >
            {downloadError}
          </AlertDescription>
        </Alert>
      )}

      <div
        data-testid="orders-order-receipt-sheet-div-2"
        id="order-receipt-preview-wrap"
        className={
          format === "thermal80"
            ? "mx-auto w-full max-w-[340px] border border-border bg-white shadow-md"
            : "mx-auto w-full max-w-[600px] border border-border bg-white shadow-md"
        }
      >
        {rendering || !previewUrl ? (
          <Skeleton
            data-testid="orders-order-receipt-sheet-Skeleton-1"
            id="order-receipt-skeleton"
            className={
              format === "thermal80"
                ? "aspect-[576/860] w-full rounded-none"
                : "aspect-[1240/1754] w-full rounded-none"
            }
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            data-testid="orders-order-receipt-sheet-img-1"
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
