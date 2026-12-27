import { formatDate, formatTHB, toDateInput } from "@/lib/format";
import { receiptCustomerCode, receiptDocNo } from "@/components/orders/order-receipt";

export type PaymentSlipData = {
  /** Shop name printed at the top of the slip. */
  shopName: string;
  /** Amount the customer paid, in satang; rendered as baht. */
  amountSatang: number;
  /** The QR canvas already drawn by `qrcode`; null when payment is unconfigured. */
  qrCanvas: HTMLCanvasElement | null;
  bankName: string | null;
  accountNumber: string | null;
  accountOwner: string | null;
  promptPayName: string | null;
  deliveryChannel: string;
  /** Bangkok calendar day, YYYY-MM-DD. */
  saleDate: string;
  reference: string | null;
  buyerName?: string | null;
  customerSlug?: string | null;
  itemName?: string | null;
};

const WIDTH = 720;
const HEIGHT = 1160;
const FONT_FAMILY = '"Kanit", "Tahoma", sans-serif';

function slipDay(saleDate: string): string {
  const compact = saleDate.replace(/\D/g, "");
  return compact.length === 8 ? compact : toDateInput(new Date()).replace(/\D/g, "");
}

function displayDate(saleDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(saleDate)) {
    return formatDate(`${saleDate}T00:00:00`);
  }
  return formatDate(saleDate);
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) {
    return text;
  }
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function drawDetail(
  ctx: CanvasRenderingContext2D,
  label: string,
  value: string,
  x: number,
  y: number,
  maxWidth: number,
) {
  ctx.textAlign = "left";
  ctx.fillStyle = "#6b7280";
  ctx.font = `400 18px ${FONT_FAMILY}`;
  ctx.fillText(label, x, y);

  ctx.fillStyle = "#111827";
  ctx.font = `500 22px ${FONT_FAMILY}`;
  ctx.fillText(fitText(ctx, value, maxWidth), x, y + 30);
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("สร้างไฟล์รูปภาพสลิปไม่สำเร็จ"));
      }
    }, "image/png");
  });
}

async function waitForFonts() {
  if (typeof document !== "undefined" && document.fonts) {
    try {
      await document.fonts.ready;
    } catch {
      // A font failure must not stop the slip; the fallback family still draws.
    }
  }
}

/**
 * Draws the payment slip on an offscreen canvas and downloads it as
 * `slip-<amount>-<yyyymmdd>.png`. No dependency beyond the DOM canvas API.
 */
