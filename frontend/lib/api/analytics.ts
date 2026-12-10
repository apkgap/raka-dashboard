import type {
  ConversionReport,
  CustomersAnalytics,
  MatrixDimension,
  MatrixReport,
  PaymentMethodsResponse,
  ProductScatterResponse,
} from "@/types/analytics";

import { apiFetch } from "./client";
import { toQuery } from "./query";

export type AnalyticsRange = {
  from?: string;
  to?: string;
};

export async function getMatrixReport(
  dimension: MatrixDimension,
  range: AnalyticsRange,
  signal?: AbortSignal,
): Promise<MatrixReport> {
  return apiFetch<MatrixReport>(
    `/reports/matrix?${toQuery({ ...range, rows: dimension })}`,
    { signal },
  );
}

export async function getCustomersAnalytics(
  range: AnalyticsRange,
  signal?: AbortSignal,
): Promise<CustomersAnalytics> {
  return apiFetch<CustomersAnalytics>(`/reports/customers?${toQuery(range)}`, {
    signal,
  });
}

export async function getPaymentMethods(
  range: AnalyticsRange,
  signal?: AbortSignal,
): Promise<PaymentMethodsResponse> {
  return apiFetch<PaymentMethodsResponse>(
    `/reports/payment-methods?${toQuery(range)}`,
    { signal },
  );
}

export async function getProductScatter(
  range: AnalyticsRange,
  signal?: AbortSignal,
): Promise<ProductScatterResponse> {
  return apiFetch<ProductScatterResponse>(
    `/reports/products/scatter?${toQuery(range)}`,
    { signal },
  );
}

export async function getConversion(
  range: AnalyticsRange,
  signal?: AbortSignal,
): Promise<ConversionReport> {
  return apiFetch<ConversionReport>(`/reports/conversion?${toQuery(range)}`, {
    signal,
  });
}