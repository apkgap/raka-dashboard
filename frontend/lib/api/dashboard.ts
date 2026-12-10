import type { Overview } from "@/types/api";

import { apiFetch } from "./client";

export async function getOverview(from: string, to: string): Promise<Overview> {
  const params = new URLSearchParams({ from, to });
  return apiFetch<Overview>(`/reports/overview?${params.toString()}`);
}