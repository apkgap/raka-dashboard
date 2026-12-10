import type {
  PaymentDirection,
  PaymentListResponse,
  PaymentSeriesResponse,
  PaymentsSummary,
} from "@/types/api";

import { apiFetch } from "./client";
import { toQuery } from "./query";

export type PaymentListParams = {
  from?: string;
  to?: string;
  /** Payment method code from /dimensions (for example `kbank`). */
  method?: string;
  direction?: PaymentDirection | "";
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