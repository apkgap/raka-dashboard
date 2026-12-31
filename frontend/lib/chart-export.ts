/**
 * Captures the first `<canvas>` or `<svg>` inside `container` and triggers a PNG download.
 * Works zero-dependency for both Recharts (SVG) and ECharts (Canvas/SVG).
 */
export async function exportElementChartPNG(
  container: HTMLElement | null,
  filenameBase: string,
): Promise<boolean> {
  if (!container) return false;

  const safeName =
    filenameBase
      .toLowerCase()
      .replace(/[^a-z0-9ก-๙_-]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "chart";
  const filename = `raka-${safeName}.png`;

  // Prefer native canvas (e.g. ECharts canvas renderer).
  const canvas = container.querySelector("canvas");
  if (canvas instanceof HTMLCanvasElement && canvas.width > 0 && canvas.height > 0) {
    const dataUrl = canvas.toDataURL("image/png");
    triggerDownload(dataUrl, filename);
    return true;
  }

  // Fallback to SVG serialization (Recharts, custom SVG charts).
  const svg = container.querySelector("svg.recharts-surface") ?? container.querySelector("svg");
  if (!(svg instanceof SVGElement)) return false;

  const rect = svg.getBoundingClientRect();
  const width = Math.max(Math.ceil(rect.width), 320);
  const height = Math.max(Math.ceil(rect.height), 200);

  const clone = svg.cloneNode(true) as SVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));

  // Match current page background so transparent SVGs look crisp in Light & Dark modes.
  const bg = window.getComputedStyle(container).backgroundColor || "#FFFFFF";
  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await loadImage(blobUrl);
    const scale = 2;
    const out = document.createElement("canvas");
    out.width = width * scale;
    out.height = height * scale;
    const ctx = out.getContext("2d");
    if (!ctx) return false;
    ctx.scale(scale, scale);
    ctx.fillStyle = bg === "rgba(0, 0, 0, 0)" ? "#FFFFFF" : bg;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    triggerDownload(out.toDataURL("image/png"), filename);
    return true;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function triggerDownload(dataUrl: string, filename: string) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
