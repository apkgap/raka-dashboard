import type {
  ProductCreateInput,
  ProductDetailResponse,
  ProductFacets,
  ProductListItem,
  ProductListResponse,
  ProductResponse,
  ProductSort,
  ProductStatus,
  ProductStockFilter,
  ProductWriteInput,
  StockAdjustInput,
  StockAdjustResponse,
} from "@/types/api";

import { apiFetch, ensureCsrf } from "./client";
import { toQuery } from "./query";

export type ProductListParams = {
  query?: string;
  status?: ProductStatus | "";
  category?: string;
  brand?: string;
  stock?: ProductStockFilter | "";
  sort?: ProductSort;
  dir?: "asc" | "desc";
  page: number;
  limit: number;
};

export async function getProducts(
  params: ProductListParams,
  signal?: AbortSignal,
): Promise<ProductListResponse> {
  return apiFetch<ProductListResponse>(`/products?${toQuery(params)}`, {
    signal,
  });
}

export async function getProductFacets(
  signal?: AbortSignal,
): Promise<ProductFacets> {
  return apiFetch<ProductFacets>("/products/facets", { signal });
}

export async function getProduct(
  ref: string,
  signal?: AbortSignal,
): Promise<ProductDetailResponse> {
  return apiFetch<ProductDetailResponse>(`/products/${encodeURIComponent(ref)}`, { signal });
}

export async function createProduct(
  input: ProductCreateInput,
  signal?: AbortSignal,
): Promise<ProductResponse> {
  await ensureCsrf();
  return apiFetch<ProductResponse>("/products", {
    method: "POST",
    body: JSON.stringify(input),
    signal,
  });
}

export async function updateProduct(
  ref: string,
  patch: ProductWriteInput,
  signal?: AbortSignal,
): Promise<ProductResponse> {
  await ensureCsrf();
  return apiFetch<ProductResponse>(`/products/${encodeURIComponent(ref)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
    signal,
  });
}

export type ProductLookupMatch = ProductListItem & {
  match_type: "exact_sku" | "sku" | "name";
};

export type ProductLookupResponse = {
  code: string;
  items: ProductLookupMatch[];
};

export async function lookupProductsByCode(
  code: string,
  signal?: AbortSignal,
): Promise<ProductLookupResponse> {
  return apiFetch<ProductLookupResponse>(
    `/products/lookup?${toQuery({ code })}`,
    { signal },
  );
}

export async function adjustProductStock(
  ref: string,
  input: StockAdjustInput,
  signal?: AbortSignal,
): Promise<StockAdjustResponse> {
  await ensureCsrf();
  return apiFetch<StockAdjustResponse>(
    `/products/${encodeURIComponent(ref)}/stock`,
    {
      method: "POST",
      body: JSON.stringify(input),
      signal,
    },
  );
}