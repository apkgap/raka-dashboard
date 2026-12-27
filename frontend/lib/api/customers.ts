import type {
  Customer,
  CustomerCreateInput,
  CustomerDetailResponse,
  CustomerListResponse,
  CustomerMergeResponse,
  CustomerMetaField,
  CustomerMetaFieldsResponse,
  CustomerResponse,
  CustomerSort,
  CustomerTraitsPatch,
  CustomerWriteInput,
} from "@/types/api";

import { apiFetch, ensureCsrf } from "./client";
import { toQuery } from "./query";

export type CustomerListParams = {
  query?: string;
  price_grade?: string;
  talk_grade?: string;
  urgency_grade?: string;
  type?: string;
  channel?: string;
  sort?: CustomerSort;
  dir?: "asc" | "desc";
  page: number;
  limit: number;
};

function unwrapCustomer(payload: Customer | CustomerResponse): Customer {
  return "customer" in payload ? payload.customer : payload;
}

export async function getCustomers(
  params: CustomerListParams,
  signal?: AbortSignal,
): Promise<CustomerListResponse> {
  return apiFetch<CustomerListResponse>(`/customers?${toQuery(params)}`, {
    signal,
  });
}

export async function getCustomer(
  ref: string,
  signal?: AbortSignal,
): Promise<CustomerDetailResponse> {
  const result = await apiFetch<CustomerDetailResponse>(
    `/customers/${encodeURIComponent(ref)}`,
    {
      signal,
    },
  );
  return {
    ...result,
    customer: {
      ...result.customer,
      meta: result.customer.meta ?? result.meta ?? [],
    },
  };
}

export async function getCustomerMetaFields(
  signal?: AbortSignal,
): Promise<CustomerMetaField[]> {
  const result = await apiFetch<
    CustomerMetaField[] | CustomerMetaFieldsResponse
  >("/customers/meta-fields", { signal });
  return Array.isArray(result) ? result : (result.items ?? []);
}

export async function createCustomer(
  input: CustomerCreateInput,
  signal?: AbortSignal,
): Promise<Customer> {
  await ensureCsrf();
  const result = await apiFetch<Customer | CustomerResponse>("/customers", {
    method: "POST",
    body: JSON.stringify(input),
    signal,
  });
  return unwrapCustomer(result);
}

export async function updateCustomer(
  ref: string,
  patch: CustomerWriteInput,
  signal?: AbortSignal,
): Promise<Customer> {
  await ensureCsrf();
  const result = await apiFetch<Customer | CustomerResponse>(
    `/customers/${encodeURIComponent(ref)}`,
    {
      method: "PATCH",
      body: JSON.stringify(patch),
      signal,
    },
  );
  return unwrapCustomer(result);
}

export async function deleteCustomer(
  ref: string,
  signal?: AbortSignal,
): Promise<void> {
  await ensureCsrf();
  await apiFetch<void>(`/customers/${encodeURIComponent(ref)}`, {
    method: "DELETE",
    signal,
  });
}

export async function updateCustomerTraits(
  ref: string,
  patch: CustomerTraitsPatch,
  signal?: AbortSignal,
): Promise<Customer> {
  await ensureCsrf();
  return apiFetch<Customer>(`/customers/${encodeURIComponent(ref)}/traits`, {
    method: "PATCH",
    body: JSON.stringify(patch),
    signal,
  });
}

export async function mergeCustomers(
  fromId: number,
  toId: number,
  signal?: AbortSignal,
): Promise<CustomerMergeResponse> {
  await ensureCsrf();
  return apiFetch<CustomerMergeResponse>("/customers/merge", {
    method: "POST",
    body: JSON.stringify({ from_id: fromId, to_id: toId }),
    signal,
  });
}