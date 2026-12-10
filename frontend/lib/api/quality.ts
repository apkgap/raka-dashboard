import type { DataQualityResponse } from "@/types/api";

import { apiFetch } from "./client";

export async function getDataQuality(
  signal?: AbortSignal,
): Promise<DataQualityResponse> {
  return apiFetch<DataQualityResponse>("/data-quality", { signal });
}