export async function renderPaymentSlipCanvas(
  data: PaymentSlipData,
): Promise<{ canvas: HTMLCanvasElement; refLabel: string }> {
  await waitForFonts();

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("เบราว์เซอร์นี้ไม่รองรับการสร้างรูปภาพสลิป");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.strokeStyle = "#e5e7eb";
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, WIDTH - 48, HEIGHT - 48);

  // Header
  ctx.textAlign = "center";
  ctx.fillStyle = "#111827";
  ctx.font = `700 38px ${FONT_FAMILY}`;
  ctx.fillText(fitText(ctx, data.shopName, WIDTH - 120), WIDTH / 2, 96);

  ctx.fillStyle = "#6b7280";
  ctx.font = `400 22px ${FONT_FAMILY}`;
  ctx.fillText("ใบเสร็จรับเงิน / Payment slip", WIDTH / 2, 132);

  // Amount
  ctx.fillStyle = "#111827";
  ctx.font = `700 58px ${FONT_FAMILY}`;
  ctx.fillText(formatTHB(data.amountSatang), WIDTH / 2, 218);

  ctx.strokeStyle = "#e5e7eb";
  ctx.beginPath();
  ctx.moveTo(72, 256);
  ctx.lineTo(WIDTH - 72, 256);
  ctx.stroke();

  // QR
  const qrSize = 280;
  const qrX = (WIDTH - qrSize) / 2;
  const qrY = 292;
  if (data.qrCanvas) {
    ctx.drawImage(data.qrCanvas, qrX, qrY, qrSize, qrSize);
  } else {
    ctx.fillStyle = "#f9fafb";
    ctx.fillRect(qrX, qrY, qrSize, qrSize);
    ctx.strokeStyle = "#d1d5db";
    ctx.strokeRect(qrX, qrY, qrSize, qrSize);
    ctx.fillStyle = "#9ca3af";
    ctx.font = `400 22px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.fillText("ยังไม่ตั้งค่าการรับเงิน", WIDTH / 2, qrY + qrSize / 2);
  }

  ctx.fillStyle = "#6b7280";
  ctx.font = `400 18px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.fillText("สแกนเพื่อชำระเงินผ่าน PromptPay", WIDTH / 2, qrY + qrSize + 42);

  // Details
  const leftX = 72;
  const rightX = WIDTH / 2 + 24;
  const columnWidth = WIDTH / 2 - 96;
  const row1 = 690;
  const row2 = 790;
  const row3 = 890;

  drawDetail(
    ctx,
    "ธนาคาร",
    data.bankName && data.bankName !== "" ? data.bankName : "-",
    leftX,
    row1,
    columnWidth,
  );
  drawDetail(
    ctx,
    "เลขที่บัญชี",
    data.accountNumber && data.accountNumber !== "" ? data.accountNumber : "-",
    rightX,
    row1,
    columnWidth,
  );
  drawDetail(
    ctx,
    "ชื่อบัญชี",
    data.accountOwner && data.accountOwner !== "" ? data.accountOwner : "-",
    leftX,
    row2,
    columnWidth,
  );
  drawDetail(
    ctx,
    "PromptPay",
    data.promptPayName && data.promptPayName !== "" ? data.promptPayName : "-",
    rightX,
    row2,
    columnWidth,
  );
  drawDetail(
    ctx,
    "ช่องทางส่ง",
    data.deliveryChannel !== "" ? data.deliveryChannel : "-",
    leftX,
    row3,
    columnWidth,
  );
  drawDetail(ctx, "วันที่", displayDate(data.saleDate), rightX, row3, columnWidth);

  const buyerText = data.buyerName?.trim() || "";
  const customerCode = data.customerSlug
    ? receiptCustomerCode(data.customerSlug)
    : "";
  const maskedBuyer = buyerText
    ? customerCode && customerCode !== "-"
      ? `${buyerText} (${customerCode})`
      : buyerText
    : "";
  const itemText = data.itemName?.trim() || "";
  const rawRef = data.reference?.trim() || "";
  const refText = rawRef ? receiptDocNo(rawRef, data.saleDate) : "";

  if (maskedBuyer !== "" && refText !== "") {
    drawDetail(ctx, "ผู้ซื้อ", maskedBuyer, leftX, 970, columnWidth);
    drawDetail(ctx, "เลขอ้างอิง", refText, rightX, 970, columnWidth);
  } else if (maskedBuyer !== "") {
    drawDetail(ctx, "ผู้ซื้อ", maskedBuyer, leftX, 970, WIDTH - 144);
  } else if (refText !== "") {
    drawDetail(ctx, "เลขอ้างอิง", refText, leftX, 970, WIDTH - 144);
  }

  if (itemText !== "") {
    ctx.textAlign = "left";
    ctx.fillStyle = "#6b7280";
    ctx.font = `400 18px ${FONT_FAMILY}`;
    ctx.fillText("สินค้า", leftX, 1058);

    ctx.fillStyle = "#111827";
    ctx.font = `500 22px ${FONT_FAMILY}`;
    const fullWidth = WIDTH - 144;
    if (ctx.measureText(itemText).width <= fullWidth) {
      ctx.fillText(itemText, leftX, 1088);
    } else {
      // Split cleanly into up to 2 lines so long product names never disappear.
      const words = itemText.split(" ");
      let line1 = "";
      let line2 = "";
      for (const word of words) {
        const candidate = line1 ? `${line1} ${word}` : word;
        if (!line2 && ctx.measureText(candidate).width <= fullWidth) {
          line1 = candidate;
        } else {
          line2 = line2 ? `${line2} ${word}` : word;
        }
      }
      ctx.fillText(line1 || fitText(ctx, itemText, fullWidth), leftX, 1088);
      if (line2) {
        ctx.fillText(fitText(ctx, line2, fullWidth), leftX, 1118);
      }
    }
  }

  return { canvas, refLabel: refText };
}

/**
 * Draws the payment slip on an offscreen canvas and downloads it as
 * `slip-<amount>-<yyyymmdd>.png`. No dependency beyond the DOM canvas API.
 */
export async function downloadPaymentSlip(data: PaymentSlipData): Promise<void> {
  const { canvas } = await renderPaymentSlipCanvas(data);
  const blob = await canvasToBlob(canvas);
  const url = URL.createObjectURL(blob);
  const amount = (data.amountSatang / 100).toFixed(2);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `slip-${amount}-${slipDay(data.saleDate)}.png`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}