export type QrSignPosterData = {
  recipientName: string;
  promptPayPhone: string;
  bankName: string;
  buyerName?: string;
  itemName?: string;
  amountSatang: number;
  qrCanvas: HTMLCanvasElement;
};

const WIDTH = 800;
const HEIGHT = 1000; // 4:5 aspect ratio
const BG_CARD = "#0B0B0D";
const TEXT_WHITE = "#FFFFFF";
const TEXT_MUTED = "#D4D4D8";
const ACCENT_RED = "#FF263D";
const FONT_DISPLAY = '"Kanit", "Tahoma", sans-serif';
const FONT_THAI = '"Kanit", "Tahoma", sans-serif';

function formatBahtAmount(satang: number): string {
  return `${(satang / 100).toLocaleString("th-TH", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} บาท`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  if (ctx.measureText(text).width <= maxWidth) {
    return [text];
  }
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
      }
      current = word;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines.slice(0, 2);
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("สร้างรูปภาพป้าย QR ไม่สำเร็จ"));
      }
    }, "image/png");
  });
}

export async function downloadQrSignPoster(
  data: QrSignPosterData,
): Promise<void> {
  if (typeof document !== "undefined" && document.fonts) {
    try {
      await document.fonts.ready;
    } catch {
      // Fallback font still renders if web fonts fail.
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("เบราว์เซอร์นี้ไม่รองรับการสร้างรูปภาพ");
  }

  // Background
  ctx.fillStyle = BG_CARD;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Bottom-left concentric red arcs
  ctx.save();
  ctx.strokeStyle = ACCENT_RED;
  ctx.lineWidth = 5;
  for (const radius of [56, 84, 112, 140, 168, 196]) {
    ctx.beginPath();
    ctx.arc(0, HEIGHT, radius, -Math.PI / 2, 0);
    ctx.stroke();
  }
  ctx.restore();

  // Top-left 8-point starburst
  ctx.save();
  ctx.translate(72, 72);
  ctx.strokeStyle = ACCENT_RED;
  ctx.lineWidth = 9;
  ctx.lineCap = "butt";
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.lineTo(0, 28);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Top-right PROMPTPAY
  ctx.textAlign = "right";
  ctx.fillStyle = TEXT_WHITE;
  ctx.font = `500 24px ${FONT_DISPLAY}`;
  ctx.fillText("PROMPTPAY", WIDTH - 56, 80);

  // Headline: SCAN ME.
  ctx.textAlign = "left";
  ctx.fillStyle = TEXT_WHITE;
  ctx.font = `500 104px ${FONT_DISPLAY}`;
  const headline = "SCAN ME";
  const headlineX = 56;
  const headlineY = 212;
  ctx.fillText(headline, headlineX, headlineY);
  const headlineWidth = ctx.measureText(headline).width;
  ctx.fillStyle = ACCENT_RED;
  ctx.fillRect(headlineX + headlineWidth + 8, headlineY - 22, 22, 22);

  // Subheadline
  ctx.fillStyle = TEXT_WHITE;
  ctx.font = `500 34px ${FONT_THAI}`;
  ctx.fillText("สแกนเพื่อชำระเงิน", 56, 260);

  // White rounded QR frame
  const boxSize = 360;
  const boxX = (WIDTH - boxSize) / 2;
  const boxY = 304;
  ctx.fillStyle = "#FFFFFF";
  drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 32);
  ctx.fill();

  const qrPadding = 16;
  ctx.drawImage(
    data.qrCanvas,
    boxX + qrPadding,
    boxY + qrPadding,
    boxSize - qrPadding * 2,
    boxSize - qrPadding * 2,
  );

  // Curved red arrow on the right pointing at the QR box
  ctx.save();
  ctx.strokeStyle = ACCENT_RED;
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(boxX + boxSize + 78, boxY + 42);
  ctx.quadraticCurveTo(
    boxX + boxSize + 92,
    boxY + 110,
    boxX + boxSize + 24,
    boxY + 132,
  );
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(boxX + boxSize + 44, boxY + 108);
  ctx.lineTo(boxX + boxSize + 20, boxY + 133);
  ctx.lineTo(boxX + boxSize + 52, boxY + 148);
  ctx.stroke();
  ctx.restore();

  // Payment details below QR
  ctx.textAlign = "center";
  const centerX = WIDTH / 2;
  const maxTextWidth = WIDTH - 200;
  const buyerLine = [data.buyerName?.trim(), data.itemName?.trim()]
    .filter(Boolean)
    .join(" · ");
  let y = buyerLine ? 700 : 720;

  const metaItems: Array<{ label: string; value: string }> = [
    { label: "ชื่อผู้รับเงิน: ", value: data.recipientName || "-" },
    { label: "เบอร์พร้อมเพย์: ", value: data.promptPayPhone || "-" },
    { label: "ธนาคาร: ", value: data.bankName || "-" },
    ...(buyerLine ? [{ label: "ผู้ซื้อ: ", value: buyerLine }] : []),
  ];

  for (const item of metaItems) {
    const fullLine = `${item.label}${item.value}`;
    ctx.font = `300 24px ${FONT_THAI}`;
    const wrapped = wrapTextLines(ctx, fullLine, maxTextWidth);
    if (wrapped.length === 1) {
      ctx.font = `300 24px ${FONT_THAI}`;
      const labelW = ctx.measureText(item.label).width;
      ctx.font = `500 24px ${FONT_THAI}`;
      const valW = ctx.measureText(item.value).width;
      const lineStartX = centerX - (labelW + valW) / 2;

      ctx.textAlign = "left";
      ctx.fillStyle = TEXT_MUTED;
      ctx.font = `300 24px ${FONT_THAI}`;
      ctx.fillText(item.label, lineStartX, y);

      ctx.fillStyle = TEXT_WHITE;
      ctx.font = `500 24px ${FONT_THAI}`;
      ctx.fillText(item.value, lineStartX + labelW, y);
      y += 34;
    } else {
      ctx.textAlign = "center";
      ctx.fillStyle = TEXT_WHITE;
      ctx.font = `500 24px ${FONT_THAI}`;
      for (const part of wrapped) {
        ctx.fillText(part, centerX, y);
        y += 34;
      }
    }
  }

  // Red divider
  y += 6;
  ctx.fillStyle = ACCENT_RED;
  ctx.fillRect(centerX - 190, y, 380, 3);

  // Amount
  y += 58;
  const labelText = "ยอดชำระ ";
  const amountText = formatBahtAmount(data.amountSatang);
  ctx.font = `300 32px ${FONT_THAI}`;
  const labelWidth = ctx.measureText(labelText).width;
  ctx.font = `500 46px ${FONT_DISPLAY}`;
  const amountWidth = ctx.measureText(amountText).width;
  const startX = centerX - (labelWidth + amountWidth) / 2;

  ctx.textAlign = "left";
  ctx.fillStyle = TEXT_WHITE;
  ctx.font = `300 32px ${FONT_THAI}`;
  ctx.fillText(labelText, startX, y);

  ctx.font = `500 46px ${FONT_DISPLAY}`;
  ctx.fillText(amountText, startX + labelWidth, y);

  const blob = await canvasToBlob(canvas);
  const url = URL.createObjectURL(blob);
  const amountFile = (data.amountSatang / 100).toFixed(2);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `promptpay-sign-${amountFile}.png`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
