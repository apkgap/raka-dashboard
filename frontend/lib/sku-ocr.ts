export type OcrResult = {
  rawText: string;
  candidates: string[];
};

const MAX_OCR_EDGE = 1600;
const LABEL_PATTERN =
  /(?:\b(?:sku|code|model|part(?:\s*no\.?)?|p\/n|s\/n|item(?:\s*no\.?)?|no\.?)\s*[:#=-]?\s*)([A-Za-z0-9][A-Za-z0-9\-_/.]{2,31})/gi;
const ALNUM_CODE_PATTERN = /\b[A-Za-z0-9]+(?:[-_/][A-Za-z0-9]+)*\b/g;

const IGNORE_TOKENS = new Set([
  "SKU",
  "CODE",
  "MODEL",
  "MADE",
  "CHINA",
  "THAILAND",
  "SERIAL",
  "NUMBER",
  "ITEM",
  "PART",
  "TYPE",
  "COLOR",
  "BLACK",
  "WHITE",
  "SWITCH",
  "KEYBOARD",
  "WIRELESS",
  "BLUETOOTH",
  "INPUT",
  "OUTPUT",
  "VOLTAGE",
  "BATTERY",
  "CHARGING",
]);

function normalizeToken(raw: string): string {
  return raw.replace(/^[:#=\s]+|[,.;:)\]]+$/g, "").trim();
}

export function extractSkuCandidates(rawText: string): string[] {
  const seen = new Set<string>();
  const ranked: string[] = [];

  const push = (value: string) => {
    const clean = normalizeToken(value);
    if (clean.length < 3 || clean.length > 32) return;
    if (IGNORE_TOKENS.has(clean.toUpperCase())) return;
    const key = clean.toUpperCase();
    if (seen.has(key)) return;
    seen.add(key);
    ranked.push(clean);
  };

  // Priority 1: tokens immediately following label keywords (SKU, CODE, MODEL, S/N, ...).
  for (const match of rawText.matchAll(LABEL_PATTERN)) {
    if (match[1]) push(match[1]);
  }

  // Priority 2: mixed alphanumeric codes or codes with hyphens/slashes containing digits.
  const secondary: string[] = [];
  const numericOnly: string[] = [];
  for (const match of rawText.matchAll(ALNUM_CODE_PATTERN)) {
    const token = match[0];
    if (!token || token.length < 4 || token.length > 32) continue;
    const hasDigit = /\d/.test(token);
    const hasLetter = /[A-Za-z]/.test(token);
    if (hasDigit && hasLetter) {
      secondary.push(token);
    } else if (/^\d{4,20}$/.test(token)) {
      numericOnly.push(token);
    }
  }

  secondary.forEach(push);
  numericOnly.forEach(push);

  return ranked.slice(0, 8);
}

/**
 * Downscales huge phone photos (20–40 MB) to <= 1600px on the longest edge and
 * converts to high-contrast grayscale so Tesseract reads printed keyboard labels
 * faster and more reliably.
 */
async function prepareLabelImageForOcr(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("ไม่สามารถอ่านไฟล์รูปภาพนี้ได้ กรุณาลองเลือกรูปใหม่");
  }

  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    const scale = longest > MAX_OCR_EDGE ? MAX_OCR_EDGE / longest : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("เบราว์เซอร์ไม่รองรับการประมวลผลรูปภาพ");
    }

    ctx.drawImage(bitmap, 0, 0, width, height);

    // Light grayscale + contrast boost for printed stickers.
    const imgData = ctx.getImageData(0, 0, width, height);
    const d = imgData.data;
    const contrast = 1.35;
    for (let i = 0; i < d.length; i += 4) {
      const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const enhanced = Math.min(255, Math.max(0, (gray - 128) * contrast + 128));
      d[i] = enhanced;
      d[i + 1] = enhanced;
      d[i + 2] = enhanced;
    }
    ctx.putImageData(imgData, 0, 0);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), "image/png"),
    );
    if (!blob) {
      throw new Error("ไม่สามารถเตรียมรูปภาพสำหรับอ่านข้อความได้");
    }
    return blob;
  } finally {
    bitmap.close();
  }
}

export async function recognizeSkuFromImage(
  file: File,
  onProgress?: (pct: number, statusText: string) => void,
): Promise<OcrResult> {
  onProgress?.(5, "กำลังย่อขนาดและปรับความคมชัดรูปฉลาก...");
  const prepared = await prepareLabelImageForOcr(file);

  onProgress?.(15, "กำลังโหลดตัวอ่านข้อความ (ครั้งแรกอาจใช้เวลาสักครู่)...");
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", undefined, {
    logger: (msg) => {
      if (typeof msg.progress === "number") {
        const pct = 15 + Math.round(msg.progress * 80);
        const statusText =
          msg.status === "recognizing text"
            ? "กำลังอ่านรหัสจากฉลาก..."
            : "กำลังเตรียมตัวอ่านข้อความ...";
        onProgress?.(pct, statusText);
      }
    },
  });

  try {
    const result = await worker.recognize(prepared);
    const rawText = (result.data.text ?? "").trim();
    const candidates = extractSkuCandidates(rawText);
    onProgress?.(100, "อ่านข้อความเสร็จแล้ว");
    return { rawText, candidates };
  } finally {
    await worker.terminate();
  }
}
