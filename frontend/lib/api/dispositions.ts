import type { DispositionListResponse } from "@/types/api";

import { apiFetch } from "./client";
import { toQuery } from "./query";

export type DispositionListParams = {
  type?: string;
  from?: string;
  to?: string;
  sort?: "date" | "chat_name" | "customer" | "type" | "amount";
  dir?: "asc" | "desc";
  page: number;
  limit: number;
};

export async function getDispositions(
  params: DispositionListParams,
  signal?: AbortSignal,
): Promise<DispositionListResponse> {
  return apiFetch<DispositionListResponse>(
    `/dispositions?${toQuery(params)}`,
    { signal },
  );
}