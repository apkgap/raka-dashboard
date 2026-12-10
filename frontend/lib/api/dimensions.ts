import type { Dimensions } from "@/types/api";

import { apiFetch } from "./client";

export async function getDimensions(signal?: AbortSignal): Promise<Dimensions> {
  return apiFetch<Dimensions>("/dimensions", { signal });
}