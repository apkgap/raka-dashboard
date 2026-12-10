import type {
  WorkbookReconciliation,
  WorkbookSheetDetail,
  WorkbookSheetsResponse,
} from "@/types/api";

import { apiFetch } from "./client";

export async function getWorkbookSheets(
  signal?: AbortSignal,
): Promise<WorkbookSheetsResponse> {
  return apiFetch<WorkbookSheetsResponse>("/workbook/sheets", { signal });
}

export async function getWorkbookReconciliations(
  signal?: AbortSignal,
): Promise<WorkbookReconciliation> {
  return apiFetch<WorkbookReconciliation>("/workbook/reconciliations", {
    signal,
  });
}

export async function getWorkbookSheet(
  id: string,
  page: number,
  limit: number,
  signal?: AbortSignal,
): Promise<WorkbookSheetDetail> {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });

  return apiFetch<WorkbookSheetDetail>(
    `/workbook/sheets/${encodeURIComponent(id)}?${params.toString()}`,
    { signal },
  );
}