"use client";

import { useRef, useState, type ReactNode } from "react";
import { RiAddLine } from "@remixicon/react";

import { getProducts } from "@/lib/api/products";
import { PickerNotice, PickerSkeleton, usePickerSearch } from "./picker-search";
import { formatTHB } from "@/lib/format";
import type { ProductListItem } from "@/types/api";
import { StockBadge } from "@/components/products/product-badges";
import { SearchInput } from "@/components/dashboard/search-input";
import { SkuLabelScanner } from "@/components/products/sku-label-scanner";
import { Badge } from "@/components/ui/badge";

const RESULT_LIMIT = 8;
function searchItems(query: string, signal: AbortSignal) {
  return getProducts(
    { query, status: "active", sort: "name", page: 1, limit: RESULT_LIMIT },
    signal,
  );
}

export function PosProductPicker({
  onAdd,
  disabled,
  action,
}: {
  onAdd: (product: ProductListItem) => void;
  disabled?: boolean;
  /** Rendered next to the search box, for the "add product" trigger. */
  action?: ReactNode;
}) {
  const searchBox = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const { searching, loading, error, results, retry } = usePickerSearch(
    disabled ? "" : query,
    searchItems,
  );

  return (
    <div
      id="pos-product-picker-div-1"
      data-testid="pos-product-picker-div-1"
      className="space-y-2"
    >
      <div
        id="pos-product-picker-div-2"
        data-testid="pos-product-picker-div-2"
        className="flex items-start gap-2"
      >
        <div
          id="pos-product-picker-div-3"
          data-testid="pos-product-picker-div-3"
          ref={searchBox}
          className="min-w-0 flex-1"
        >
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="ค้นหาสินค้า หรือ SKU"
            ariaLabel="ค้นหาสินค้าเพื่อเพิ่มในออเดอร์"
          />
        </div>
        <div
          id="pos-product-picker-div-4"
          data-testid="pos-product-picker-div-4"
          className="flex shrink-0 items-center gap-1.5 max-sm:[&>button]:w-11 max-sm:[&>button]:px-0 max-sm:[&>button]:text-[0px] max-sm:[&>button]:gap-0"
        >
          <SkuLabelScanner
            mode="select-product"
            triggerLabel="สแกนฉลาก"
            triggerSize="default"
            triggerClassName="h-9 gap-1.5"
            disabled={disabled}
            onSelectProduct={onAdd}
          />
          {action}
        </div>
      </div>

      {loading && <PickerSkeleton label="กำลังค้นหาสินค้า" />}
      {searching && !loading && !results.length && (
        <PickerNotice
          kind="product"
          failed={error}
          onAction={() => {
            if (error) retry();
            else setQuery("");
            searchBox.current?.querySelector("input")?.focus();
          }}
        />
      )}

      {results.length > 0 && (
        <ul
          id="pos-product-picker-ul-1"
          data-testid="pos-product-picker-ul-1"
          className="max-h-[min(36dvh,18rem)] divide-y overflow-y-auto overscroll-contain rounded-lg border"
        >
          {results.map((product) => (
            <li
              id={`pos-product-picker-li-1-${product.id}`}
              className="pos-product-picker-li-1"
              data-testid="pos-product-picker-li-1"
              key={product.id}
            >
              <button
                id={`pos-product-picker-button-1-${product.id}`}
                data-testid="pos-product-picker-button-1"
                type="button"
                disabled={disabled}
                onClick={() => {
                  onAdd(product);
                  setQuery("");
                }}
                className="flex w-full flex-col gap-2 px-3 py-2.5 text-left text-sm hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-row sm:items-center sm:justify-between"
              >
                <span
                  id={`pos-product-picker-span-1-${product.id}`}
                  data-testid="pos-product-picker-span-1"
                  className="min-w-0 space-y-0.5"
                >
                  <span
                    id={`pos-product-picker-span-2-${product.id}`}
                    data-testid="pos-product-picker-span-2"
                    className="flex flex-wrap items-center gap-2"
                  >
                    <span
                      id={`pos-product-picker-span-3-${product.id}`}
                      data-testid="pos-product-picker-span-3"
                      className="font-medium"
                    >
                      {product.name}
                    </span>
                    {product.cost_source === "unknown" && (
                      <span
                        data-testid="pos-product-picker-Badge-1"
                        id={`pos-product-picker-Badge-1-${product.id}`}
                        className="inline-flex items-center whitespace-nowrap rounded-md border border-[#9B6E29] bg-[#9B6E29] px-2.5 py-0.5 text-xs font-light text-[#FCF7EE] dark:border-[#7A5E2E] dark:bg-[#332919] dark:text-[#F0E1BE]"
                        title="ยังไม่ทราบต้นทุนของสินค้านี้ กำไรจะไม่ถูกต้อง"
                      >
                        ไม่ทราบต้นทุน
                      </span>
                    )}
                  </span>
                  <span
                    id={`pos-product-picker-span-4-${product.id}`}
                    data-testid="pos-product-picker-span-4"
                    className="block text-xs text-muted-foreground"
                  >
                    {product.sku ?? "ไม่มี SKU"}
                    {product.brand ? ` · ${product.brand}` : ""}
                  </span>
                </span>
                <span
                  id={`pos-product-picker-span-5-${product.id}`}
                  data-testid="pos-product-picker-span-5"
                  className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end"
                >
                  <span
                    id={`pos-product-picker-span-6-${product.id}`}
                    data-testid="pos-product-picker-span-6"
                    className="whitespace-nowrap tabular-nums"
                  >
                    {formatTHB(product.price_satang)}
                  </span>
                  <StockBadge
                    stockQty={product.stock_qty}
                    lowStockThreshold={product.low_stock_threshold}
                    tracked={product.stock_tracked}
                  />
                  <Badge
                    data-testid="pos-product-picker-Badge-2"
                    id={`pos-product-picker-Badge-2-${product.id}`}
                    variant="secondary"
                    className="gap-1"
                  >
                    <RiAddLine
                      data-testid="pos-product-picker-RiAddLine-1"
                      id={`pos-product-picker-RiAddLine-1-${product.id}`}
                      className="h-3 w-3"
                    />
                    เพิ่ม
                  </Badge>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {results.length > 0 && (
        <p
          id="pos-product-picker-p-5"
          data-testid="pos-product-picker-p-5"
          className="text-xs text-muted-foreground"
        >
          สต็อกที่แสดงใช้ประกอบการตัดสินใจเท่านั้น ออเดอร์รอบนี้ยังไม่ตัดสต็อก
        </p>
      )}
    </div>
  );
}
