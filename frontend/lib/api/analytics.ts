import type {
  ConversionReport,
  CustomerMembershipReport,
  CustomersAnalytics,
  MatrixDimension,
  MatrixReport,
  OrderHistogramMetric,
  OrderHistogramReport,
  PaymentMethodsResponse,
  ProductScatterResponse,
} from "@/types/analytics";
import type { CustomerMix, ProductMix } from "@/types/api";

import { apiFetch } from "./client";
import { toQuery } from "./query";

export type AnalyticsRange = {
  from?: string;
  to?: string;
};

export type MatrixGrain = "day" | "week" | "month" | "year";

export async function getMatrixReport(
  dimension: MatrixDimension,
  range: AnalyticsRange,
  signal?: AbortSignal,
  grain?: MatrixGrain,
): Promise<MatrixReport> {
  return apiFetch<MatrixReport>(
    `/reports/matrix?${toQuery({ ...range, rows: dimension, grain })}`,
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

/**
 * Order-size distribution. Bins are computed by the backend so every screen
 * (and the KPI cards) sees the same edges.
 */
export async function getOrderHistogram(
  range: AnalyticsRange,
  metric: OrderHistogramMetric = "order_total",
  bins = 12,
  signal?: AbortSignal,
): Promise<OrderHistogramReport> {
  return apiFetch<OrderHistogramReport>(
    `/reports/histogram?${toQuery({ ...range, metric, bins })}`,
    { signal },
  );
}

/**
 * Who the customer base is made of, in one call: every breakdown counts
 * customers (not orders) and always carries an "unknown" group.
 */
export async function getCustomerMix(
  range: AnalyticsRange,
  signal?: AbortSignal,
): Promise<CustomerMix> {
  return apiFetch<CustomerMix>(`/reports/customer-mix?${toQuery(range)}`, {
    signal,
  });
}

/**
 * The catalog as it stands today: status counts, categories and the fixed
 * price histogram. The window is accepted for symmetry, but the counts are a
 * snapshot rather than a period.
 */
export async function getProductMix(
  range: AnalyticsRange,
  signal?: AbortSignal,
): Promise<ProductMix> {
  return apiFetch<ProductMix>(`/reports/product-mix?${toQuery(range)}`, {
    signal,
  });
}

export type SalesHeatmapGrain = "day" | "weekday" | "month" | "year";

export type SalesHeatmapCell = {
  day?: string;
  weekday?: number;
  label?: string;
  year?: number;
  month?: number;
  orders_count: number;
  revenue_satang: number;
  profit_satang?: number;
  days?: number;
  customers?: { name: string; orders_count: number; revenue_satang: number }[];
};

export type SalesHeatmapReport = {
  grain: SalesHeatmapGrain;
  from?: string;
  to?: string;
  total: { orders_count: number; revenue_satang: number; profit_satang?: number };
  cells: SalesHeatmapCell[];
};

export async function getSalesHeatmap(
  grain: SalesHeatmapGrain,
  range: AnalyticsRange,
  signal?: AbortSignal,
): Promise<SalesHeatmapReport> {
  return apiFetch<SalesHeatmapReport>(
    `/reports/sales-heatmap?${toQuery({ ...range, grain })}`,
    { signal },
  );
}

export async function getCustomerMembership(
  signal?: AbortSignal,
): Promise<CustomerMembershipReport> {
  return apiFetch<CustomerMembershipReport>("/reports/customer-membership", {
    signal,
  });
}
