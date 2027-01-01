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
  sort?:
    | "order_no"
    | "date"
    | "customer"
    | "overall_grade"
    | "price_grade"
    | "talk_grade"
    | "urgency_grade"
    | "qty"
    | "revenue"
    | "profit"
    | "status";
  dir?: "asc" | "desc";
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
  id: string | number,
  signal?: AbortSignal,
): Promise<OrderDetailResponse> {
  return apiFetch<OrderDetailResponse>(`/orders/${encodeURIComponent(String(id))}`, { signal });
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

export type UpdateOrderItemInput = {
  id: number;
  qty: number;
  unit_price_satang: number;
  unit_cost_satang: number;
};

export type UpdateOrderInput = {
  customer_id?: number;
  sale_date?: string;
  delivery_channel_code?: string;
  payment_method_code?: string;
  shipping_address?: string;
  is_personal?: boolean;
  is_installment?: boolean;
  installment_interval_value?: number | null;
  installment_interval_unit?: "day" | "week" | "month" | null;
  installment_count?: number | null;
  installment_due_date?: string | null;
  status?: OrderStatus;
  payment_status?: "unpaid" | "partial" | "paid" | "refunded";
  paid_total_satang?: number;
  bargained_total_satang?: number;
  shipping_paid_satang?: number;
  shipping_actual_satang?: number;
  fees_satang?: number;
  tracking_no?: string;
  notes?: string;
  items?: UpdateOrderItemInput[];
};

export async function updateOrder(
  id: string | number,
  input: UpdateOrderInput,
  signal?: AbortSignal,
): Promise<OrderDetailResponse> {
  await ensureCsrf();
  return apiFetch<OrderDetailResponse>(`/orders/${encodeURIComponent(String(id))}`, {
    method: "PATCH",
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