import { formatDate } from "@/lib/format";
import type { OrderDetailResponse, PaymentSettings } from "@/types/api";

const THAI_DIGITS = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const THAI_POS = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];

function readThaiInt(n: number): string {
  if (n === 0) return "";
  if (n >= 1_000_000) {
    return `${readThaiInt(Math.floor(n / 1_000_000))}ล้าน${readThaiInt(n % 1_000_000)}`;
  }
  const s = String(n);
  let out = "";
  for (let i = 0; i < s.length; i += 1) {
    const d = Number(s[i]);
    const pos = s.length - 1 - i;
    if (d === 0) continue;
    if (pos === 1 && d === 1) {
      out += "สิบ";
    } else if (pos === 1 && d === 2) {
      out += "ยี่สิบ";
    } else if (pos === 0 && d === 1 && s.length > 1) {
      out += "เอ็ด";
    } else {
      out += `${THAI_DIGITS[d]}${THAI_POS[pos]}`;
    }
  }
  return out;
}

export function thaiBahtText(satang: number): string {
  const abs = Math.max(0, Math.round(satang));
  const baht = Math.floor(abs / 100);
  const st = abs % 100;
  if (baht === 0 && st === 0) return "ศูนย์บาทถ้วน";
  const bahtPart = baht > 0 ? `${readThaiInt(baht)}บาท` : "";
  const stPart = st > 0 ? `${readThaiInt(st)}สตางค์` : "ถ้วน";
  return `${bahtPart}${stPart}`;
}

export function formatReceiptDate(saleDay: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(saleDay)) {
    return formatDate(`${saleDay}T00:00:00`);
  }
  return formatDate(saleDay);
}

export function receiptPaymentStatusLabel(status: string): string {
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

export function moneyPlain(satang: number): string {
  return (satang / 100).toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Masked display code for customer-facing receipts.
 * Never prints the real `customers.slug` URL key or raw `customer_id`.
 */
export function receiptCustomerCode(slug: string | null | undefined): string {
  if (!slug) return "-";
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < slug.length; i += 1) {
    const ch = slug.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b);
  }
  const code = ((h1 ^ h2) >>> 0).toString(36).toUpperCase().padStart(6, "0").slice(-6);
  return `RK-${code}`;
}

/**
 * Masked receipt document number for customer-facing receipts.
 * Never prints the real `orders.order_no` URL key.
 */
export function receiptDocNo(orderNo: string, saleDay: string): string {
  const ymd = /^\d{4}-\d{2}-\d{2}$/.test(saleDay)
    ? saleDay.slice(2).replace(/-/g, "")
    : "000000";
  let h1 = 0x811c9dc5;
  let h2 = 0x5bd1e995;
  for (let i = 0; i < orderNo.length; i += 1) {
    const ch = orderNo.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i * 7), 0x27d4eb2d);
  }
  const suffix = ((h1 ^ h2) >>> 0).toString(36).toUpperCase().padStart(5, "0").slice(-5);
  return `INV-${ymd}-${suffix}`;
}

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

