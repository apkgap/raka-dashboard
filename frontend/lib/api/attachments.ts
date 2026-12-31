import { apiFetch, ensureCsrf } from "@/lib/api/client";

const API_BASE_URL = (
  process.env.NODE_ENV === "production"
    ? "/api/v1"
    : process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080/api/v1"
).replace(/\/$/, "");
const API_ORIGIN = API_BASE_URL.replace(/\/api\/v1$/, "");

export type OrderAttachment = {
  id: number;
  order_id: number;
  kind: "receipt" | "evidence" | "other";
  path: string;
  url: string;
  mime: string;
  size: number;
  created_at: string;
};

export function resolveAttachmentURL(url: string): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;
  }
  return `${API_ORIGIN}${url.startsWith("/") ? "" : "/"}${url}`;
}

export async function listOrderAttachments(
  orderRef: string | number,
  signal?: AbortSignal,
): Promise<OrderAttachment[]> {
  const data = await apiFetch<{ items: OrderAttachment[] }>(
    `/orders/${encodeURIComponent(String(orderRef))}/attachments`,
    { signal },
  );
  return data.items ?? [];
}

export async function uploadOrderAttachment(
  orderRef: string | number,
  blob: Blob,
  filename: string,
  kind: "receipt" | "evidence" | "other" = "evidence",
): Promise<OrderAttachment> {
  const csrf = await ensureCsrf();
  const form = new FormData();
  form.append("file", blob, filename);
  form.append("kind", kind);

  const response = await fetch(
    `${API_BASE_URL}/orders/${encodeURIComponent(String(orderRef))}/attachments`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "X-CSRF-Token": csrf,
      },
      body: form,
    },
  );

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error?.message ?? `อัปโหลดรูปไม่สำเร็จ (${response.status})`);
  }
  return payload.data as OrderAttachment;
}

export async function deleteOrderAttachment(
  orderRef: string | number,
  attachmentId: number,
): Promise<void> {
  await ensureCsrf();
  await apiFetch<void>(
    `/orders/${encodeURIComponent(String(orderRef))}/attachments/${attachmentId}`,
    { method: "DELETE" },
  );
}
