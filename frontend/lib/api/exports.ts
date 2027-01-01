const API_BASE_URL = (
  process.env.NODE_ENV === "production"
    ? "/api/v1"
    : process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080/api/v1"
).replace(/\/$/, "");

export type ExportFormat = "xlsx" | "json";

export type ExportModule =
  | "orders"
  | "customers"
  | "membership"
  | "products"
  | "payments"
  | "dispositions"
  | "reports-overview"
  | "reports-sales"
  | "reports-products"
  | "reports-customers"
  | "reports-channels"
  | "all";

export type ExportParams = Record<string, string | number | boolean | null | undefined>;

function buildQuery(format: ExportFormat, params?: ExportParams): string {
  const qs = new URLSearchParams();
  qs.set("format", format);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null) continue;
      const text = String(value).trim();
      if (text !== "") {
        qs.set(key, text);
      }
    }
  }
  return qs.toString();
}

function filenameFromHeader(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const match = /filename="?([^";]+)"?/i.exec(header);
  return match?.[1]?.trim() || fallback;
}

export async function downloadExport(
  module: ExportModule,
  format: ExportFormat,
  params?: ExportParams,
): Promise<string> {
  const qs = buildQuery(format, params);
  const url = `${API_BASE_URL}/exports/${encodeURIComponent(module)}?${qs}`;

  const response = await fetch(url, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    let message = `ส่งออกไม่สำเร็จ (${response.status})`;
    const ct = response.headers.get("content-type") ?? "";
    if (ct.includes("application/json")) {
      const body = await response.json().catch(() => null);
      if (body?.error?.message) {
        message = body.error.message;
      }
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const fallback = `raka-${module}.${format}`;
  const filename = filenameFromHeader(
    response.headers.get("content-disposition"),
    fallback,
  );

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

  return filename;
}

export async function fetchExportJson(
  module: ExportModule,
  params?: ExportParams,
): Promise<unknown> {
  const qs = buildQuery("json", params);
  const url = `${API_BASE_URL}/exports/${encodeURIComponent(module)}?${qs}`;

  const response = await fetch(url, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    let message = `ส่งออก ${module} ไม่สำเร็จ (${response.status})`;
    const ct = response.headers.get("content-type") ?? "";
    if (ct.includes("application/json")) {
      const body = await response.json().catch(() => null);
      if (body?.error?.message) {
        message = body.error.message;
      }
    }
    throw new Error(message);
  }

  return response.json();
}

export function triggerJsonDownload(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
