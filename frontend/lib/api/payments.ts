import type {
  PaymentDirection,
  PaymentListResponse,
  PaymentSeriesResponse,
  PaymentSettings,
  PaymentSettingsUpdate,
  PaymentsSummary,
  PromptPayQrResponse,
} from "@/types/api";

import { apiFetch, ensureCsrf } from "./client";
import { toQuery } from "./query";

export type PaymentListParams = {
  from?: string;
  to?: string;
  /** Payment method code from /dimensions (for example `kbank`). */
  method?: string;
  direction?: PaymentDirection | "";
  sort?: "paid_at" | "order_no" | "customer" | "direction" | "method" | "amount";
  dir?: "asc" | "desc";
  page: number;
  limit: number;
};

export type PaymentsSummaryParams = {
  from?: string;
  to?: string;
};

export async function getPayments(
  params: PaymentListParams,
  signal?: AbortSignal,
): Promise<PaymentListResponse> {
  return apiFetch<PaymentListResponse>(`/payments?${toQuery(params)}`, {
    signal,
  });
}

export async function getPaymentsSummary(
  params: PaymentsSummaryParams,
  signal?: AbortSignal,
): Promise<PaymentsSummary> {
  return apiFetch<PaymentsSummary>(`/payments/summary?${toQuery(params)}`, {
    signal,
  });
}

/**
 * Month-by-month money that actually moved through the ledger. A month with no
 * payment is absent instead of zero, so the caller fills its own axis.
 */
export async function getPaymentSeries(
  params: PaymentsSummaryParams,
  signal?: AbortSignal,
): Promise<PaymentSeriesResponse> {
  return apiFetch<PaymentSeriesResponse>(`/payments/series?${toQuery(params)}`, {
    signal,
  });
}

/**
 * Bank details for the checkout popup. Unconfigured fields come back as "" so
 * the caller can decide whether the shop has set payment up at all.
 */
export async function getPaymentSettings(
  signal?: AbortSignal,
): Promise<PaymentSettings> {
  return apiFetch<PaymentSettings>("/settings/payment", { signal });
}

/**
 * Save the shop's PromptPay and bank details. The API merges only the keys sent,
 * so the card can send the whole form and leave unused keys intact. A `null`
 * value clears a key so the environment fallback can apply again.
 */
export async function updatePaymentSettings(
  input: PaymentSettingsUpdate,
  signal?: AbortSignal,
): Promise<PaymentSettings> {
  await ensureCsrf();
  return apiFetch<PaymentSettings>("/settings/payment", {
    method: "PATCH",
    body: JSON.stringify(input),
    signal,
  });
}

/**
 * The EMVCo PromptPay payload for the amount. The POS renders it to a QR with
 * the `qrcode` package; `ref` is passed for the caller's own correlation and is
 * not part of the payload.
 */
export async function getPromptPayQr(
  amountSatang: number,
  ref: string,
  signal?: AbortSignal,
): Promise<PromptPayQrResponse> {
  const query = toQuery({ amount_satang: amountSatang, ref });
  return apiFetch<PromptPayQrResponse>(`/payments/promptpay?${query}`, {
    signal,
  });
}

/** True when the shop has not filled any of the bank/PromptPay fields yet. */
export function paymentSettingsConfigured(settings: PaymentSettings): boolean {
  return [settings.bank_name, settings.bank_account, settings.bank_owner, settings.promptpay_name]
    .some((value) => value.trim() !== "");
}