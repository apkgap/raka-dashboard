"use client";

import { useEffect, useState } from "react";
import { RiDownloadLine, RiLoader4Line, RiPrinterLine } from "@remixicon/react";

import { getPaymentSettings } from "@/lib/api/payments";
import { formatTHB } from "@/lib/format";
import type { OrderDetailResponse, PaymentSettings } from "@/types/api";
import {
  downloadOrderReceipt,
  formatReceiptDate,
  receiptPaymentStatusLabel,
  thaiBahtText,
} from "@/components/orders/order-receipt";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EntitySheet } from "@/components/ui/entity-sheet";

function moneyPlain(satang: number): string {
  return (satang / 100).toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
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
  const grandTotal = order.revenue_satang + order.shipping_paid_satang;
  const paidSatang = Math.max(0, grandTotal - order.due_total_satang);
  const displayDate = formatReceiptDate(order.sale_day);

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

  return (
    <EntitySheet
      open={open}
      onOpenChange={onOpenChange}
      title={`ใบเสร็จรับเงิน (${order.order_no})`}
      description={`ตัวอย่างใบเสร็จแบบทางการสำหรับ ${order.customer_name}`}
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
              onClick={() => window.print()}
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

      {/* Formal Thai business receipt preview */}
      <div data-testid="orders-order-receipt-sheet-div-1"
        id="order-receipt-preview"
        className="mx-auto w-full max-w-[600px] overflow-hidden rounded-lg border border-slate-200 bg-white text-slate-900 shadow-md"
      >
        {/* Top navy accent bar */}
        <div data-testid="orders-order-receipt-sheet-div-2" id="orders-order-receipt-sheet-div-2" className="h-2.5 w-full bg-slate-900" />

        <div data-testid="orders-order-receipt-sheet-div-3" id="orders-order-receipt-sheet-div-3" className="space-y-4 p-5 sm:p-7">
          {/* Header */}
          <div data-testid="orders-order-receipt-sheet-div-4" id="orders-order-receipt-sheet-div-4" className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-slate-900 pb-4">
            <div data-testid="orders-order-receipt-sheet-div-5" id="orders-order-receipt-sheet-div-5" className="flex items-center gap-3">
              <div data-testid="orders-order-receipt-sheet-div-6" id="orders-order-receipt-sheet-div-6" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-slate-900 text-lg font-bold text-white">
                R
              </div>
              <div data-testid="orders-order-receipt-sheet-div-7" id="orders-order-receipt-sheet-div-7" className="min-w-0">
                <h3 data-testid="orders-order-receipt-sheet-h3-1" id="orders-order-receipt-sheet-h3-1" className="text-lg font-bold leading-tight text-slate-900">
                  {shopName}
                </h3>
                <p data-testid="orders-order-receipt-sheet-p-1" id="orders-order-receipt-sheet-p-1" className="text-[11px] text-slate-500">
                  {settings?.bank_name
                    ? `ธนาคาร${settings.bank_name}${settings.bank_account ? ` · ${settings.bank_account}` : ""}`
                    : "ร้านจำหน่ายเกมมิ่งเกียร์และอุปกรณ์คอมพิวเตอร์"}
                </p>
              </div>
            </div>
            <div data-testid="orders-order-receipt-sheet-div-8" id="orders-order-receipt-sheet-div-8" className="text-left sm:text-right">
              <p data-testid="orders-order-receipt-sheet-p-2" id="orders-order-receipt-sheet-p-2" className="text-xl font-bold leading-tight text-slate-900">
                ใบเสร็จรับเงิน
              </p>
              <p data-testid="orders-order-receipt-sheet-p-3" id="orders-order-receipt-sheet-p-3" className="text-[11px] font-medium tracking-wide text-slate-500">
                OFFICIAL RECEIPT · ต้นฉบับ
              </p>
            </div>
          </div>

          {/* Document metadata strip */}
          <div data-testid="orders-order-receipt-sheet-div-9" id="orders-order-receipt-sheet-div-9" className="grid grid-cols-1 gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-3">
            <div data-testid="orders-order-receipt-sheet-div-10" id="orders-order-receipt-sheet-div-10" className="orders-order-receipt-sheet-div-10">
              <p data-testid="orders-order-receipt-sheet-p-4" id="orders-order-receipt-sheet-p-4" className="text-[10px] text-slate-500">เลขที่เอกสาร / No.</p>
              <p data-testid="orders-order-receipt-sheet-p-5" id="orders-order-receipt-sheet-p-5" className="font-semibold text-slate-900">{order.order_no}</p>
            </div>
            <div data-testid="orders-order-receipt-sheet-div-11" id="orders-order-receipt-sheet-div-11" className="orders-order-receipt-sheet-div-11">
              <p data-testid="orders-order-receipt-sheet-p-6" id="orders-order-receipt-sheet-p-6" className="text-[10px] text-slate-500">วันที่ออกใบเสร็จ / Date</p>
              <p data-testid="orders-order-receipt-sheet-p-7" id="orders-order-receipt-sheet-p-7" className="font-semibold text-slate-900">{displayDate}</p>
            </div>
            <div data-testid="orders-order-receipt-sheet-div-12" id="orders-order-receipt-sheet-div-12" className="orders-order-receipt-sheet-div-12">
              <p data-testid="orders-order-receipt-sheet-p-8" id="orders-order-receipt-sheet-p-8" className="text-[10px] text-slate-500">สถานะชำระเงิน / Status</p>
              <p data-testid="orders-order-receipt-sheet-p-9" id="orders-order-receipt-sheet-p-9"
                className={
                  order.payment_status === "paid"
                    ? "font-semibold text-emerald-700"
                    : "font-semibold text-amber-700"
                }
              >
                {receiptPaymentStatusLabel(order.payment_status)}
              </p>
            </div>
          </div>

          {/* Customer & Delivery boxes */}
          <div data-testid="orders-order-receipt-sheet-div-13" id="orders-order-receipt-sheet-div-13" className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div data-testid="orders-order-receipt-sheet-div-14" id="orders-order-receipt-sheet-div-14" className="rounded-md border border-slate-300 p-3">
              <p data-testid="orders-order-receipt-sheet-p-10" id="orders-order-receipt-sheet-p-10" className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                ข้อมูลลูกค้า / CUSTOMER
              </p>
              <p data-testid="orders-order-receipt-sheet-p-11" id="orders-order-receipt-sheet-p-11" className="mt-1 text-sm font-semibold text-slate-900">
                {order.customer_name || "-"}
              </p>
              <p data-testid="orders-order-receipt-sheet-p-12" id="orders-order-receipt-sheet-p-12" className="text-[11px] text-slate-600">
                {order.chat_name ? `ชื่อแชท: ${order.chat_name}` : "ลูกค้าทั่วไป"}
              </p>
            </div>
            <div data-testid="orders-order-receipt-sheet-div-15" id="orders-order-receipt-sheet-div-15" className="rounded-md border border-slate-300 p-3">
              <p data-testid="orders-order-receipt-sheet-p-13" id="orders-order-receipt-sheet-p-13" className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                การจัดส่ง / DELIVERY
              </p>
              <p data-testid="orders-order-receipt-sheet-p-14" id="orders-order-receipt-sheet-p-14" className="mt-1 font-medium text-slate-900">
                ช่องทาง: {deliveryChannelLabel || "-"}
              </p>
              <p data-testid="orders-order-receipt-sheet-p-15" id="orders-order-receipt-sheet-p-15" className="text-[11px] text-slate-600">
                เลขพัสดุ: {order.tracking_no || "-"}
              </p>
            </div>
          </div>

          {/* Numbered itemized table */}
          <div data-testid="orders-order-receipt-sheet-div-16" id="orders-order-receipt-sheet-div-16" className="overflow-x-auto rounded-md border border-slate-300">
            <table data-testid="orders-order-receipt-sheet-table-1" id="orders-order-receipt-sheet-table-1" className="w-full text-xs">
              <thead data-testid="orders-order-receipt-sheet-thead-1" id="orders-order-receipt-sheet-thead-1" className="bg-slate-900 text-white">
                <tr data-testid="orders-order-receipt-sheet-tr-1" id="orders-order-receipt-sheet-tr-1" className="orders-order-receipt-sheet-tr-1">
                  <th data-testid="orders-order-receipt-sheet-th-1" id="orders-order-receipt-sheet-th-1" className="w-9 px-2 py-2 text-center font-semibold">#</th>
                  <th data-testid="orders-order-receipt-sheet-th-2" id="orders-order-receipt-sheet-th-2" className="px-2.5 py-2 text-left font-semibold">
                    รายการสินค้า
                  </th>
                  <th data-testid="orders-order-receipt-sheet-th-3" id="orders-order-receipt-sheet-th-3" className="px-2 py-2 text-right font-semibold">จำนวน</th>
                  <th data-testid="orders-order-receipt-sheet-th-4" id="orders-order-receipt-sheet-th-4" className="hidden px-2 py-2 text-right font-semibold sm:table-cell">
                    ราคา/หน่วย
                  </th>
                  <th data-testid="orders-order-receipt-sheet-th-5" id="orders-order-receipt-sheet-th-5" className="px-2.5 py-2 text-right font-semibold">
                    จำนวนเงิน
                  </th>
                </tr>
              </thead>
              <tbody data-testid="orders-order-receipt-sheet-tbody-1" id="orders-order-receipt-sheet-tbody-1" className="divide-y divide-slate-200">
                {items.map((item, idx) => (
                  <tr data-testid="orders-order-receipt-sheet-tr-2" id={`orders-order-receipt-sheet-tr-2-${item.id}`}
                    key={item.id}
                    className={idx % 2 === 1 ? "bg-slate-50/70" : "bg-white"}
                  >
                    <td data-testid="orders-order-receipt-sheet-td-1" id={`orders-order-receipt-sheet-td-1-${item.id}`} className="px-2 py-2 text-center text-slate-500">
                      {idx + 1}
                    </td>
                    <td data-testid="orders-order-receipt-sheet-td-2" id={`orders-order-receipt-sheet-td-2-${item.id}`} className="px-2.5 py-2 font-medium text-slate-900">
                      {item.name}
                    </td>
                    <td data-testid="orders-order-receipt-sheet-td-3" id={`orders-order-receipt-sheet-td-3-${item.id}`} className="px-2 py-2 text-right tabular-nums text-slate-700">
                      {item.qty}
                    </td>
                    <td data-testid="orders-order-receipt-sheet-td-4" id={`orders-order-receipt-sheet-td-4-${item.id}`} className="hidden px-2 py-2 text-right tabular-nums text-slate-600 sm:table-cell">
                      {moneyPlain(item.unit_price_satang)}
                    </td>
                    <td data-testid="orders-order-receipt-sheet-td-5" id={`orders-order-receipt-sheet-td-5-${item.id}`} className="px-2.5 py-2 text-right font-semibold tabular-nums text-slate-900">
                      {moneyPlain(item.line_price_satang)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Thai Baht text + Totals */}
          <div data-testid="orders-order-receipt-sheet-div-17" id="orders-order-receipt-sheet-div-17" className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_240px]">
            <div data-testid="orders-order-receipt-sheet-div-18" id="orders-order-receipt-sheet-div-18" className="flex flex-col justify-center rounded-md border border-slate-300 bg-slate-50 p-3 text-xs">
              <p data-testid="orders-order-receipt-sheet-p-16" id="orders-order-receipt-sheet-p-16" className="text-[10px] font-medium text-slate-500">
                จำนวนเงินรวมสุทธิ (ตัวอักษร)
              </p>
              <p data-testid="orders-order-receipt-sheet-p-17" id="orders-order-receipt-sheet-p-17" className="mt-1 font-semibold text-slate-900">
                ({thaiBahtText(grandTotal)})
              </p>
            </div>
            <div data-testid="orders-order-receipt-sheet-div-19" id="orders-order-receipt-sheet-div-19" className="space-y-1.5 text-xs">
              <div data-testid="orders-order-receipt-sheet-div-20" id="orders-order-receipt-sheet-div-20" className="flex justify-between px-2 text-slate-600">
                <span data-testid="orders-order-receipt-sheet-span-1" id="orders-order-receipt-sheet-span-1" className="orders-order-receipt-sheet-span-1">รวมเป็นเงิน</span>
                <span data-testid="orders-order-receipt-sheet-span-2" id="orders-order-receipt-sheet-span-2" className="tabular-nums">{formatTHB(order.revenue_satang)}</span>
              </div>
              <div data-testid="orders-order-receipt-sheet-div-21" id="orders-order-receipt-sheet-div-21" className="flex justify-between px-2 text-slate-600">
                <span data-testid="orders-order-receipt-sheet-span-3" id="orders-order-receipt-sheet-span-3" className="orders-order-receipt-sheet-span-3">ค่าจัดส่ง</span>
                <span data-testid="orders-order-receipt-sheet-span-4" id="orders-order-receipt-sheet-span-4" className="tabular-nums">
                  {formatTHB(order.shipping_paid_satang)}
                </span>
              </div>
              <div data-testid="orders-order-receipt-sheet-div-22" id="orders-order-receipt-sheet-div-22" className="flex items-center justify-between rounded-sm bg-slate-900 px-2.5 py-2 text-sm font-bold text-white">
                <span data-testid="orders-order-receipt-sheet-span-5" id="orders-order-receipt-sheet-span-5" className="orders-order-receipt-sheet-span-5">ยอดเงินสุทธิ</span>
                <span data-testid="orders-order-receipt-sheet-span-6" id="orders-order-receipt-sheet-span-6" className="tabular-nums">{formatTHB(grandTotal)}</span>
              </div>
              <div data-testid="orders-order-receipt-sheet-div-23" id="orders-order-receipt-sheet-div-23" className="flex justify-between px-2 text-emerald-700">
                <span data-testid="orders-order-receipt-sheet-span-7" id="orders-order-receipt-sheet-span-7" className="orders-order-receipt-sheet-span-7">ชำระแล้ว</span>
                <span data-testid="orders-order-receipt-sheet-span-8" id="orders-order-receipt-sheet-span-8" className="font-semibold tabular-nums">
                  {formatTHB(paidSatang)}
                </span>
              </div>
              {order.due_total_satang > 0 && (
                <div data-testid="orders-order-receipt-sheet-div-24" id="orders-order-receipt-sheet-div-24" className="flex justify-between px-2 text-red-600">
                  <span data-testid="orders-order-receipt-sheet-span-9" id="orders-order-receipt-sheet-span-9" className="orders-order-receipt-sheet-span-9">คงค้างชำระ</span>
                  <span data-testid="orders-order-receipt-sheet-span-10" id="orders-order-receipt-sheet-span-10" className="font-semibold tabular-nums">
                    {formatTHB(order.due_total_satang)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Signature lines */}
          <div data-testid="orders-order-receipt-sheet-div-25" id="orders-order-receipt-sheet-div-25" className="grid grid-cols-2 gap-6 border-t border-slate-200 pt-8 text-center text-[11px]">
            <div data-testid="orders-order-receipt-sheet-div-26" id="orders-order-receipt-sheet-div-26" className="orders-order-receipt-sheet-div-26">
              <div data-testid="orders-order-receipt-sheet-div-27" id="orders-order-receipt-sheet-div-27" className="mx-auto mb-1.5 w-32 border-b border-slate-400" />
              <p data-testid="orders-order-receipt-sheet-p-18" id="orders-order-receipt-sheet-p-18" className="font-medium text-slate-900">
                ({order.customer_name || "ผู้ซื้อ"})
              </p>
              <p data-testid="orders-order-receipt-sheet-p-19" id="orders-order-receipt-sheet-p-19" className="text-slate-500">ผู้ซื้อ / ผู้รับสินค้า</p>
            </div>
            <div data-testid="orders-order-receipt-sheet-div-28" id="orders-order-receipt-sheet-div-28" className="orders-order-receipt-sheet-div-28">
              <div data-testid="orders-order-receipt-sheet-div-29" id="orders-order-receipt-sheet-div-29" className="mx-auto mb-1.5 w-32 border-b border-slate-400" />
              <p data-testid="orders-order-receipt-sheet-p-20" id="orders-order-receipt-sheet-p-20" className="font-medium text-slate-900">({shopName})</p>
              <p data-testid="orders-order-receipt-sheet-p-21" id="orders-order-receipt-sheet-p-21" className="text-slate-500">ผู้รับเงิน / ผู้ขาย</p>
            </div>
          </div>

          <p data-testid="orders-order-receipt-sheet-p-22" id="orders-order-receipt-sheet-p-22" className="pt-2 text-center text-[10px] text-slate-400">
            ขอบคุณที่ไว้วางใจและอุดหนุนสินค้ากับเราครับ · เอกสารฉบับนี้ออกโดยระบบอัตโนมัติ
          </p>
        </div>
      </div>
    </EntitySheet>
  );
}
