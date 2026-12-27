import { formatDate, formatTHB } from "@/lib/format";
import type { OrderDetailResponse } from "@/types/api";

const WIDTH = 800;
const PADDING = 56;
const CONTENT_W = WIDTH - PADDING * 2;
const FONT_FAMILY = '"Kanit", "Tahoma", sans-serif';

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [text];
}

function displayDate(saleDay: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(saleDay)) {
    return formatDate(`${saleDay}T00:00:00`);
  }
  return formatDate(saleDay);
}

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

async function waitForFonts() {
  if (typeof document !== "undefined" && document.fonts) {
    try {
      await document.fonts.ready;
    } catch {
      // Fall back to system Thai font if needed.
    }
  }
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("สร้างไฟล์รูปภาพใบเสร็จไม่สำเร็จ"));
    }, "image/png");
  });
}

export async function downloadOrderReceipt({
  detail,
  shopName,
  deliveryChannelLabel,
}: {
  detail: OrderDetailResponse;
  shopName: string;
  deliveryChannelLabel: string;
}): Promise<void> {
  await waitForFonts();
  const { order, items } = detail;

  // Measure height dynamically so long item lists never clip.
  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d");
  if (!mctx) {
    throw new Error("เบราว์เซอร์นี้ไม่รองรับการสร้างรูปภาพใบเสร็จ");
  }
  mctx.font = `500 20px ${FONT_FAMILY}`;
  const nameColW = 360;
  const wrappedItems = items.map((item) => ({
    item,
    lines: wrapLines(mctx, item.name, nameColW),
  }));
  const itemsHeight = wrappedItems.reduce(
    (sum, entry) => sum + Math.max(1, entry.lines.length) * 28 + 18,
    0,
  );
  const grandTotal = order.revenue_satang + order.shipping_paid_satang;
  const hasDue = order.due_total_satang > 0;
  const height = 470 + itemsHeight + 210 + (hasDue ? 38 : 0);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("เบราว์เซอร์นี้ไม่รองรับการสร้างรูปภาพใบเสร็จ");
  }

  // Background + subtle border
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.strokeStyle = "#e5e7eb";
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, WIDTH - 40, height - 40);

  // Header
  ctx.textAlign = "center";
  ctx.fillStyle = "#111827";
  ctx.font = `700 36px ${FONT_FAMILY}`;
  ctx.fillText(shopName || "RAKA", WIDTH / 2, 86);

  ctx.fillStyle = "#6b7280";
  ctx.font = `400 20px ${FONT_FAMILY}`;
  ctx.fillText("ใบเสร็จรับเงิน / RECEIPT", WIDTH / 2, 120);

  // Divider
  ctx.strokeStyle = "#e5e7eb";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PADDING, 148);
  ctx.lineTo(WIDTH - PADDING, 148);
  ctx.stroke();

  // Order metadata grid (2 columns)
  const leftX = PADDING;
  const rightX = WIDTH / 2 + 20;
  const drawMeta = (label: string, value: string, x: number, y: number) => {
    ctx.textAlign = "left";
    ctx.fillStyle = "#6b7280";
    ctx.font = `400 16px ${FONT_FAMILY}`;
    ctx.fillText(label, x, y);
    ctx.fillStyle = "#111827";
    ctx.font = `500 20px ${FONT_FAMILY}`;
    ctx.fillText(value, x, y + 26);
  };

  drawMeta("เลขที่ออเดอร์", order.order_no, leftX, 184);
  drawMeta("วันที่ขาย", displayDate(order.sale_day), rightX, 184);
  drawMeta("ลูกค้า", order.customer_name || "-", leftX, 248);
  drawMeta("สถานะชำระเงิน", paymentStatusLabel(order.payment_status), rightX, 248);
  drawMeta("ช่องทางจัดส่ง", deliveryChannelLabel || "-", leftX, 312);
  drawMeta("เลขพัสดุ", order.tracking_no || "-", rightX, 312);

  // Items header
  const tableTop = 378;
  ctx.fillStyle = "#f9fafb";
  ctx.fillRect(PADDING, tableTop, CONTENT_W, 44);
  ctx.strokeStyle = "#e5e7eb";
  ctx.strokeRect(PADDING, tableTop, CONTENT_W, 44);

  ctx.fillStyle = "#374151";
  ctx.font = `600 17px ${FONT_FAMILY}`;
  ctx.textAlign = "left";
  ctx.fillText("รายการสินค้า", PADDING + 14, tableTop + 28);
  ctx.textAlign = "right";
  ctx.fillText("จำนวน", PADDING + 455, tableTop + 28);
  ctx.fillText("ราคา/ชิ้น", PADDING + 568, tableTop + 28);
  ctx.fillText("รวม", WIDTH - PADDING - 14, tableTop + 28);

  // Items rows
  let y = tableTop + 72;
  for (const { item, lines } of wrappedItems) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#111827";
    ctx.font = `500 19px ${FONT_FAMILY}`;
    lines.forEach((line, idx) => {
      ctx.fillText(line, PADDING + 14, y + idx * 28);
    });

    ctx.textAlign = "right";
    ctx.font = `400 19px ${FONT_FAMILY}`;
    ctx.fillStyle = "#374151";
    ctx.fillText(String(item.qty), PADDING + 455, y);
    ctx.fillText(formatTHB(item.unit_price_satang).replace(" บาท", ""), PADDING + 568, y);
    ctx.fillStyle = "#111827";
    ctx.font = `500 19px ${FONT_FAMILY}`;
    ctx.fillText(formatTHB(item.line_price_satang).replace(" บาท", ""), WIDTH - PADDING - 14, y);

    y += Math.max(1, lines.length) * 28 + 18;
    ctx.strokeStyle = "#f3f4f6";
    ctx.beginPath();
    ctx.moveTo(PADDING, y - 12);
    ctx.lineTo(WIDTH - PADDING, y - 12);
    ctx.stroke();
  }

  // Totals block
  const drawTotalRow = (
    label: string,
    value: string,
    rowY: number,
    bold = false,
    color = "#111827",
  ) => {
    ctx.textAlign = "left";
    ctx.fillStyle = bold ? "#111827" : "#4b5563";
    ctx.font = `${bold ? 700 : 400} ${bold ? 24 : 19}px ${FONT_FAMILY}`;
    ctx.fillText(label, WIDTH / 2 - 20, rowY);

    ctx.textAlign = "right";
    ctx.fillStyle = color;
    ctx.font = `${bold ? 700 : 500} ${bold ? 24 : 19}px ${FONT_FAMILY}`;
    ctx.fillText(value, WIDTH - PADDING - 14, rowY);
  };

  let ty = y + 20;
  drawTotalRow("ยอดรวมสินค้า", formatTHB(order.revenue_satang), ty);
  ty += 34;
  drawTotalRow("ค่าจัดส่ง", formatTHB(order.shipping_paid_satang), ty);
  ty += 16;

  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(WIDTH / 2 - 20, ty);
  ctx.lineTo(WIDTH - PADDING, ty);
  ctx.stroke();
  ty += 36;

  drawTotalRow("ยอดสุทธิ", formatTHB(grandTotal), ty, true);
  ty += 36;
  const paidSatang = Math.max(0, grandTotal - order.due_total_satang);
  drawTotalRow("ชำระแล้ว", formatTHB(paidSatang), ty, false, "#059669");
  if (hasDue) {
    ty += 34;
    drawTotalRow("คงค้างชำระ", formatTHB(order.due_total_satang), ty, false, "#dc2626");
  }

  // Footer
  ctx.textAlign = "center";
  ctx.fillStyle = "#9ca3af";
  ctx.font = `400 16px ${FONT_FAMILY}`;
  ctx.fillText("ขอบคุณที่อุดหนุนครับ 🙏", WIDTH / 2, height - 44);

  const blob = await canvasToBlob(canvas);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `receipt-${order.order_no}.png`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
