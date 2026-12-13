import type {
  ActivityReport,
  ChannelReportResponse,
  GradeReportResponse,
  MonthlyReportResponse,
  ProductReportResponse,
  OrderStatusReport,
  ReportSummary,
  TopCustomerReportResponse,
} from "@/types/api";

import { apiFetch } from "./client";
import { toQuery } from "./query";

export type ReportRange = {
  from?: string;
  to?: string;
};

export async function getReportSummary(
  range: ReportRange,
  signal?: AbortSignal,
): Promise<ReportSummary> {
  return apiFetch<ReportSummary>(`/reports/summary?${toQuery(range)}`, {
    signal,
  });
}

export async function getMonthlyReport(
  range: ReportRange,
  signal?: AbortSignal,
): Promise<MonthlyReportResponse> {
  return apiFetch<MonthlyReportResponse>(`/reports/monthly?${toQuery(range)}`, {
    signal,
  });
}

export async function getProductsReport(
  range: ReportRange,
  signal?: AbortSignal,
): Promise<ProductReportResponse> {
  return apiFetch<ProductReportResponse>(`/reports/products?${toQuery(range)}`, {
    signal,
  });
}

export async function getChannelsReport(
  range: ReportRange,
  signal?: AbortSignal,
): Promise<ChannelReportResponse> {
  return apiFetch<ChannelReportResponse>(`/reports/channels?${toQuery(range)}`, {
    signal,
  });
}

export async function getGradesReport(
  range: ReportRange,
  signal?: AbortSignal,
): Promise<GradeReportResponse> {
  return apiFetch<GradeReportResponse>(`/reports/grades?${toQuery(range)}`, {
    signal,
  });
}

export async function getTopCustomersReport(
  range: ReportRange,
  signal?: AbortSignal,
): Promise<TopCustomerReportResponse> {
  return apiFetch<TopCustomerReportResponse>(
    `/reports/top-customers?${toQuery(range)}`,
    { signal },
  );
}

export async function getActivityReport(
  range: ReportRange,
  signal?: AbortSignal,
): Promise<ActivityReport> {
  return apiFetch<ActivityReport>(`/reports/activity?${toQuery(range)}`, {
    signal,
  });
}

export async function getOrderStatusReport(
  range: ReportRange,
  signal?: AbortSignal,
): Promise<OrderStatusReport> {
  return apiFetch<OrderStatusReport>(`/reports/order-status?${toQuery(range)}`, {
    signal,
  });
}
