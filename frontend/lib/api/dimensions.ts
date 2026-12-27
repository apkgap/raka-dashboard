import type { Dimensions } from "@/types/api";

import { apiFetch } from "./client";

export type DimensionGroupKey = keyof Dimensions;

export type CreateDimensionPayload = {
  code: string;
  label_th: string;
  description?: string | null;
  rounds_min?: number | null;
  rounds_max?: number | null;
  typical_discount_satang?: number | null;
  min_margin_pct?: number | null;
  sla_hours?: number | null;
  risk_level?: string;
  requires_prepayment?: boolean;
  is_reseller?: boolean;
  is_repeat?: boolean;
  needs_tracking?: boolean;
  kind?: string;
  is_negative?: boolean;
};

export async function getDimensions(signal?: AbortSignal): Promise<Dimensions> {
  return apiFetch<Dimensions>("/dimensions", { signal });
}

export async function createDimensionItem(
  group: DimensionGroupKey,
  payload: CreateDimensionPayload,
): Promise<unknown> {
  return apiFetch(`/dimensions/${encodeURIComponent(group)}`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateDimensionItem(
  group: DimensionGroupKey,
  id: number,
  payload: Omit<CreateDimensionPayload, "code">,
): Promise<unknown> {
  return apiFetch(`/dimensions/${encodeURIComponent(group)}/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
