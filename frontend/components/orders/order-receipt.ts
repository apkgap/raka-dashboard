import { formatDate, formatTHB } from "@/lib/format";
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

function moneyPlain(satang: number): string {
  return (satang / 100).toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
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
      // Fall back to system Thai font.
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

const WIDTH = 1000;
const PAD = 64;
const CONTENT_W = WIDTH - PAD * 2;
const FONT = '"Kanit", "Tahoma", sans-serif';
const NAVY = "#0f172a";
const SLATE = "#475569";
const MUTED = "#64748b";
const BORDER = "#cbd5e1";
const LIGHT = "#f8fafc";

export async function downloadOrderReceipt({
  detail,
  shopName,
  deliveryChannelLabel,
  settings,
}: {
  detail: OrderDetailResponse;
  shopName: string;
  deliveryChannelLabel: string;
  settings?: PaymentSettings | null;
}): Promise<void> {
  await waitForFonts();
  const { order, items } = detail;
  const grandTotal = order.revenue_satang + order.shipping_paid_satang;
  const paidSatang = Math.max(0, grandTotal - order.due_total_satang);
  const hasDue = order.due_total_satang > 0;

  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) {
    throw new Error("เบราว์เซอร์นี้ไม่รองรับการสร้างรูปภาพใบเสร็จ");
  }
  measure.font = `500 20px ${FONT}`;
  const wrappedItems = items.map((item) => ({
    item,
    lines: wrapLines(measure, item.name, 420),
  }));
  const itemsH = wrappedItems.reduce(
    (sum, entry) => sum + Math.max(1, entry.lines.length) * 30 + 22,
    0,
  );
  const HEIGHT = Math.max(1180, 560 + itemsH + 410 + (hasDue ? 38 : 0));

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("เบราว์เซอร์นี้ไม่รองรับการสร้างรูปภาพใบเสร็จ");
  }

  // White paper background + formal frame
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Top dark accent bar
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, WIDTH, 14);

  // Outer crisp border
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 14, WIDTH - 36, HEIGHT - 32);

  // Brand monogram + shop name (left)
  ctx.fillStyle = NAVY;
  ctx.fillRect(PAD, 58, 60, 60);
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 32px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("R", PAD + 30, 100);

  ctx.textAlign = "left";
  ctx.fillStyle = NAVY;
  ctx.font = `700 28px ${FONT}`;
  ctx.fillText(shopName || "RAKA", PAD + 78, 86);
  ctx.fillStyle = MUTED;
  ctx.font = `400 17px ${FONT}`;
  const subParts = [
    settings?.bank_name ? `ธนาคาร${settings.bank_name}` : "",
    settings?.bank_account || "",
  ].filter(Boolean);
  ctx.fillText(
    subParts.length > 0 ? subParts.join(" · ") : "ร้านจำหน่ายเกมมิ่งเกียร์และอุปกรณ์คอมพิวเตอร์",
    PAD + 78,
    114,
  );

  // Title block (right)
  ctx.textAlign = "right";
  ctx.fillStyle = NAVY;
  ctx.font = `700 34px ${FONT}`;
  ctx.fillText("ใบเสร็จรับเงิน", WIDTH - PAD, 84);
  ctx.fillStyle = SLATE;
  ctx.font = `500 16px ${FONT}`;
  ctx.fillText("OFFICIAL RECEIPT  ·  ต้นฉบับ (Original)", WIDTH - PAD, 112);

  // Divider
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, 148);
  ctx.lineTo(WIDTH - PAD, 148);
  ctx.stroke();

  // Document ref row
  ctx.fillStyle = LIGHT;
  ctx.fillRect(PAD, 166, CONTENT_W, 56);
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  ctx.strokeRect(PAD, 166, CONTENT_W, 56);

  ctx.font = `400 15px ${FONT}`;
  ctx.fillStyle = MUTED;
  ctx.textAlign = "left";
  ctx.fillText("เลขที่เอกสาร / No.", PAD + 18, 190);
  ctx.fillText("วันที่ออกใบเสร็จ / Date", PAD + 330, 190);
  ctx.fillText("สถานะชำระเงิน / Status", PAD + 620, 190);

  ctx.font = `600 18px ${FONT}`;
  ctx.fillStyle = NAVY;
  ctx.fillText(order.order_no, PAD + 18, 212);
  ctx.fillText(formatReceiptDate(order.sale_day), PAD + 330, 212);
  ctx.fillStyle = order.payment_status === "paid" ? "#047857" : "#b45309";
  ctx.fillText(receiptPaymentStatusLabel(order.payment_status), PAD + 620, 212);

  // Two info cards (Buyer | Delivery & Payment)
  const boxTop = 244;
  const boxH = 120;
  const boxW = (CONTENT_W - 20) / 2;

  ctx.strokeStyle = BORDER;
  ctx.lineWidth = 1;
  ctx.strokeRect(PAD, boxTop, boxW, boxH);
  ctx.strokeRect(PAD + boxW + 20, boxTop, boxW, boxH);

  ctx.fillStyle = MUTED;
  ctx.font = `600 15px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("ข้อมูลลูกค้า / CUSTOMER", PAD + 18, boxTop + 28);
  ctx.fillStyle = NAVY;
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText(order.customer_name || "-", PAD + 18, boxTop + 60);
  ctx.fillStyle = SLATE;
  ctx.font = `400 16px ${FONT}`;
  ctx.fillText(
    order.chat_name ? `ชื่อแชท: ${order.chat_name}` : "ลูกค้าทั่วไป",
    PAD + 18,
    boxTop + 88,
  );

  const rx = PAD + boxW + 20;
  ctx.fillStyle = MUTED;
  ctx.font = `600 15px ${FONT}`;
  ctx.fillText("การจัดส่งและการชำระ / DELIVERY", rx + 18, boxTop + 28);
  ctx.fillStyle = NAVY;
  ctx.font = `500 17px ${FONT}`;
  ctx.fillText(`ช่องทาง: ${deliveryChannelLabel || "-"}`, rx + 18, boxTop + 60);
  ctx.fillStyle = SLATE;
  ctx.font = `400 16px ${FONT}`;
  ctx.fillText(`เลขพัสดุ: ${order.tracking_no || "-"}`, rx + 18, boxTop + 88);

  // Table header
  const tableTop = 392;
  ctx.fillStyle = NAVY;
  ctx.fillRect(PAD, tableTop, CONTENT_W, 48);

  ctx.fillStyle = "#ffffff";
  ctx.font = `600 17px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("#", PAD + 28, tableTop + 30);
  ctx.textAlign = "left";
  ctx.fillText("รายการสินค้า / Description", PAD + 62, tableTop + 30);
  ctx.textAlign = "right";
  ctx.fillText("จำนวน", PAD + 555, tableTop + 30);
  ctx.fillText("ราคา/หน่วย", PAD + 705, tableTop + 30);
  ctx.fillText("จำนวนเงิน (บาท)", WIDTH - PAD - 16, tableTop + 30);

  // Table rows
  let y = tableTop + 48;
  wrappedItems.forEach(({ item, lines }, idx) => {
    const rowH = Math.max(1, lines.length) * 30 + 22;
    if (idx % 2 === 1) {
      ctx.fillStyle = LIGHT;
      ctx.fillRect(PAD, y, CONTENT_W, rowH);
    }
    ctx.strokeStyle = "#e2e8f0";
    ctx.strokeRect(PAD, y, CONTENT_W, rowH);

    ctx.textAlign = "center";
    ctx.fillStyle = MUTED;
    ctx.font = `500 18px ${FONT}`;
    ctx.fillText(String(idx + 1), PAD + 28, y + 34);

    ctx.textAlign = "left";
    ctx.fillStyle = NAVY;
    ctx.font = `500 19px ${FONT}`;
    lines.forEach((line, li) => {
      ctx.fillText(line, PAD + 62, y + 34 + li * 30);
    });

    ctx.textAlign = "right";
    ctx.fillStyle = SLATE;
    ctx.font = `400 18px ${FONT}`;
    ctx.fillText(String(item.qty), PAD + 555, y + 34);
    ctx.fillText(moneyPlain(item.unit_price_satang), PAD + 705, y + 34);
    ctx.fillStyle = NAVY;
    ctx.font = `600 19px ${FONT}`;
    ctx.fillText(moneyPlain(item.line_price_satang), WIDTH - PAD - 16, y + 34);

    y += rowH;
  });

  // Totals & Thai Baht text
  const totTop = y + 28;
  // Left: Thai Baht text box
  ctx.fillStyle = LIGHT;
  ctx.fillRect(PAD, totTop, 450, 96);
  ctx.strokeStyle = BORDER;
  ctx.strokeRect(PAD, totTop, 450, 96);
  ctx.textAlign = "left";
  ctx.fillStyle = MUTED;
  ctx.font = `500 15px ${FONT}`;
  ctx.fillText("จำนวนเงินรวมสุทธิ (ตัวอักษร)", PAD + 18, totTop + 30);
  ctx.fillStyle = NAVY;
  ctx.font = `600 19px ${FONT}`;
  const bahtLines = wrapLines(ctx, `(${thaiBahtText(grandTotal)})`, 414);
  bahtLines.slice(0, 2).forEach((line, li) => {
    ctx.fillText(line, PAD + 18, totTop + 62 + li * 24);
  });

  // Right: numeric totals
  const txLabel = PAD + 485;
  const txVal = WIDTH - PAD - 16;
  const drawSum = (label: string, val: string, ry: number, color = SLATE) => {
    ctx.textAlign = "left";
    ctx.fillStyle = color;
    ctx.font = `400 18px ${FONT}`;
    ctx.fillText(label, txLabel, ry);
    ctx.textAlign = "right";
    ctx.fillStyle = color === SLATE ? NAVY : color;
    ctx.font = `600 18px ${FONT}`;
    ctx.fillText(val, txVal, ry);
  };

  drawSum("รวมเป็นเงิน", formatTHB(order.revenue_satang), totTop + 24);
  drawSum("ค่าจัดส่ง", formatTHB(order.shipping_paid_satang), totTop + 56);

  // Highlighted Grand Total bar
  const grandY = totTop + 78;
  ctx.fillStyle = NAVY;
  ctx.fillRect(txLabel - 14, grandY, WIDTH - PAD - (txLabel - 14), 52);
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText("ยอดเงินสุทธิ", txLabel, grandY + 34);
  ctx.textAlign = "right";
  ctx.font = `700 24px ${FONT}`;
  ctx.fillText(formatTHB(grandTotal), txVal, grandY + 35);

  let afterY = grandY + 84;
  drawSum("ชำระแล้ว", formatTHB(paidSatang), afterY, "#047857");
  if (hasDue) {
    afterY += 34;
    drawSum("คงค้างชำระ", formatTHB(order.due_total_satang), afterY, "#dc2626");
  }

  // Signature section
  const sigY = HEIGHT - 168;
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD, sigY - 36);
  ctx.lineTo(WIDTH - PAD, sigY - 36);
  ctx.stroke();

  const sigLeftCenter = PAD + 190;
  const sigRightCenter = WIDTH - PAD - 190;
  ctx.strokeStyle = "#64748b";
  ctx.beginPath();
  ctx.moveTo(sigLeftCenter - 120, sigY + 26);
  ctx.lineTo(sigLeftCenter + 120, sigY + 26);
  ctx.moveTo(sigRightCenter - 120, sigY + 26);
  ctx.lineTo(sigRightCenter + 120, sigY + 26);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = NAVY;
  ctx.font = `500 17px ${FONT}`;
  ctx.fillText(`(${order.customer_name || "ผู้ซื้อ"})`, sigLeftCenter, sigY + 54);
  ctx.fillText(`(${shopName || "RAKA"})`, sigRightCenter, sigY + 54);

  ctx.fillStyle = MUTED;
  ctx.font = `400 15px ${FONT}`;
  ctx.fillText("ผู้ซื้อ / ผู้รับสินค้า", sigLeftCenter, sigY + 78);
  ctx.fillText("ผู้รับเงิน / ผู้ขาย", sigRightCenter, sigY + 78);

  // Footer
  ctx.fillStyle = "#94a3b8";
  ctx.font = `400 15px ${FONT}`;
  ctx.fillText(
    "ขอบคุณที่ไว้วางใจและอุดหนุนสินค้ากับเราครับ · เอกสารฉบับนี้ออกโดยระบบอัตโนมัติ",
    WIDTH / 2,
    HEIGHT - 42,
  );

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
