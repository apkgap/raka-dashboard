import type {
  CreateOrderInput,
  CreateOrderResponse,
  OrderDetailResponse,
  OrderListResponse,
  OrderStatus,
} from "@/types/api";

import { apiFetch, ensureCsrf } from "./client";
import { toQuery } from "./query";

export type OrderListParams = {
  query?: string;
  from?: string;
  to?: string;
  price_grade?: string;
  talk_grade?: string;
  urgency_grade?: string;
  channel?: string;
  source?: string;
  status?: OrderStatus | "";
  page: number;
  limit: number;
};

export async function getOrders(
  params: OrderListParams,
  signal?: AbortSignal,
): Promise<OrderListResponse> {
  return apiFetch<OrderListResponse>(`/orders?${toQuery(params)}`, { signal });
}

export async function getOrder(
  id: number,
  signal?: AbortSignal,
): Promise<OrderDetailResponse> {
  return apiFetch<OrderDetailResponse>(`/orders/${id}`, { signal });
}

/**
 * Create a POS order. The payload carries quantities, an optional price
 * override, shipping, fees and one payment only; the server derives every
 * total, the order number and the frozen cost.
 */
export async function createOrder(
  input: CreateOrderInput,
  signal?: AbortSignal,
): Promise<CreateOrderResponse> {
  await ensureCsrf();
  return apiFetch<CreateOrderResponse>("/orders", {
    method: "POST",
    body: JSON.stringify(input),
    signal,
  });
}

export const orderStatusValues: OrderStatus[] = [
  "pending",
  "paid",
  "shipped",
  "refunded",
  "cancelled",
];