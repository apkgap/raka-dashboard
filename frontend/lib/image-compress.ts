export type CompressedImage = {
  blob: Blob;
  previewUrl: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  quality: number;
  filename: string;
};

const TARGET_MAX_BYTES = 100 * 1024; // 100 KB
const EDGE_STEPS = [1200, 960, 720, 560, 440];
const QUALITY_STEPS = [0.78, 0.65, 0.52, 0.4, 0.28, 0.2];

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพได้"));
    };
    img.src = url;
  });
}

function canvasToWebpBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("ไม่สามารถแปลงรูปภาพเป็น WebP ได้"));
          return;
        }
        // Some browsers (older Safari) silently fall back to PNG when WebP
        // encoding is unsupported; re-encode as JPEG so compression still works.
        if (blob.type !== "image/webp") {
          canvas.toBlob(
            (jpg) => (jpg ? resolve(jpg) : resolve(blob)),
            "image/jpeg",
            quality,
          );
          return;
        }
        resolve(blob);
      },
      "image/webp",
      quality,
    );
  });
}

/**
 * Resizes and compresses any image file into WebP strictly targeting <= 100 KB
 * right inside the browser before uploading to the server.
 */
export async function compressImageToWebp(
  file: File,
  maxBytes = TARGET_MAX_BYTES,
): Promise<CompressedImage> {
  const img = await loadImageFromFile(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const longest = Math.max(srcW, srcH);

  let bestBlob: Blob | null = null;
  let bestW = srcW;
  let bestH = srcH;
  let bestQ = QUALITY_STEPS[QUALITY_STEPS.length - 1];

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("เบราว์เซอร์ไม่รองรับการบีบอัดรูปภาพ");
  }

  for (const maxEdge of EDGE_STEPS) {
    const scale = longest > maxEdge ? maxEdge / longest : 1;
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const quality of QUALITY_STEPS) {
      const blob = await canvasToWebpBlob(canvas, quality);
      bestBlob = blob;
      bestW = width;
      bestH = height;
      bestQ = quality;
      if (blob.size <= maxBytes) {
        const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
        return {
          blob,
          previewUrl: URL.createObjectURL(blob),
          originalBytes: file.size,
          compressedBytes: blob.size,
          width,
          height,
          quality,
          filename: `${baseName}.webp`,
        };
      }
    }
  }

  if (!bestBlob) {
    throw new Error("ไม่สามารถบีบอัดรูปภาพได้");
  }
  const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
  return {
    blob: bestBlob,
    previewUrl: URL.createObjectURL(bestBlob),
    originalBytes: file.size,
    compressedBytes: bestBlob.size,
    width: bestW,
    height: bestH,
    quality: bestQ,
    filename: `${baseName}.webp`,
  };
}

export function formatKB(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  return kb >= 100 ? `${Math.round(kb)} KB` : `${kb.toFixed(1)} KB`;
}
