import type { DispositionListResponse } from "@/types/api";

import { apiFetch } from "./client";
import { toQuery } from "./query";

export type DispositionListParams = {
  type?: string;
  from?: string;
  to?: string;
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