async function waitForFonts() {
  if (typeof document !== "undefined" && document.fonts) {
    try {
      await document.fonts.ready;
    } catch {
      // Fallback font renders Thai cleanly.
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

// Compact A4 1-page proportions (1240 x 1754)
const WIDTH = 1240;
const HEIGHT = 1754;
const M = 56;
const CW = WIDTH - M * 2;
const FONT = '"Kanit", "Tahoma", sans-serif';
const BLACK = "#000000";
const GRAY = "#4b5563";

export async function renderOrderReceiptCanvas({
  detail,
  shopName,
  deliveryChannelLabel,
  settings,
}: {
  detail: OrderDetailResponse;
  shopName: string;
  deliveryChannelLabel: string;
  settings?: PaymentSettings | null;
}): Promise<{ canvas: HTMLCanvasElement; docNo: string }> {
  await waitForFonts();
  const { order, items } = detail;
  const subtotalSatang = Math.max(
    order.items_subtotal_satang,
    order.list_price_total_satang ?? 0,
  );
  const discountSatang = Math.max(0, subtotalSatang - order.revenue_satang);
  const displaySubTotal = discountSatang > 0 ? subtotalSatang : order.revenue_satang;
  const grandTotal = order.revenue_satang + order.shipping_paid_satang;
  const dateText = formatReceiptDate(order.sale_day);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("เบราว์เซอร์นี้ไม่รองรับการสร้างรูปภาพใบเสร็จ");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.strokeStyle = BLACK;
  ctx.lineWidth = 1.5;

  // 1. Header box (compact, sharp corners)
  const hY = 52;
  const hH = 186;
  ctx.strokeRect(M, hY, CW, hH);

  ctx.textAlign = "left";
  ctx.fillStyle = BLACK;
  ctx.font = `700 56px ${FONT}`;
  ctx.fillText("RAKA", M + 32, hY + 80);
  ctx.font = `500 18px ${FONT}`;
  ctx.fillStyle = GRAY;
  ctx.fillText("Gaming Gear", M + 34, hY + 106);

  ctx.fillStyle = BLACK;
  ctx.font = `600 24px ${FONT}`;
  ctx.fillText(shopName || "RAKA", M + 225, hY + 62);
  ctx.font = `400 17px ${FONT}`;
  ctx.fillStyle = GRAY;
  const contactLine = [
    settings?.bank_name ? `ธนาคาร${settings.bank_name}` : "",
    settings?.bank_account ? `เลขที่บัญชี ${settings.bank_account}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  ctx.fillText(
    contactLine || "จำหน่ายอุปกรณ์เกมมิ่งเกียร์และคอมพิวเตอร์",
    M + 225,
    hY + 92,
  );

  ctx.textAlign = "center";
  ctx.fillStyle = BLACK;
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText("ต้นฉบับใบเสร็จรับเงิน", WIDTH / 2, hY + 144);
  ctx.font = `400 16px ${FONT}`;
  ctx.fillText("RECEIPT ORIGINAL", WIDTH / 2, hY + 168);

  const pillW = 196;
  const pillH = 78;
  const pillX = WIDTH - M - pillW - 24;
  const pillY = hY + 54;
  ctx.fillStyle = BLACK;
  ctx.fillRect(pillX, pillY, pillW, pillH);
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText("ลูกค้า", pillX + pillW / 2, pillY + 38);
  ctx.font = `400 15px ${FONT}`;
  ctx.fillText("ต้นฉบับสำหรับผู้ซื้อ", pillX + pillW / 2, pillY + 62);

  // 2. Customer & Meta box (compact, sharp corners)
  const mY = hY + hH + 16;
  const mH = 166;
  ctx.strokeRect(M, mY, CW, mH);

  const splitX = M + Math.round(CW * 0.5);
  const rightMidX = splitX + Math.round((WIDTH - M - splitX) / 2);
  const rowLineY = mY + 83;
  ctx.beginPath();
  ctx.moveTo(splitX, mY);
  ctx.lineTo(splitX, mY + mH);
  ctx.moveTo(splitX, rowLineY);
  ctx.lineTo(WIDTH - M, rowLineY);
  ctx.moveTo(rightMidX, mY);
  ctx.lineTo(rightMidX, mY + mH);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = BLACK;
  ctx.font = `500 15px ${FONT}`;
  ctx.fillText("รหัสลูกค้า / Customer Code", M + 24, mY + 32);
  ctx.font = `400 19px ${FONT}`;
  ctx.fillText(receiptCustomerCode(order.customer_slug), M + 24, mY + 60);

  ctx.font = `500 15px ${FONT}`;
  ctx.fillText("ชื่อลูกค้า / Customer Name", M + 24, mY + 104);
  ctx.font = `500 21px ${FONT}`;
  ctx.fillText(order.customer_name || "-", M + 24, mY + 134);
  if (order.chat_name && order.chat_name !== order.customer_name) {
    ctx.font = `400 14px ${FONT}`;
    ctx.fillStyle = GRAY;
    ctx.fillText(`(แชท: ${order.chat_name})`, M + 24, mY + 154);
  }

  const docNo = receiptDocNo(order.order_no, order.sale_day);
  const drawMetaCell = (label: string, val: string, x: number, y: number, w: number) => {
    ctx.textAlign = "left";
    ctx.fillStyle = BLACK;
    ctx.font = `500 14px ${FONT}`;
    ctx.fillText(label, x + 14, y + 28);
    ctx.font = `400 17px ${FONT}`;
    ctx.fillStyle = "#111827";
    ctx.fillText(wrapLines(ctx, val, w - 28)[0] ?? "-", x + 14, y + 58);
  };
  const rw = (WIDTH - M - splitX) / 2;
  drawMetaCell("วันที่ / Date", dateText, splitX, mY, rw);
  drawMetaCell("เลขที่ใบเสร็จ / No.", docNo, rightMidX, mY, rw);
  drawMetaCell("ประเภทการจัดส่ง / Delivery", deliveryChannelLabel || "-", splitX, rowLineY, rw);
  drawMetaCell("สถานะ / Status", receiptPaymentStatusLabel(order.payment_status), rightMidX, rowLineY, rw);

  // 3. Items table box (SHARP SQUARE CORNERS — border-radius: 0, EXACT column lines)
  const tY = mY + mH + 16;
  const headH = 58;
  const hasDiscount = discountSatang > 0;
  const rowStep = 50;
  const summaryRows = hasDiscount ? 4 : 3;
  const summaryH = summaryRows * rowStep;
  const bottomBoxH = 220;
  const footerGap = 16;
  const bottomMargin = 52;
  const bodyH = HEIGHT - bottomMargin - bottomBoxH - footerGap - tY - headH - summaryH;
  const tH = headH + bodyH + summaryH;

  // Column boundaries (exact shared array for header, body, and summary!)
  const col = [
    M,
    M + 78,    // #
    M + 236,   // SKU
    M + 728,   // Description
    M + 834,   // Qty
    M + 978,   // Unit price
    WIDTH - M, // Amount
  ];

  // Solid black header (square corners)
  ctx.fillStyle = BLACK;
  ctx.fillRect(M, tY, CW, headH);

  ctx.fillStyle = "#ffffff";
  ctx.font = `500 16px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("ลำดับที่", (col[0] + col[1]) / 2, tY + 26);
  ctx.fillText("No.", (col[0] + col[1]) / 2, tY + 46);
  ctx.fillText("รหัสสินค้า", (col[1] + col[2]) / 2, tY + 26);
  ctx.fillText("SKU", (col[1] + col[2]) / 2, tY + 46);
  ctx.fillText("รายการ", (col[2] + col[3]) / 2, tY + 26);
  ctx.fillText("Description", (col[2] + col[3]) / 2, tY + 46);
  ctx.fillText("จำนวน", (col[3] + col[4]) / 2, tY + 26);
  ctx.fillText("Qty", (col[3] + col[4]) / 2, tY + 46);
  ctx.fillText("ราคา/หน่วย", (col[4] + col[5]) / 2, tY + 26);
  ctx.fillText("Unit Price", (col[4] + col[5]) / 2, tY + 46);
  ctx.fillText("จำนวนเงิน", (col[5] + col[6]) / 2, tY + 26);
  ctx.fillText("Amount", (col[5] + col[6]) / 2, tY + 46);

  // Header vertical dividers
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1;
  for (let i = 1; i < col.length - 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(col[i], tY);
    ctx.lineTo(col[i], tY + headH);
    ctx.stroke();
  }

  // Sharp square outer border
  ctx.strokeStyle = BLACK;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(M, tY, CW, tH);

  // Body vertical dividers (stop exactly at sumTop)
  const sumTop = tY + headH + bodyH;
  for (let i = 1; i < col.length - 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(col[i], tY + headH);
    ctx.lineTo(col[i], sumTop);
    ctx.stroke();
  }

  // Items
  let iy = tY + headH + 38;
  items.forEach((item, idx) => {
    ctx.font = `400 20px ${FONT}`;
    const descLines = wrapLines(ctx, item.name, col[3] - col[2] - 28);

    ctx.textAlign = "center";
    ctx.fillStyle = BLACK;
    ctx.fillText(String(idx + 1), (col[0] + col[1]) / 2, iy);

    ctx.font = `400 16px ${FONT}`;
    ctx.fillStyle = GRAY;
    const skuText = item.sku ? wrapLines(ctx, item.sku, col[2] - col[1] - 18)[0] : "-";
    ctx.fillText(skuText, (col[1] + col[2]) / 2, iy);

    ctx.textAlign = "left";
    ctx.fillStyle = BLACK;
    ctx.font = `400 20px ${FONT}`;
    descLines.forEach((line, li) => {
      ctx.fillText(line, col[2] + 14, iy + li * 28);
    });

    ctx.textAlign = "center";
    ctx.fillText(String(item.qty), (col[3] + col[4]) / 2, iy);

    ctx.textAlign = "right";
    ctx.fillText(moneyPlain(item.unit_price_satang), col[5] - 14, iy);
    ctx.font = `500 20px ${FONT}`;
    ctx.fillText(moneyPlain(item.line_price_satang), col[6] - 16, iy);

    iy += Math.max(1, descLines.length) * 28 + 20;
  });

  // Summary block sharing exact col[4] and col[5] boundaries
  const sSplitX = col[4];
  const netTop = sumTop + (summaryRows - 1) * rowStep;

  ctx.beginPath();
  ctx.moveTo(M, sumTop);
  ctx.lineTo(WIDTH - M, sumTop);
  ctx.moveTo(sSplitX, sumTop);
  ctx.lineTo(sSplitX, tY + tH);
  ctx.moveTo(col[5], sumTop);
  ctx.lineTo(col[5], tY + tH);
  for (let r = 1; r < summaryRows - 1; r += 1) {
    ctx.moveTo(sSplitX, sumTop + r * rowStep);
    ctx.lineTo(WIDTH - M, sumTop + r * rowStep);
  }
  ctx.moveTo(M, netTop);
  ctx.lineTo(WIDTH - M, netTop);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = BLACK;
  ctx.font = `500 20px ${FONT}`;
  ctx.fillText(`(${thaiBahtText(grandTotal)})`, (M + sSplitX) / 2, sumTop + (netTop - sumTop) / 2 + 7);

  if (order.tracking_no) {
    ctx.textAlign = "left";
    ctx.fillStyle = GRAY;
    ctx.font = `400 16px ${FONT}`;
    ctx.fillText(`เลขพัสดุ: ${order.tracking_no}`, M + 18, netTop + 31);
  }

  const drawSumRow = (th: string, en: string, val: string, y: number, isNet = false) => {
    ctx.textAlign = "left";
    ctx.fillStyle = BLACK;
    ctx.font = `${isNet ? 600 : 400} 15px ${FONT}`;
    ctx.fillText(th, sSplitX + 12, y + 22);
    ctx.font = `400 12px ${FONT}`;
    ctx.fillStyle = GRAY;
    ctx.fillText(en, sSplitX + 12, y + 39);

    ctx.textAlign = "right";
    ctx.fillStyle = BLACK;
    ctx.font = `${isNet ? 600 : 400} ${isNet ? 20 : 18}px ${FONT}`;
    ctx.fillText(val, col[6] - 16, y + 32);
  };

  let sy = sumTop;
  drawSumRow("รวมเงิน", "Sub Total", moneyPlain(displaySubTotal), sy);
  sy += rowStep;
  if (hasDiscount) {
    drawSumRow("ส่วนลด", "Discount", `-${moneyPlain(discountSatang)}`, sy);
    sy += rowStep;
  }
  drawSumRow("ค่าจัดส่ง", "Shipping", moneyPlain(order.shipping_paid_satang), sy);
  sy += rowStep;
  drawSumRow("จำนวนเงินทั้งสิ้น", "Net Total", moneyPlain(grandTotal), sy, true);

  // 4. Bottom Signature & Terms box (sharp corners)
  const bY = tY + tH + footerGap;
  const bH = bottomBoxH;
  ctx.strokeRect(M, bY, CW, bH);

  const bSplitX = M + Math.round(CW * 0.56);
  const sMidX = M + Math.round((bSplitX - M) / 2);

  ctx.beginPath();
  ctx.moveTo(bSplitX, bY);
  ctx.lineTo(bSplitX, bY + bH);
  ctx.moveTo(M, bY + 54);
  ctx.lineTo(bSplitX, bY + 54);
  ctx.moveTo(sMidX, bY);
  ctx.lineTo(sMidX, bY + bH);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = BLACK;
  ctx.font = `400 14px ${FONT}`;
  ctx.fillText("ได้รับสินค้าตามรายการข้างบนนี้", (M + sMidX) / 2, bY + 23);
  ctx.fillText("ในสภาพดีครบถ้วนเรียบร้อยแล้ว", (M + sMidX) / 2, bY + 42);

  ctx.font = `600 18px ${FONT}`;
  ctx.fillText(shopName || "RAKA", (sMidX + bSplitX) / 2, bY + 34);

  ctx.font = `500 16px ${FONT}`;
  ctx.fillText("ผู้รับของ", (M + sMidX) / 2, bY + 84);
  ctx.font = `400 13px ${FONT}`;
  ctx.fillStyle = GRAY;
  ctx.fillText("Received By", (M + sMidX) / 2, bY + 104);

  ctx.fillStyle = BLACK;
  ctx.font = `500 16px ${FONT}`;
  ctx.fillText("ผู้รับเงิน / ผู้ขาย", (sMidX + bSplitX) / 2, bY + 84);
  ctx.font = `400 13px ${FONT}`;
  ctx.fillStyle = GRAY;
  ctx.fillText("Authorized Signature", (sMidX + bSplitX) / 2, bY + 104);

  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  const lineY = bY + bH - 54;
  ctx.beginPath();
  ctx.moveTo(M + 36, lineY);
  ctx.lineTo(sMidX - 36, lineY);
  ctx.moveTo(sMidX + 36, lineY);
  ctx.lineTo(bSplitX - 36, lineY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = BLACK;
  ctx.font = `500 17px ${FONT}`;
  ctx.fillText(
    wrapLines(ctx, order.customer_name || "ผู้รับของ", sMidX - M - 40)[0],
    (M + sMidX) / 2,
    lineY - 12,
  );
  ctx.fillText(
    wrapLines(ctx, shopName || "RAKA", bSplitX - sMidX - 40)[0],
    (sMidX + bSplitX) / 2,
    lineY - 12,
  );
  ctx.font = `400 15px ${FONT}`;
  ctx.fillText(`วันที่ ${dateText}`, (M + sMidX) / 2, bY + bH - 22);
  ctx.fillText(`วันที่ ${dateText}`, (sMidX + bSplitX) / 2, bY + bH - 22);

  ctx.textAlign = "left";
  ctx.font = `400 17px ${FONT}`;
  const termsMaxW = WIDTH - M - (bSplitX + 24) - 20;
  const termItems = [
    "• กรรมสิทธิ์สินค้าเป็นของผู้ซื้อต่อเมื่อได้ชำระครบถ้วนเรียบร้อยแล้ว",
    "• เอกสารฉบับนี้ออกโดยระบบอัตโนมัติ",
    "• ขอบคุณที่อุดหนุนครับ",
  ];
  let termY = bY + 58;
  for (const raw of termItems) {
    const wrapped = wrapLines(ctx, raw, termsMaxW);
    for (const line of wrapped) {
      ctx.fillText(line, bSplitX + 24, termY);
      termY += 28;
    }
    termY += 10;
  }

  return { canvas, docNo };
}

export async function downloadOrderReceipt(params: {
  detail: OrderDetailResponse;
  shopName: string;
  deliveryChannelLabel: string;
  settings?: PaymentSettings | null;
}): Promise<void> {
  const { canvas, docNo } = await renderOrderReceiptCanvas(params);
  const blob = await canvasToBlob(canvas);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `receipt-${docNo}.png`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Standard 80mm thermal receipt printer canvas (576px wide ≈ 80mm @ 180–203 DPI).
 */
export async function renderThermalReceiptCanvas({
  detail,
  shopName,
  deliveryChannelLabel,
  settings,
}: {
  detail: OrderDetailResponse;
  shopName: string;
  deliveryChannelLabel: string;
  settings?: PaymentSettings | null;
}): Promise<{ canvas: HTMLCanvasElement; docNo: string }> {
  await waitForFonts();
  const { order, items } = detail;
  const W = 576;
  const P = 32;
  const CW = W - P * 2;
  const docNo = receiptDocNo(order.order_no, order.sale_day);
  const custCode = receiptCustomerCode(order.customer_slug);
  const dateText = formatReceiptDate(order.sale_day);
  const subtotalSatang = Math.max(
    order.items_subtotal_satang,
    order.list_price_total_satang ?? 0,
  );
  const discountSatang = Math.max(0, subtotalSatang - order.revenue_satang);
  const hasDiscount = discountSatang > 0;
  const displaySubTotal = hasDiscount ? subtotalSatang : order.revenue_satang;
  const grandTotal = order.revenue_satang + order.shipping_paid_satang;

  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) {
    throw new Error("เบราว์เซอร์นี้ไม่รองรับการสร้างรูปภาพใบเสร็จ");
  }
  measure.font = `400 20px ${FONT}`;
  const wrappedItems = items.map((item) => ({
    item,
    lines: wrapLines(measure, item.name, CW - 110),
  }));
  const itemsH = wrappedItems.reduce(
    (sum, entry) => sum + Math.max(1, entry.lines.length) * 26 + 34,
    0,
  );
  const H = 410 + itemsH + (hasDiscount ? 36 : 0) + (order.tracking_no ? 28 : 0) + 268;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("เบราว์เซอร์นี้ไม่รองรับการสร้างรูปภาพใบเสร็จ");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  const dash = (y: number) => {
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(P, y);
    ctx.lineTo(W - P, y);
    ctx.stroke();
    ctx.setLineDash([]);
  };

  let y = 54;
  ctx.textAlign = "center";
  ctx.fillStyle = BLACK;
  ctx.font = `700 42px ${FONT}`;
  ctx.fillText("RAKA", W / 2, y);
  y += 28;
  ctx.font = `500 20px ${FONT}`;
  ctx.fillText(shopName || "RAKA", W / 2, y);
  if (settings?.bank_name) {
    y += 24;
    ctx.font = `400 15px ${FONT}`;
    ctx.fillStyle = GRAY;
    ctx.fillText(
      `ธนาคาร${settings.bank_name}${settings.bank_account ? ` · ${settings.bank_account}` : ""}`,
      W / 2,
      y,
    );
  }
  y += 30;
  ctx.fillStyle = BLACK;
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText("ใบเสร็จรับเงิน / RECEIPT", W / 2, y);
  y += 20;
  dash(y);

  // Meta rows
  const drawPair = (label: string, val: string) => {
    y += 26;
    ctx.textAlign = "left";
    ctx.fillStyle = GRAY;
    ctx.font = `400 16px ${FONT}`;
    ctx.fillText(label, P, y);
    ctx.textAlign = "right";
    ctx.fillStyle = BLACK;
    ctx.font = `500 16px ${FONT}`;
    ctx.fillText(wrapLines(ctx, val, CW - 140)[0] ?? "-", W - P, y);
  };
  drawPair("เลขที่ใบเสร็จ", docNo);
  drawPair("วันที่", dateText);
  drawPair("รหัสลูกค้า", custCode);
  drawPair("ลูกค้า", order.customer_name || "-");
  drawPair("ประเภทการจัดส่ง", deliveryChannelLabel || "-");
  if (order.tracking_no) {
    drawPair("เลขพัสดุ", order.tracking_no);
  }
  drawPair("สถานะ", receiptPaymentStatusLabel(order.payment_status));
  y += 20;
  dash(y);

  // Column header
  y += 26;
  ctx.textAlign = "left";
  ctx.fillStyle = BLACK;
  ctx.font = `600 16px ${FONT}`;
  ctx.fillText("รายการสินค้า", P, y);
  ctx.textAlign = "right";
  ctx.fillText("จำนวนเงิน", W - P, y);
  y += 14;
  dash(y);

  // Itemized lines
  wrappedItems.forEach(({ item, lines }) => {
    y += 28;
    ctx.textAlign = "left";
    ctx.fillStyle = BLACK;
    ctx.font = `500 18px ${FONT}`;
    lines.forEach((line, idx) => {
      ctx.fillText(line, P, y + idx * 24);
    });
    ctx.textAlign = "right";
    ctx.fillText(moneyPlain(item.line_price_satang), W - P, y);
    y += (lines.length - 1) * 24 + 22;
    ctx.textAlign = "left";
    ctx.fillStyle = GRAY;
    ctx.font = `400 15px ${FONT}`;
    ctx.fillText(`${item.qty} × ${moneyPlain(item.unit_price_satang)} บาท`, P, y);
    y += 10;
  });

  y += 10;
  dash(y);

  // Totals
  const drawTotal = (label: string, val: string, bold = false) => {
    y += bold ? 36 : 28;
    ctx.textAlign = "left";
    ctx.fillStyle = BLACK;
    ctx.font = `${bold ? 700 : 400} ${bold ? 22 : 17}px ${FONT}`;
    ctx.fillText(label, P, y);
    ctx.textAlign = "right";
    ctx.fillText(val, W - P, y);
  };
  drawTotal("รวมเงิน", `${moneyPlain(displaySubTotal)} บาท`);
  if (hasDiscount) {
    drawTotal("ส่วนลด", `-${moneyPlain(discountSatang)} บาท`);
  }
  drawTotal("ค่าจัดส่ง", `${moneyPlain(order.shipping_paid_satang)} บาท`);
  y += 14;
  dash(y);
  drawTotal("ยอดเงินสุทธิ", `${moneyPlain(grandTotal)} บาท`, true);

  y += 26;
  ctx.textAlign = "center";
  ctx.fillStyle = GRAY;
  ctx.font = `400 15px ${FONT}`;
  ctx.fillText(`(${thaiBahtText(grandTotal)})`, W / 2, y);

  y += 24;
  dash(y);

  // Footer
  y += 32;
  ctx.fillStyle = BLACK;
  ctx.font = `400 15px ${FONT}`;
  ctx.fillText("กรรมสิทธิ์สินค้าเป็นของผู้ซื้อเมื่อชำระครบถ้วนแล้ว", W / 2, y);
  y += 24;
  ctx.fillText("เอกสารฉบับนี้ออกโดยระบบอัตโนมัติ", W / 2, y);
  y += 26;
  ctx.font = `500 16px ${FONT}`;
  ctx.fillText("ขอบคุณที่อุดหนุนครับ", W / 2, y);

  return { canvas, docNo };
}

export async function downloadThermalReceipt(params: {
  detail: OrderDetailResponse;
  shopName: string;
  deliveryChannelLabel: string;
  settings?: PaymentSettings | null;
}): Promise<void> {
  const { canvas, docNo } = await renderThermalReceiptCanvas(params);
  const blob = await canvasToBlob(canvas);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `receipt-80mm-${docNo}.png`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
