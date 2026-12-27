"use client";

import { useEffect, useState } from "react";
import { RiDownloadLine, RiLoader4Line, RiPrinterLine } from "@remixicon/react";

import { getPaymentSettings } from "@/lib/api/payments";
import type { OrderDetailResponse, PaymentSettings } from "@/types/api";
import {
  downloadOrderReceipt,
  formatReceiptDate,
  moneyPlain,
  receiptCustomerCode,
  receiptDocNo,
  receiptPaymentStatusLabel,
  thaiBahtText,
} from "@/components/orders/order-receipt";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EntitySheet } from "@/components/ui/entity-sheet";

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
  const { order, items } = detail;
  const [settings, setSettings] = useState<PaymentSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDownloadError(null);
    const controller = new AbortController();
    getPaymentSettings(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setSettings(value);
      })
      .catch(() => {
        if (!controller.signal.aborted) setSettings(null);
      });
    return () => controller.abort();
  }, [open]);

  const shopName =
    settings?.promptpay_name.trim() || settings?.bank_owner.trim() || "RAKA";
  const subtotalSatang = Math.max(
    order.items_subtotal_satang,
    order.list_price_total_satang ?? 0,
  );
  const discountSatang = Math.max(0, subtotalSatang - order.revenue_satang);
  const hasDiscount = discountSatang > 0;
  const displaySubTotal = hasDiscount ? subtotalSatang : order.revenue_satang;
  const grandTotal = order.revenue_satang + order.shipping_paid_satang;
  const displayDate = formatReceiptDate(order.sale_day);
  const docNo = receiptDocNo(order.order_no, order.sale_day);

  const totalFooterRows = hasDiscount ? 4 : 3;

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
    const el = document.getElementById("order-receipt-preview");
    if (!el) return;
    const printWin = window.open("", "_blank", "width=900,height=1100");
    if (!printWin) {
      window.print();
      return;
    }
    const styles = Array.from(
      document.querySelectorAll('link[rel="stylesheet"], style'),
    )
      .map((node) => node.outerHTML)
      .join("\n");
    printWin.document.open();
    printWin.document.write(`<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>ใบเสร็จรับเงิน ${docNo}</title>
  ${styles}
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    html, body { background: #fff !important; margin: 0; padding: 0; }
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    #order-receipt-preview {
      max-width: 100% !important;
      width: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      box-shadow: none !important;
    }
  </style>
</head>
<body>${el.outerHTML}</body>
</html>`);
    printWin.document.close();
    printWin.focus();
    window.setTimeout(() => {
      printWin.print();
      printWin.close();
    }, 350);
  }

  return (
    <EntitySheet
      open={open}
      onOpenChange={onOpenChange}
      title={`ใบเสร็จรับเงิน (${order.order_no})`}
      description={`ตัวอย่างใบเสร็จขนาด A4 สำหรับ ${order.customer_name}`}
      size="lg"
      desktopCentered
      footer={{
        secondary: (
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Button
              id="order-receipt-download-btn"
              type="button"
              disabled={busy}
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
        <Alert data-testid="orders-order-receipt-sheet-Alert-1" id="orders-order-receipt-sheet-Alert-1" className="orders-order-receipt-sheet-Alert-1" variant="destructive">
          <AlertTitle data-testid="orders-order-receipt-sheet-AlertTitle-1" id="orders-order-receipt-sheet-AlertTitle-1" className="orders-order-receipt-sheet-AlertTitle-1">ดาวน์โหลดใบเสร็จไม่สำเร็จ</AlertTitle>
          <AlertDescription data-testid="orders-order-receipt-sheet-AlertDescription-1" id="orders-order-receipt-sheet-AlertDescription-1" className="orders-order-receipt-sheet-AlertDescription-1">{downloadError}</AlertDescription>
        </Alert>
      )}

      {/* Compact A4 preview — sharp square table corners & single table for exact line alignment */}
      <div data-testid="orders-order-receipt-sheet-div-1"
        id="order-receipt-preview"
        className="mx-auto w-full max-w-[660px] space-y-2 rounded-none bg-white p-3 text-black shadow-md sm:p-4"
      >
        {/* 1. Top Header Box */}
        <div data-testid="orders-order-receipt-sheet-div-2" id="orders-order-receipt-sheet-div-2" className="rounded-none border border-black px-3 py-2.5 sm:px-4">
          <div data-testid="orders-order-receipt-sheet-div-3" id="orders-order-receipt-sheet-div-3" className="flex flex-wrap items-start justify-between gap-2">
            <div data-testid="orders-order-receipt-sheet-div-4" id="orders-order-receipt-sheet-div-4" className="flex items-start gap-2.5">
              <div data-testid="orders-order-receipt-sheet-div-5" id="orders-order-receipt-sheet-div-5" className="leading-none">
                <p data-testid="orders-order-receipt-sheet-p-1" id="orders-order-receipt-sheet-p-1" className="text-2xl font-bold tracking-tight sm:text-3xl">RAKA</p>
                <p data-testid="orders-order-receipt-sheet-p-2" id="orders-order-receipt-sheet-p-2" className="text-[10px] font-medium text-neutral-600">Gaming Gear</p>
              </div>
              <div data-testid="orders-order-receipt-sheet-div-6" id="orders-order-receipt-sheet-div-6" className="min-w-0">
                <p data-testid="orders-order-receipt-sheet-p-3" id="orders-order-receipt-sheet-p-3" className="text-sm font-semibold">{shopName}</p>
                <p data-testid="orders-order-receipt-sheet-p-4" id="orders-order-receipt-sheet-p-4" className="text-[10px] text-neutral-600">
                  {settings?.bank_name
                    ? `ธนาคาร${settings.bank_name}${settings.bank_account ? ` · เลขที่บัญชี ${settings.bank_account}` : ""}`
                    : "จำหน่ายอุปกรณ์เกมมิ่งเกียร์และคอมพิวเตอร์"}
                </p>
              </div>
            </div>

            <div data-testid="orders-order-receipt-sheet-div-7" id="orders-order-receipt-sheet-div-7" className="rounded-none bg-black px-3 py-1.5 text-center text-white">
              <p data-testid="orders-order-receipt-sheet-p-5" id="orders-order-receipt-sheet-p-5" className="text-xs font-semibold leading-tight">ลูกค้า</p>
              <p data-testid="orders-order-receipt-sheet-p-6" id="orders-order-receipt-sheet-p-6" className="text-[9px] leading-tight text-neutral-200">
                ต้นฉบับสำหรับผู้ซื้อ
              </p>
            </div>
          </div>

          <div data-testid="orders-order-receipt-sheet-div-8" id="orders-order-receipt-sheet-div-8" className="mt-1.5 text-center">
            <p data-testid="orders-order-receipt-sheet-p-7" id="orders-order-receipt-sheet-p-7" className="text-sm font-semibold leading-tight sm:text-base">
              ต้นฉบับใบเสร็จรับเงิน
            </p>
            <p data-testid="orders-order-receipt-sheet-p-8" id="orders-order-receipt-sheet-p-8" className="text-[10px] tracking-wide text-neutral-600">
              RECEIPT ORIGINAL
            </p>
          </div>
        </div>

        {/* 2. Customer & Document Meta Box */}
        <div data-testid="orders-order-receipt-sheet-div-9" id="orders-order-receipt-sheet-div-9" className="grid grid-cols-1 overflow-hidden rounded-none border border-black sm:grid-cols-[1.05fr_1fr]">
          <div data-testid="orders-order-receipt-sheet-div-10" id="orders-order-receipt-sheet-div-10" className="space-y-1 border-b border-black px-3 py-2 text-xs sm:border-b-0 sm:border-r">
            <div data-testid="orders-order-receipt-sheet-div-11" id="orders-order-receipt-sheet-div-11" className="orders-order-receipt-sheet-div-11">
              <p data-testid="orders-order-receipt-sheet-p-9" id="orders-order-receipt-sheet-p-9" className="text-[9px] font-medium text-neutral-600">
                รหัสลูกค้า / Customer Code
              </p>
              <p data-testid="orders-order-receipt-sheet-p-10" id="orders-order-receipt-sheet-p-10" className="font-mono text-[11px]">
                {receiptCustomerCode(order.customer_slug)}
              </p>
            </div>
            <div data-testid="orders-order-receipt-sheet-div-12" id="orders-order-receipt-sheet-div-12" className="orders-order-receipt-sheet-div-12">
              <p data-testid="orders-order-receipt-sheet-p-11" id="orders-order-receipt-sheet-p-11" className="text-[9px] font-medium text-neutral-600">
                ชื่อลูกค้า / Customer Name
              </p>
              <p data-testid="orders-order-receipt-sheet-p-12" id="orders-order-receipt-sheet-p-12" className="text-xs font-medium">{order.customer_name || "-"}</p>
              {order.chat_name && order.chat_name !== order.customer_name && (
                <p data-testid="orders-order-receipt-sheet-p-13" id="orders-order-receipt-sheet-p-13" className="text-[9px] text-neutral-600">(แชท: {order.chat_name})</p>
              )}
            </div>
          </div>

          <div data-testid="orders-order-receipt-sheet-div-13" id="orders-order-receipt-sheet-div-13" className="grid grid-cols-2 text-[11px]">
            <div data-testid="orders-order-receipt-sheet-div-14" id="orders-order-receipt-sheet-div-14" className="border-b border-r border-black px-2.5 py-1.5">
              <p data-testid="orders-order-receipt-sheet-p-14" id="orders-order-receipt-sheet-p-14" className="text-[9px] font-medium text-neutral-600">วันที่ / Date</p>
              <p data-testid="orders-order-receipt-sheet-p-15" id="orders-order-receipt-sheet-p-15" className="font-normal">{displayDate}</p>
            </div>
            <div data-testid="orders-order-receipt-sheet-div-15" id="orders-order-receipt-sheet-div-15" className="border-b border-black px-2.5 py-1.5">
              <p data-testid="orders-order-receipt-sheet-p-16" id="orders-order-receipt-sheet-p-16" className="text-[9px] font-medium text-neutral-600">
                เลขที่ใบเสร็จ / No.
              </p>
              <p data-testid="orders-order-receipt-sheet-p-17" id="orders-order-receipt-sheet-p-17" className="truncate font-normal">{docNo}</p>
            </div>
            <div data-testid="orders-order-receipt-sheet-div-16" id="orders-order-receipt-sheet-div-16" className="border-r border-black px-2.5 py-1.5">
              <p data-testid="orders-order-receipt-sheet-p-18" id="orders-order-receipt-sheet-p-18" className="text-[9px] font-medium text-neutral-600">
                ประเภทการจัดส่ง / Delivery
              </p>
              <p data-testid="orders-order-receipt-sheet-p-19" id="orders-order-receipt-sheet-p-19" className="truncate font-normal">{deliveryChannelLabel || "-"}</p>
            </div>
            <div data-testid="orders-order-receipt-sheet-div-17" id="orders-order-receipt-sheet-div-17" className="px-2.5 py-1.5">
              <p data-testid="orders-order-receipt-sheet-p-20" id="orders-order-receipt-sheet-p-20" className="text-[9px] font-medium text-neutral-600">สถานะ / Status</p>
              <p data-testid="orders-order-receipt-sheet-p-21" id="orders-order-receipt-sheet-p-21" className="font-normal">
                {receiptPaymentStatusLabel(order.payment_status)}
              </p>
            </div>
          </div>
        </div>

        {/* 3. Items Table — SHARP CORNERS (rounded-none) + <tfoot> for pixel-perfect vertical lines */}
        <div data-testid="orders-order-receipt-sheet-div-18" id="orders-order-receipt-sheet-div-18" className="overflow-x-auto border border-black">
          <table data-testid="orders-order-receipt-sheet-table-1" id="orders-order-receipt-sheet-table-1" className="w-full table-fixed border-collapse text-[11px]">
            <thead data-testid="orders-order-receipt-sheet-thead-1" id="orders-order-receipt-sheet-thead-1" className="orders-order-receipt-sheet-thead-1">
              <tr data-testid="orders-order-receipt-sheet-tr-1" id="orders-order-receipt-sheet-tr-1" className="bg-black text-white">
                <th data-testid="orders-order-receipt-sheet-th-1" id="orders-order-receipt-sheet-th-1" className="w-10 border-r border-white/60 px-1 py-1.5 font-medium">
                  ลำดับ
                  <span data-testid="orders-order-receipt-sheet-span-1" id="orders-order-receipt-sheet-span-1" className="block text-[9px] font-normal">No.</span>
                </th>
                <th data-testid="orders-order-receipt-sheet-th-2" id="orders-order-receipt-sheet-th-2" className="hidden w-24 border-r border-white/60 px-1 py-1.5 font-medium sm:table-cell">
                  รหัสสินค้า
                  <span data-testid="orders-order-receipt-sheet-span-2" id="orders-order-receipt-sheet-span-2" className="block text-[9px] font-normal">SKU</span>
                </th>
                <th data-testid="orders-order-receipt-sheet-th-3" id="orders-order-receipt-sheet-th-3" className="border-r border-white/60 px-2 py-1.5 font-medium">
                  รายการ
                  <span data-testid="orders-order-receipt-sheet-span-3" id="orders-order-receipt-sheet-span-3" className="block text-[9px] font-normal">Description</span>
                </th>
                <th data-testid="orders-order-receipt-sheet-th-4" id="orders-order-receipt-sheet-th-4" className="w-12 border-r border-white/60 px-1 py-1.5 font-medium">
                  จำนวน
                  <span data-testid="orders-order-receipt-sheet-span-4" id="orders-order-receipt-sheet-span-4" className="block text-[9px] font-normal">Qty</span>
                </th>
                <th data-testid="orders-order-receipt-sheet-th-5" id="orders-order-receipt-sheet-th-5" className="w-24 border-r border-white/60 px-1 py-1.5 font-medium">
                  ราคา/หน่วย
                  <span data-testid="orders-order-receipt-sheet-span-5" id="orders-order-receipt-sheet-span-5" className="block text-[9px] font-normal">Unit Price</span>
                </th>
                <th data-testid="orders-order-receipt-sheet-th-6" id="orders-order-receipt-sheet-th-6" className="w-24 px-2 py-1.5 font-medium">
                  จำนวนเงิน
                  <span data-testid="orders-order-receipt-sheet-span-6" id="orders-order-receipt-sheet-span-6" className="block text-[9px] font-normal">Amount</span>
                </th>
              </tr>
            </thead>
            <tbody data-testid="orders-order-receipt-sheet-tbody-1" id="orders-order-receipt-sheet-tbody-1" className="orders-order-receipt-sheet-tbody-1">
              {items.map((item, idx) => (
                <tr data-testid="orders-order-receipt-sheet-tr-2" id={`orders-order-receipt-sheet-tr-2-${item.id}`} key={item.id} className="align-top text-xs">
                  <td data-testid="orders-order-receipt-sheet-td-1" id={`orders-order-receipt-sheet-td-1-${item.id}`} className="border-r border-black px-1 py-2 text-center">
                    {idx + 1}
                  </td>
                  <td data-testid="orders-order-receipt-sheet-td-2" id={`orders-order-receipt-sheet-td-2-${item.id}`} className="hidden truncate border-r border-black px-1.5 py-2 text-center text-[10px] text-neutral-600 sm:table-cell">
                    {item.sku || "-"}
                  </td>
                  <td data-testid="orders-order-receipt-sheet-td-3" id={`orders-order-receipt-sheet-td-3-${item.id}`} className="border-r border-black px-2 py-2 font-normal">
                    {item.name}
                  </td>
                  <td data-testid="orders-order-receipt-sheet-td-4" id={`orders-order-receipt-sheet-td-4-${item.id}`} className="border-r border-black px-1 py-2 text-center tabular-nums">
                    {item.qty}
                  </td>
                  <td data-testid="orders-order-receipt-sheet-td-5" id={`orders-order-receipt-sheet-td-5-${item.id}`} className="border-r border-black px-2 py-2 text-right tabular-nums">
                    {moneyPlain(item.unit_price_satang)}
                  </td>
                  <td data-testid="orders-order-receipt-sheet-td-6" id={`orders-order-receipt-sheet-td-6-${item.id}`} className="px-2 py-2 text-right font-medium tabular-nums">
                    {moneyPlain(item.line_price_satang)}
                  </td>
                </tr>
              ))}
              {/* Compact filler row keeping exact vertical dividers */}
              <tr data-testid="orders-order-receipt-sheet-tr-3" id="orders-order-receipt-sheet-tr-3" className="h-20">
                <td data-testid="orders-order-receipt-sheet-td-7" id="orders-order-receipt-sheet-td-7" className="border-r border-black" />
                <td data-testid="orders-order-receipt-sheet-td-8" id="orders-order-receipt-sheet-td-8" className="hidden border-r border-black sm:table-cell" />
                <td data-testid="orders-order-receipt-sheet-td-9" id="orders-order-receipt-sheet-td-9" className="border-r border-black" />
                <td data-testid="orders-order-receipt-sheet-td-10" id="orders-order-receipt-sheet-td-10" className="border-r border-black" />
                <td data-testid="orders-order-receipt-sheet-td-11" id="orders-order-receipt-sheet-td-11" className="border-r border-black" />
                <td data-testid="orders-order-receipt-sheet-td-12" id="orders-order-receipt-sheet-td-12" className="orders-order-receipt-sheet-td-12" />
              </tr>
            </tbody>
            <tfoot data-testid="orders-order-receipt-sheet-tfoot-1" id="orders-order-receipt-sheet-tfoot-1" className="orders-order-receipt-sheet-tfoot-1">
              {/* Sub Total */}
              <tr data-testid="orders-order-receipt-sheet-tr-4" id="orders-order-receipt-sheet-tr-4" className="border-t border-black text-xs">
                <td data-testid="orders-order-receipt-sheet-td-13" id="orders-order-receipt-sheet-td-13"
                  colSpan={4}
                  rowSpan={totalFooterRows - 1}
                  className="hidden border-r border-black px-3 text-center align-middle font-medium sm:table-cell"
                >
                  ({thaiBahtText(grandTotal)})
                </td>
                <td data-testid="orders-order-receipt-sheet-td-14" id="orders-order-receipt-sheet-td-14"
                  colSpan={3}
                  rowSpan={totalFooterRows - 1}
                  className="border-r border-black px-2 text-center align-middle text-[11px] font-medium sm:hidden"
                >
                  ({thaiBahtText(grandTotal)})
                </td>
                <td data-testid="orders-order-receipt-sheet-td-15" id="orders-order-receipt-sheet-td-15" className="border-r border-black px-2 py-1.5">
                  <span data-testid="orders-order-receipt-sheet-span-7" id="orders-order-receipt-sheet-span-7" className="block text-[10px] font-medium leading-tight">
                    รวมเงิน
                  </span>
                  <span data-testid="orders-order-receipt-sheet-span-8" id="orders-order-receipt-sheet-span-8" className="block text-[9px] leading-tight text-neutral-500">
                    Sub Total
                  </span>
                </td>
                <td data-testid="orders-order-receipt-sheet-td-16" id="orders-order-receipt-sheet-td-16" className="px-2 py-1.5 text-right tabular-nums">
                  {moneyPlain(displaySubTotal)}
                </td>
              </tr>
              {hasDiscount && (
                <tr data-testid="orders-order-receipt-sheet-tr-5" id="orders-order-receipt-sheet-tr-5" className="border-t border-black text-xs">
                  <td data-testid="orders-order-receipt-sheet-td-17" id="orders-order-receipt-sheet-td-17" className="border-r border-black px-2 py-1.5">
                    <span data-testid="orders-order-receipt-sheet-span-9" id="orders-order-receipt-sheet-span-9" className="block text-[10px] font-medium leading-tight">
                      ส่วนลด
                    </span>
                    <span data-testid="orders-order-receipt-sheet-span-10" id="orders-order-receipt-sheet-span-10" className="block text-[9px] leading-tight text-neutral-500">
                      Discount
                    </span>
                  </td>
                  <td data-testid="orders-order-receipt-sheet-td-18" id="orders-order-receipt-sheet-td-18" className="px-2 py-1.5 text-right tabular-nums">
                    -{moneyPlain(discountSatang)}
                  </td>
                </tr>
              )}
              <tr data-testid="orders-order-receipt-sheet-tr-6" id="orders-order-receipt-sheet-tr-6" className="border-t border-black text-xs">
                <td data-testid="orders-order-receipt-sheet-td-19" id="orders-order-receipt-sheet-td-19" className="border-r border-black px-2 py-1.5">
                  <span data-testid="orders-order-receipt-sheet-span-11" id="orders-order-receipt-sheet-span-11" className="block text-[10px] font-medium leading-tight">
                    ค่าจัดส่ง
                  </span>
                  <span data-testid="orders-order-receipt-sheet-span-12" id="orders-order-receipt-sheet-span-12" className="block text-[9px] leading-tight text-neutral-500">
                    Shipping
                  </span>
                </td>
                <td data-testid="orders-order-receipt-sheet-td-20" id="orders-order-receipt-sheet-td-20" className="px-2 py-1.5 text-right tabular-nums">
                  {moneyPlain(order.shipping_paid_satang)}
                </td>
              </tr>
              {/* Net Total */}
              <tr data-testid="orders-order-receipt-sheet-tr-7" id="orders-order-receipt-sheet-tr-7" className="border-t border-black text-xs">
                <td data-testid="orders-order-receipt-sheet-td-21" id="orders-order-receipt-sheet-td-21"
                  colSpan={4}
                  className="hidden border-r border-black px-3 py-2 text-[10px] text-neutral-600 sm:table-cell"
                >
                  {order.tracking_no ? `เลขพัสดุ: ${order.tracking_no}` : ""}
                </td>
                <td data-testid="orders-order-receipt-sheet-td-22" id="orders-order-receipt-sheet-td-22"
                  colSpan={3}
                  className="border-r border-black px-2 py-2 text-[10px] text-neutral-600 sm:hidden"
                >
                  {order.tracking_no ? `เลขพัสดุ: ${order.tracking_no}` : ""}
                </td>
                <td data-testid="orders-order-receipt-sheet-td-23" id="orders-order-receipt-sheet-td-23" className="border-r border-black px-2 py-2">
                  <span data-testid="orders-order-receipt-sheet-span-13" id="orders-order-receipt-sheet-span-13" className="block text-[10px] font-semibold leading-tight">
                    จำนวนเงินทั้งสิ้น
                  </span>
                  <span data-testid="orders-order-receipt-sheet-span-14" id="orders-order-receipt-sheet-span-14" className="block text-[9px] leading-tight text-neutral-500">
                    Net Total
                  </span>
                </td>
                <td data-testid="orders-order-receipt-sheet-td-24" id="orders-order-receipt-sheet-td-24" className="px-2 py-2 text-right text-sm font-semibold tabular-nums">
                  {moneyPlain(grandTotal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* 4. Bottom Signatures & Terms Box */}
        <div data-testid="orders-order-receipt-sheet-div-19" id="orders-order-receipt-sheet-div-19" className="grid grid-cols-1 overflow-hidden rounded-none border border-black text-[10px] sm:grid-cols-[1.25fr_1fr]">
          <div data-testid="orders-order-receipt-sheet-div-20" id="orders-order-receipt-sheet-div-20" className="grid grid-cols-2 border-b border-black sm:border-b-0 sm:border-r">
            <div data-testid="orders-order-receipt-sheet-div-21" id="orders-order-receipt-sheet-div-21" className="flex flex-col justify-between border-r border-black text-center">
              <div data-testid="orders-order-receipt-sheet-div-22" id="orders-order-receipt-sheet-div-22" className="border-b border-black px-2 py-1 text-[9px] leading-tight">
                ได้รับสินค้าตามรายการข้างบนนี้
                <br data-testid="orders-order-receipt-sheet-br-1" id="orders-order-receipt-sheet-br-1" className="orders-order-receipt-sheet-br-1" />
                ในสภาพดีครบถ้วนเรียบร้อยแล้ว
              </div>
              <div data-testid="orders-order-receipt-sheet-div-23" id="orders-order-receipt-sheet-div-23" className="px-2 pt-2">
                <p data-testid="orders-order-receipt-sheet-p-22" id="orders-order-receipt-sheet-p-22" className="font-medium">ผู้รับของ</p>
                <p data-testid="orders-order-receipt-sheet-p-23" id="orders-order-receipt-sheet-p-23" className="text-[9px] text-neutral-600">Received By</p>
              </div>
              <div data-testid="orders-order-receipt-sheet-div-24" id="orders-order-receipt-sheet-div-24" className="space-y-1 px-3 pb-2 pt-4 text-[9px] text-neutral-600">
                <p data-testid="orders-order-receipt-sheet-sig-buyer" id="orders-order-receipt-sheet-sig-buyer" className="truncate text-[11px] font-medium text-black">
                  {order.customer_name || "-"}
                </p>
                <p data-testid="orders-order-receipt-sheet-p-24" id="orders-order-receipt-sheet-p-24" className="border-b border-dotted border-black" />
                <p data-testid="orders-order-receipt-sheet-p-25" id="orders-order-receipt-sheet-p-25" className="orders-order-receipt-sheet-p-25">วันที่ {displayDate}</p>
              </div>
            </div>
            <div data-testid="orders-order-receipt-sheet-div-25" id="orders-order-receipt-sheet-div-25" className="flex flex-col justify-between text-center">
              <div data-testid="orders-order-receipt-sheet-div-26" id="orders-order-receipt-sheet-div-26" className="border-b border-black px-2 py-1 text-[11px] font-semibold">
                {shopName}
              </div>
              <div data-testid="orders-order-receipt-sheet-div-27" id="orders-order-receipt-sheet-div-27" className="px-2 pt-2">
                <p data-testid="orders-order-receipt-sheet-p-26" id="orders-order-receipt-sheet-p-26" className="font-medium">ผู้รับเงิน / ผู้ขาย</p>
                <p data-testid="orders-order-receipt-sheet-p-27" id="orders-order-receipt-sheet-p-27" className="text-[9px] text-neutral-600">Authorized Signature</p>
              </div>
              <div data-testid="orders-order-receipt-sheet-div-28" id="orders-order-receipt-sheet-div-28" className="space-y-1 px-3 pb-2 pt-4 text-[9px] text-neutral-600">
                <p data-testid="orders-order-receipt-sheet-sig-seller" id="orders-order-receipt-sheet-sig-seller" className="truncate text-[11px] font-medium text-black">
                  {shopName}
                </p>
                <p data-testid="orders-order-receipt-sheet-p-28" id="orders-order-receipt-sheet-p-28" className="border-b border-dotted border-black" />
                <p data-testid="orders-order-receipt-sheet-p-29" id="orders-order-receipt-sheet-p-29" className="orders-order-receipt-sheet-p-29">วันที่ {displayDate}</p>
              </div>
            </div>
          </div>

          <div data-testid="orders-order-receipt-sheet-div-29" id="orders-order-receipt-sheet-div-29" className="flex flex-col justify-center space-y-2 p-3.5 text-xs leading-relaxed">
            <p data-testid="orders-order-receipt-sheet-p-30" id="orders-order-receipt-sheet-p-30" className="orders-order-receipt-sheet-p-30">• กรรมสิทธิ์สินค้าเป็นของผู้ซื้อต่อเมื่อได้ชำระครบถ้วนเรียบร้อยแล้ว</p>
            <p data-testid="orders-order-receipt-sheet-p-31" id="orders-order-receipt-sheet-p-31" className="orders-order-receipt-sheet-p-31">• เอกสารฉบับนี้ออกโดยระบบอัตโนมัติ</p>
            <p data-testid="orders-order-receipt-sheet-p-32" id="orders-order-receipt-sheet-p-32" className="orders-order-receipt-sheet-p-32">• ขอบคุณที่อุดหนุนครับ</p>
          </div>
        </div>
      </div>
    </EntitySheet>
  );
}
