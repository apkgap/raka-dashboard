"use client";

import { useEffect, useState } from "react";
import { RiDownloadLine, RiLoader4Line } from "@remixicon/react";

import { getPaymentSettings } from "@/lib/api/payments";
import { formatDate, formatTHB } from "@/lib/format";
import type { OrderDetailResponse, PaymentSettings } from "@/types/api";
import { downloadOrderReceipt } from "@/components/orders/order-receipt";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EntitySheet } from "@/components/ui/entity-sheet";

function paymentStatusLabel(status: string): string {
  switch (status) {
    case "paid":
      return "ชำระครบแล้ว";
    case "partial":
      return "ชำระบางส่วน / มัดจำ";
    case "unpaid":
      return "ยังไม่ชำระ";
    case "refunded":
      return "คืนเงินแล้ว";
    default:
      return status;
  }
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
    settings?.promptpay_name.trim() ||
    settings?.bank_owner.trim() ||
    "RAKA";
  const grandTotal = order.revenue_satang + order.shipping_paid_satang;
  const displayDate = /^\d{4}-\d{2}-\d{2}$/.test(order.sale_day)
    ? formatDate(`${order.sale_day}T00:00:00`)
    : formatDate(order.sale_day);

  async function handleDownload() {
    setBusy(true);
    setDownloadError(null);
    try {
      await downloadOrderReceipt({
        detail,
        shopName,
        deliveryChannelLabel,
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
      description={`ตัวอย่างใบเสร็จสำหรับ ${order.customer_name}`}
      size="lg"
      desktopCentered
      footer={{
        secondary: (
          <Button
            id="order-receipt-download-btn"
            type="button"
            disabled={busy}
            onClick={handleDownload}
            className="w-full sm:w-auto"
          >
            {busy ? (
              <RiLoader4Line className="h-4 w-4 animate-spin" />
            ) : (
              <RiDownloadLine className="h-4 w-4" />
            )}
            {busy ? "กำลังสร้างใบเสร็จ..." : "ดาวน์โหลดใบเสร็จ (PNG)"}
          </Button>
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

      {/* Live HTML receipt preview matching the exported PNG */}
      <div data-testid="orders-order-receipt-sheet-div-1"
        id="order-receipt-preview"
        className="mx-auto w-full max-w-[520px] rounded-lg border border-zinc-200 bg-white p-5 text-zinc-900 shadow-sm sm:p-7"
      >
        <div data-testid="orders-order-receipt-sheet-div-2" id="orders-order-receipt-sheet-div-2" className="border-b border-zinc-200 pb-4 text-center">
          <h3 data-testid="orders-order-receipt-sheet-h3-1" id="orders-order-receipt-sheet-h3-1" className="text-xl font-bold tracking-tight">{shopName}</h3>
          <p data-testid="orders-order-receipt-sheet-p-1" id="orders-order-receipt-sheet-p-1" className="text-xs text-zinc-500">ใบเสร็จรับเงิน / RECEIPT</p>
        </div>

        <div data-testid="orders-order-receipt-sheet-div-3" id="orders-order-receipt-sheet-div-3" className="mt-4 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
          <div data-testid="orders-order-receipt-sheet-div-4" id="orders-order-receipt-sheet-div-4" className="orders-order-receipt-sheet-div-4">
            <p data-testid="orders-order-receipt-sheet-p-2" id="orders-order-receipt-sheet-p-2" className="text-zinc-500">เลขที่ออเดอร์</p>
            <p data-testid="orders-order-receipt-sheet-p-3" id="orders-order-receipt-sheet-p-3" className="font-medium">{order.order_no}</p>
          </div>
          <div data-testid="orders-order-receipt-sheet-div-5" id="orders-order-receipt-sheet-div-5" className="orders-order-receipt-sheet-div-5">
            <p data-testid="orders-order-receipt-sheet-p-4" id="orders-order-receipt-sheet-p-4" className="text-zinc-500">วันที่ขาย</p>
            <p data-testid="orders-order-receipt-sheet-p-5" id="orders-order-receipt-sheet-p-5" className="font-medium">{displayDate}</p>
          </div>
          <div data-testid="orders-order-receipt-sheet-div-6" id="orders-order-receipt-sheet-div-6" className="orders-order-receipt-sheet-div-6">
            <p data-testid="orders-order-receipt-sheet-p-6" id="orders-order-receipt-sheet-p-6" className="text-zinc-500">ลูกค้า</p>
            <p data-testid="orders-order-receipt-sheet-p-7" id="orders-order-receipt-sheet-p-7" className="font-medium">{order.customer_name || "-"}</p>
          </div>
          <div data-testid="orders-order-receipt-sheet-div-7" id="orders-order-receipt-sheet-div-7" className="orders-order-receipt-sheet-div-7">
            <p data-testid="orders-order-receipt-sheet-p-8" id="orders-order-receipt-sheet-p-8" className="text-zinc-500">สถานะชำระเงิน</p>
            <p data-testid="orders-order-receipt-sheet-p-9" id="orders-order-receipt-sheet-p-9" className="font-medium">{paymentStatusLabel(order.payment_status)}</p>
          </div>
          <div data-testid="orders-order-receipt-sheet-div-8" id="orders-order-receipt-sheet-div-8" className="orders-order-receipt-sheet-div-8">
            <p data-testid="orders-order-receipt-sheet-p-10" id="orders-order-receipt-sheet-p-10" className="text-zinc-500">ช่องทางจัดส่ง</p>
            <p data-testid="orders-order-receipt-sheet-p-11" id="orders-order-receipt-sheet-p-11" className="font-medium">{deliveryChannelLabel || "-"}</p>
          </div>
          <div data-testid="orders-order-receipt-sheet-div-9" id="orders-order-receipt-sheet-div-9" className="orders-order-receipt-sheet-div-9">
            <p data-testid="orders-order-receipt-sheet-p-12" id="orders-order-receipt-sheet-p-12" className="text-zinc-500">เลขพัสดุ</p>
            <p data-testid="orders-order-receipt-sheet-p-13" id="orders-order-receipt-sheet-p-13" className="font-medium">{order.tracking_no || "-"}</p>
          </div>
        </div>

        <div data-testid="orders-order-receipt-sheet-div-10" id="orders-order-receipt-sheet-div-10" className="mt-5 overflow-hidden rounded-md border border-zinc-200">
          <table data-testid="orders-order-receipt-sheet-table-1" id="orders-order-receipt-sheet-table-1" className="w-full text-xs">
            <thead data-testid="orders-order-receipt-sheet-thead-1" id="orders-order-receipt-sheet-thead-1" className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
              <tr data-testid="orders-order-receipt-sheet-tr-1" id="orders-order-receipt-sheet-tr-1" className="orders-order-receipt-sheet-tr-1">
                <th data-testid="orders-order-receipt-sheet-th-1" id="orders-order-receipt-sheet-th-1" className="px-2.5 py-2 text-left font-semibold">รายการสินค้า</th>
                <th data-testid="orders-order-receipt-sheet-th-2" id="orders-order-receipt-sheet-th-2" className="px-2 py-2 text-right font-semibold">จำนวน</th>
                <th data-testid="orders-order-receipt-sheet-th-3" id="orders-order-receipt-sheet-th-3" className="px-2.5 py-2 text-right font-semibold">รวม</th>
              </tr>
            </thead>
            <tbody data-testid="orders-order-receipt-sheet-tbody-1" id="orders-order-receipt-sheet-tbody-1" className="divide-y divide-zinc-100">
              {items.map((item) => (
                <tr data-testid="orders-order-receipt-sheet-tr-2" id={`orders-order-receipt-sheet-tr-2-${item.id}`} className="orders-order-receipt-sheet-tr-2" key={item.id}>
                  <td data-testid="orders-order-receipt-sheet-td-1" id={`orders-order-receipt-sheet-td-1-${item.id}`} className="px-2.5 py-2">
                    <p data-testid="orders-order-receipt-sheet-p-14" id={`orders-order-receipt-sheet-p-14-${item.id}`} className="font-medium text-zinc-900">{item.name}</p>
                    <p data-testid="orders-order-receipt-sheet-p-15" id={`orders-order-receipt-sheet-p-15-${item.id}`} className="text-[11px] text-zinc-500">
                      {formatTHB(item.unit_price_satang)} / ชิ้น
                    </p>
                  </td>
                  <td data-testid="orders-order-receipt-sheet-td-2" id={`orders-order-receipt-sheet-td-2-${item.id}`} className="px-2 py-2 text-right tabular-nums text-zinc-700">
                    {item.qty}
                  </td>
                  <td data-testid="orders-order-receipt-sheet-td-3" id={`orders-order-receipt-sheet-td-3-${item.id}`} className="px-2.5 py-2 text-right font-medium tabular-nums">
                    {formatTHB(item.line_price_satang)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div data-testid="orders-order-receipt-sheet-div-11" id="orders-order-receipt-sheet-div-11" className="mt-4 ml-auto max-w-[260px] space-y-1.5 text-xs">
          <div data-testid="orders-order-receipt-sheet-div-12" id="orders-order-receipt-sheet-div-12" className="flex justify-between text-zinc-600">
            <span data-testid="orders-order-receipt-sheet-span-1" id="orders-order-receipt-sheet-span-1" className="orders-order-receipt-sheet-span-1">ยอดรวมสินค้า</span>
            <span data-testid="orders-order-receipt-sheet-span-2" id="orders-order-receipt-sheet-span-2" className="tabular-nums">{formatTHB(order.revenue_satang)}</span>
          </div>
          <div data-testid="orders-order-receipt-sheet-div-13" id="orders-order-receipt-sheet-div-13" className="flex justify-between text-zinc-600">
            <span data-testid="orders-order-receipt-sheet-span-3" id="orders-order-receipt-sheet-span-3" className="orders-order-receipt-sheet-span-3">ค่าจัดส่ง</span>
            <span data-testid="orders-order-receipt-sheet-span-4" id="orders-order-receipt-sheet-span-4" className="tabular-nums">{formatTHB(order.shipping_paid_satang)}</span>
          </div>
          <div data-testid="orders-order-receipt-sheet-div-14" id="orders-order-receipt-sheet-div-14" className="flex justify-between border-t border-zinc-900 pt-2 text-sm font-bold">
            <span data-testid="orders-order-receipt-sheet-span-5" id="orders-order-receipt-sheet-span-5" className="orders-order-receipt-sheet-span-5">ยอดสุทธิ</span>
            <span data-testid="orders-order-receipt-sheet-span-6" id="orders-order-receipt-sheet-span-6" className="tabular-nums">{formatTHB(grandTotal)}</span>
          </div>
          <div data-testid="orders-order-receipt-sheet-div-15" id="orders-order-receipt-sheet-div-15" className="flex justify-between text-emerald-700">
            <span data-testid="orders-order-receipt-sheet-span-7" id="orders-order-receipt-sheet-span-7" className="orders-order-receipt-sheet-span-7">ชำระแล้ว</span>
            <span data-testid="orders-order-receipt-sheet-span-8" id="orders-order-receipt-sheet-span-8" className="font-medium tabular-nums">
              {formatTHB(Math.max(0, grandTotal - order.due_total_satang))}
            </span>
          </div>
          {order.due_total_satang > 0 && (
            <div data-testid="orders-order-receipt-sheet-div-16" id="orders-order-receipt-sheet-div-16" className="flex justify-between text-red-600">
              <span data-testid="orders-order-receipt-sheet-span-9" id="orders-order-receipt-sheet-span-9" className="orders-order-receipt-sheet-span-9">คงค้างชำระ</span>
              <span data-testid="orders-order-receipt-sheet-span-10" id="orders-order-receipt-sheet-span-10" className="font-medium tabular-nums">
                {formatTHB(order.due_total_satang)}
              </span>
            </div>
          )}
        </div>

        <p data-testid="orders-order-receipt-sheet-p-16" id="orders-order-receipt-sheet-p-16" className="mt-6 text-center text-[11px] text-zinc-400">
          ขอบคุณที่อุดหนุนครับ 🙏
        </p>
      </div>
    </EntitySheet>
  );
}
