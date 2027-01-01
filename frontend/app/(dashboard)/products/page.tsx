"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RiArrowRightSLine, RiRefreshLine } from "@remixicon/react";

import { ApiError } from "@/lib/api/client";
import { getProductFacets, getProducts } from "@/lib/api/products";
import { formatCount, formatMargin, formatTHB } from "@/lib/format";
import { productCategoryLabel } from "@/lib/product-categories";
import { useAuthStore } from "@/stores/auth";
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
import type {
  ProductFacets,
  ProductListItem,
  ProductListResponse,
  ProductSort,
  ProductStatus,
  ProductStockFilter,
} from "@/types/api";
import {
  NeedsDataBadge,
  ProductStatusBadge,
  StockBadge,
  needsProductData,
  productStatusLabels,
} from "@/components/products/product-badges";
import { CreateProductSheet } from "@/components/products/product-create-sheet";
import { ProductThumb } from "@/components/products/product-thumb";
import {
  CompactFilterBar,
  type ActiveFilterChip,
} from "@/components/dashboard/compact-filter-bar";
import { ExportMenu } from "@/components/exports/export-menu";
import { FilterSelect } from "@/components/dashboard/filter-select";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { Pagination } from "@/components/dashboard/pagination";
import { SearchInput } from "@/components/dashboard/search-input";
import { PageHeader } from "@/components/layout/page-header";
import { ProductStatsPanel } from "@/components/stats/product-stats";
import { StatsPanel } from "@/components/stats/stats-panel";
import { Button } from "@/components/ui/button";
import { EntitySheet } from "@/components/ui/entity-sheet";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  SortableHead,
  nextSortState,
  type SortDir,
} from "@/components/ui/sortable-head";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const READ_ROLES = ["owner", "admin", "manager", "viewer"];
const WRITE_ROLES = ["owner", "admin", "manager"];
const DEFAULT_LIMIT = 25;

const sortOptions: { value: ProductSort; label: string }[] = [
  { value: "name", label: "ชื่อ (ก-ฮ)" },
  { value: "revenue", label: "รายได้รวม (มากไปน้อย)" },
  { value: "stock", label: "สต็อกคงเหลือ" },
];

const stockOptions: { value: ProductStockFilter; label: string }[] = [
  { value: "low", label: "สต็อกต่ำ (ถึงเกณฑ์)" },
  { value: "out", label: "สต็อกหมด" },
];

function toError(error: unknown, fallback: string): Error {
  return error instanceof Error ? error : new Error(fallback);
}

function statusLabel(value: string): string {
  return value === "active" || value === "archived"
    ? productStatusLabels[value]
    : value;
}

export default function ProductsPage() {
  const canSeeMargin = useCanSeeMargin();
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && READ_ROLES.includes(role);
  const canWrite = !!role && WRITE_ROLES.includes(role);

  const [facets, setFacets] = useState<ProductFacets | null>(null);
  const [facetsError, setFacetsError] = useState<Error | null>(null);

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<ProductStatus | "">("");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [stock, setStock] = useState<ProductStockFilter | "">("");
  const [sort, setSort] = useState<ProductSort>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  function handleSort(column: ProductSort, defaultDir: SortDir) {
    const next = nextSortState(sort, sortDir, column, defaultDir);
    setSort(next.sort);
    setSortDir(next.dir);
    setPage(1);
  }

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [data, setData] = useState<ProductListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedProduct, setSelectedProduct] = useState<ProductListItem | null>(null);

  const [applied, setApplied] = useState({
    query: "",
    status: "" as ProductStatus | "",
    category: "",
    brand: "",
    stock: "" as ProductStockFilter | "",
  });

  const filterDirty =
    query.trim() !== applied.query.trim() ||
    status !== applied.status ||
    category !== applied.category ||
    brand !== applied.brand ||
    stock !== applied.stock;

  function applyFilters() {
    setApplied({
      query,
      status,
      category,
      brand,
      stock,
    });
    setPage(1);
  }

  useEffect(() => {
    if (!allowed) {
      return;
    }

    const controller = new AbortController();

    getProductFacets(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setFacets(result);
          setFacetsError(null);
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setFacetsError(
            toError(err, "ไม่สามารถโหลดตัวเลือกหมวดหมู่และแบรนด์ได้"),
          );
        }
      });

    return () => controller.abort();
  }, [allowed, reloadKey]);

  useEffect(() => {
    if (!allowed) {
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getProducts(
      {
        query: applied.query,
        status: applied.status,
        category: applied.category,
        brand: applied.brand,
        stock: applied.stock,
        sort,
        dir: sortDir,
        page,
        limit,
      },
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) {
          return;
        }

        const lastPage = Math.max(1, Math.ceil(result.total / result.limit));
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }

        setData(result);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setData(null);
        setError(toError(err, "ไม่สามารถโหลดรายการสินค้าได้"));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    allowed,
    applied,
    limit,
    page,
    reloadKey,
    sort,
    sortDir,
  ]);

  const notReady =
    error instanceof ApiError && (error.status === 404 || error.status === 501);

  function resetPage() {
    setPage(1);
  }

  if (!allowed) {
    return (
      <div id="products-div-1" data-testid="products-div-1" className="space-y-4">
        <PageHeader
          title="สินค้า"
          description="จัดการสินค้า ราคา ต้นทุน และสต็อกสำหรับ owner, admin, manager และ viewer"
        />
        <NoAccess
          title="ไม่มีสิทธิ์ดูข้อมูลสินค้า"
          description="ข้อมูลสินค้าเปิดให้ owner, admin, manager และ viewer เท่านั้น เพราะมีต้นทุนและกำไรอยู่ในข้อมูล"
        />
      </div>
    );
  }

  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  function resetAllFilters() {
    setQuery("");
    setStatus("");
    setCategory("");
    setBrand("");
    setStock("");
    setApplied({
      query: "",
      status: "",
      category: "",
      brand: "",
      stock: "",
    });
    resetPage();
  }

  const activeChips: ActiveFilterChip[] = [];
  if (applied.status) {
    activeChips.push({
      key: "status",
      label: `สถานะ: ${statusLabel(applied.status)}`,
      onClear: () => {
        setStatus("");
        setApplied((prev) => ({ ...prev, status: "" }));
        resetPage();
      },
    });
  }
  if (applied.category) {
    activeChips.push({
      key: "category",
      label: `หมวดหมู่: ${applied.category}`,
      onClear: () => {
        setCategory("");
        setApplied((prev) => ({ ...prev, category: "" }));
        resetPage();
      },
    });
  }
  if (applied.brand) {
    activeChips.push({
      key: "brand",
      label: `แบรนด์: ${applied.brand}`,
      onClear: () => {
        setBrand("");
        setApplied((prev) => ({ ...prev, brand: "" }));
        resetPage();
      },
    });
  }
  if (applied.stock) {
    const match = stockOptions.find((o) => o.value === applied.stock);
    activeChips.push({
      key: "stock",
      label: `สต็อก: ${match ? match.label : applied.stock}`,
      onClear: () => {
        setStock("");
        setApplied((prev) => ({ ...prev, stock: "" }));
        resetPage();
      },
    });
  }

  const activeFilterCount = [status, category, brand, stock].filter(Boolean).length;

  return (
    <div id="products-div-2" data-testid="products-div-2" className="space-y-4">
      <PageHeader
        title="สินค้า"
        description="ค้นหา กรองตามหมวดหมู่และสต็อก และติดตามต้นทุนกับยอดขายของแต่ละสินค้า"
        actions={
          <div
            id="products-header-actions"
            className="grid w-full grid-cols-2 gap-2 lg:flex lg:w-auto lg:items-center lg:gap-2"
          >
            <CreateProductSheet
              disabled={!canWrite}
              triggerClassName="col-span-2 w-full justify-center lg:col-auto lg:w-auto"
              onCreated={() => setReloadKey((value) => value + 1)}
            />
            <div id="products-header-export" className="w-full lg:w-auto [&>button]:h-9 [&>button]:w-full lg:[&>button]:w-auto">
              <ExportMenu
                module="products"
                params={{
                  query: applied.query || undefined,
                  status: applied.status || undefined,
                  category: applied.category || undefined,
                  brand: applied.brand || undefined,
                  stock: applied.stock || undefined,
                }}
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-9 w-full justify-center lg:w-auto"
              onClick={() => setReloadKey((value) => value + 1)}
              disabled={loading}
            >
              <RiRefreshLine
                className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"}
              />
              รีเฟรช
            </Button>
          </div>
        }
      />

      <CompactFilterBar
        id="products-filter-bar"
        loading={loading}
        dirty={filterDirty}
        onApply={applyFilters}
        onReset={resetAllFilters}
        activeCount={activeFilterCount}
        chips={activeChips}
        searchSlot={
          <SearchInput
            value={query}
            onChange={(value) => {
              setQuery(value);
              resetPage();
            }}
            placeholder="ค้นหาชื่อสินค้า SKU หรือรุ่น"
          />
        }
        filterFields={
          <>
            <div className="min-w-0 space-y-1">
              <span className="text-[13px] font-medium text-muted-foreground">สถานะ</span>
              <FilterSelect
                value={status}
                onChange={(value) => {
                  setStatus(value === "" ? "" : (value as ProductStatus));
                  resetPage();
                }}
                placeholder="ทั้งหมด"
                disabled={!facets}
                className="h-9 w-full sm:w-full sm:min-w-0"
                options={(facets?.statuses ?? []).map((option) => ({
                  value: option.value,
                  label: `${statusLabel(option.value)} (${formatCount(option.count)})`,
                }))}
              />
            </div>
            <div className="min-w-0 space-y-1">
              <span className="text-[13px] font-medium text-muted-foreground">หมวดหมู่</span>
              <FilterSelect
                value={category}
                onChange={(value) => {
                  setCategory(value);
                  resetPage();
                }}
                placeholder="ทั้งหมด"
                disabled={!facets}
                className="h-9 w-full sm:w-full sm:min-w-0"
                options={(facets?.categories ?? []).map((option) => ({
                  value: option.value,
                  label: `${option.value} (${formatCount(option.count)})`,
                }))}
              />
            </div>
            <div className="min-w-0 space-y-1">
              <span className="text-[13px] font-medium text-muted-foreground">แบรนด์</span>
              <FilterSelect
                value={brand}
                onChange={(value) => {
                  setBrand(value);
                  resetPage();
                }}
                placeholder="ทั้งหมด"
                disabled={!facets}
                className="h-9 w-full sm:w-full sm:min-w-0"
                options={(facets?.brands ?? []).map((option) => ({
                  value: option.value,
                  label: `${option.value} (${formatCount(option.count)})`,
                }))}
              />
            </div>
            <div className="min-w-0 space-y-1">
              <span className="text-[13px] font-medium text-muted-foreground">สต็อก</span>
              <FilterSelect
                value={stock}
                onChange={(value) => {
                  setStock(value === "" ? "" : (value as ProductStockFilter));
                  resetPage();
                }}
                placeholder="ทั้งหมด"
                className="h-9 w-full sm:w-full sm:min-w-0"
                options={stockOptions}
              />
            </div>
            <div className="min-w-0 space-y-1 sm:col-span-2">
              <span className="text-[13px] font-medium text-muted-foreground">เรียงตาม</span>
              <FilterSelect
                value={sort}
                onChange={(value) => {
                  setSort((value || "name") as ProductSort);
                  resetPage();
                }}
                placeholder="เรียงตาม"
                options={sortOptions}
                allowEmpty={false}
                className="h-9 w-full sm:w-full sm:min-w-0"
              />
            </div>
          </>
        }
      />

      {facetsError && (
        <LoadError
          error={facetsError}
          notReadyPath="/api/v1/products/facets"
        />
      )}

      {error && (
        <LoadError
          error={error}
          notReadyPath="/api/v1/products"
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      )}

      <StatsPanel
        title="สถิติสินค้า"
        description="สถานะ ช่วงราคา หมวดหมู่ และหมวด × เดือน — โหลดเมื่อกดแสดงสถิติ"
      >
        <ProductStatsPanel />
      </StatsPanel>

      <Card data-testid="products-Card-2" id="products-Card-2" className="products-Card-2">
        <CardHeader data-testid="products-CardHeader-2" id="products-CardHeader-2" className="products-CardHeader-2">
          <CardTitle data-testid="products-CardTitle-2" id="products-CardTitle-2" className="products-CardTitle-2">รายการสินค้า</CardTitle>
          <CardDescription data-testid="products-CardDescription-2" id="products-CardDescription-2" className="products-CardDescription-2">
            {notReady
              ? "ตารางพร้อมใช้งานเมื่อ API เปิดให้บริการ"
              : "คลิกชื่อสินค้าเพื่อดูต้นทุน สต็อก และประวัติการเคลื่อนไหว ป้าย ต้องเติมข้อมูล คือสินค้าที่นำเข้าจากไฟล์งานเดิมและยังไม่มี SKU กับต้นทุน"}
          </CardDescription>
        </CardHeader>
        <CardContent data-testid="products-CardContent-2" id="products-CardContent-2" className="space-y-4">
          {/* Mobile & Tablet cards (tap to open popup) */}
          <div id="products-mobile-list" data-testid="products-mobile-list" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:hidden">
            {loading &&
              Array.from({ length: 6 }).map((_, index) => (
                <Skeleton
                  id={`products-mobile-skel-${index}`}
                  data-testid="products-mobile-skel"
                  key={`m-skel-${index}`}
                  className="h-16 w-full rounded-xl"
                />
              ))}

            {!loading && !error && items.length === 0 && (
              <p id="products-mobile-empty" data-testid="products-mobile-empty" className="py-10 text-center text-sm text-muted-foreground sm:col-span-2">
                ไม่พบสินค้าที่ตรงกับเงื่อนไข
              </p>
            )}

            {!loading && items.map((product) => (
              <button
                id={`products-card-toggle-${product.id}`}
                data-testid="products-card-toggle"
                key={product.id}
                type="button"
                onClick={() => setSelectedProduct(product)}
                className="flex w-full min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-border bg-muted/40 p-3 text-left shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-border dark:bg-card"
              >
                <ProductThumb path={product.image_path} name={product.name} />
                <div id={`products-card-main-${product.id}`} data-testid="products-card-main" className="min-w-0 flex-1 space-y-1">
                  <div id={`products-card-top-${product.id}`} data-testid="products-card-top" className="flex items-center gap-1.5">
                    <span id={`products-card-name-${product.id}`} data-testid="products-card-name" className="truncate text-sm font-medium text-foreground">
                      {product.name}
                    </span>
                    {needsProductData(product) && <NeedsDataBadge />}
                  </div>
                  <div id={`products-card-meta-${product.id}`} data-testid="products-card-meta" className="flex flex-wrap items-center gap-2 text-xs">
                    {canSeeMargin ? (
                      <span id={`products-card-cost-${product.id}`} data-testid="products-card-cost" className="tabular-nums text-muted-foreground">
                        ทุน:{" "}
                        <span id={`products-card-cost-val-${product.id}`} data-testid="products-card-cost-val" className="font-medium text-foreground">
                          {product.cost_source === "unknown"
                            ? "ไม่ทราบ"
                            : formatTHB(product.cost_satang)}
                        </span>
                      </span>
                    ) : (
                      <span id={`products-card-price-mini-${product.id}`} data-testid="products-card-price-mini" className="tabular-nums text-muted-foreground">
                        {formatTHB(product.price_satang)}
                      </span>
                    )}
                    <StockBadge
                      stockQty={product.stock_qty}
                      lowStockThreshold={product.low_stock_threshold}
                      tracked={product.stock_tracked}
                    />
                  </div>
                </div>
                <RiArrowRightSLine
                  id={`products-card-chevron-${product.id}`}
                  data-testid="products-card-chevron"
                  className="h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>

          <EntitySheet
            open={selectedProduct !== null}
            onOpenChange={(open) => {
              if (!open) setSelectedProduct(null);
            }}
            title={selectedProduct?.name ?? "รายละเอียดสินค้า"}
            description={
              selectedProduct
                ? `${selectedProduct.brand ?? "ไม่ระบุแบรนด์"} · ${productCategoryLabel(selectedProduct.category)}`
                : undefined
            }
            size="md"
            desktopCentered
            footer={{
              cancelLabel: "ปิด",
              secondary: selectedProduct ? (
                <Button
                  id="products-sheet-open-btn"
                  data-testid="products-sheet-open-btn"
                  asChild
                  className="w-full sm:w-auto"
                >
                  <Link
                    id="products-sheet-open-link"
                    data-testid="products-sheet-open-link"
                    href={`/products/${selectedProduct.slug}`}
                  >
                    เปิดดูสินค้า
                  </Link>
                </Button>
              ) : undefined,
            }}
          >
            {selectedProduct && (
              <div id="products-sheet-body" data-testid="products-sheet-body" className="space-y-4">
                <div id="products-sheet-head" data-testid="products-sheet-head" className="flex items-center gap-3">
                  <ProductThumb path={selectedProduct.image_path} name={selectedProduct.name} />
                  <div id="products-sheet-head-meta" data-testid="products-sheet-head-meta" className="min-w-0 space-y-1">
                    <div id="products-sheet-badges" data-testid="products-sheet-badges" className="flex flex-wrap items-center gap-1.5">
                      <ProductStatusBadge status={selectedProduct.status} />
                      <StockBadge
                        stockQty={selectedProduct.stock_qty}
                        lowStockThreshold={selectedProduct.low_stock_threshold}
                        tracked={selectedProduct.stock_tracked}
                      />
                    </div>
                    <p id="products-sheet-sku" data-testid="products-sheet-sku" className="truncate text-xs text-muted-foreground">
                      SKU: {selectedProduct.sku ?? "ไม่มี SKU"}
                      {selectedProduct.model ? ` · ${selectedProduct.model}` : ""}
                    </p>
                  </div>
                </div>

                <div id="products-sheet-grid" data-testid="products-sheet-grid" className="grid grid-cols-2 gap-3 rounded-xl border border-border/80 bg-muted/30 p-3 text-xs dark:border-border dark:bg-card">
                  <div className="products-sheet-price" id="products-sheet-price" data-testid="products-sheet-price">
                    <span id="products-sheet-price-lbl" data-testid="products-sheet-price-lbl" className="block text-muted-foreground">ราคาตั้ง</span>
                    <span id="products-sheet-price-val" data-testid="products-sheet-price-val" className="text-sm font-semibold tabular-nums text-foreground">
                      {formatTHB(selectedProduct.price_satang)}
                    </span>
                  </div>
                  {canSeeMargin ? (
                    <div className="products-sheet-cost" id="products-sheet-cost" data-testid="products-sheet-cost">
                      <span id="products-sheet-cost-lbl" data-testid="products-sheet-cost-lbl" className="block text-muted-foreground">ต้นทุน</span>
                      <span id="products-sheet-cost-val" data-testid="products-sheet-cost-val" className="text-sm font-semibold tabular-nums text-foreground">
                        {selectedProduct.cost_source === "unknown"
                          ? "ไม่ทราบ"
                          : formatTHB(selectedProduct.cost_satang)}
                      </span>
                    </div>
                  ) : null}
                  {canSeeMargin ? (
                    <div className="products-sheet-margin" id="products-sheet-margin" data-testid="products-sheet-margin">
                      <span id="products-sheet-margin-lbl" data-testid="products-sheet-margin-lbl" className="block text-muted-foreground">กำไร %</span>
                      <span id="products-sheet-margin-val" data-testid="products-sheet-margin-val" className="text-sm font-semibold tabular-nums text-foreground">
                        {selectedProduct.cost_source === "unknown"
                          ? "—"
                          : formatMargin(selectedProduct.margin_bp)}
                      </span>
                    </div>
                  ) : null}
                  <div className="products-sheet-sold" id="products-sheet-sold" data-testid="products-sheet-sold">
                    <span id="products-sheet-sold-lbl" data-testid="products-sheet-sold-lbl" className="block text-muted-foreground">ขายแล้ว</span>
                    <span id="products-sheet-sold-val" data-testid="products-sheet-sold-val" className="text-sm font-semibold tabular-nums text-foreground">
                      {formatCount(selectedProduct.units_sold)} ชิ้น
                    </span>
                  </div>
                  <div id="products-sheet-rev" data-testid="products-sheet-rev" className="col-span-2 border-t border-border/70 pt-2">
                    <span id="products-sheet-rev-lbl" data-testid="products-sheet-rev-lbl" className="block text-muted-foreground">ยอดขายรวม</span>
                    <span id="products-sheet-rev-val" data-testid="products-sheet-rev-val" className="text-sm font-semibold tabular-nums text-foreground">
                      {formatTHB(selectedProduct.revenue_satang)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </EntitySheet>

          {/* Desktop table */}
          <div id="products-desktop-table" data-testid="products-desktop-table" className="hidden lg:block">
          <Table data-testid="products-Table-1" id="products-Table-1" className="products-Table-1">
            <TableHeader data-testid="products-TableHeader-1" id="products-TableHeader-1" className="products-TableHeader-1">
              <TableRow data-testid="products-TableRow-1" id="products-TableRow-1" className="products-TableRow-1">
                <SortableHead loading={loading} id="products-TableHead-1" label="สินค้า" active={sort === "name"} dir={sortDir} onSort={() => handleSort("name", "asc")} />
                <SortableHead loading={loading} id="products-TableHead-2" label="แบรนด์" active={sort === "brand"} dir={sortDir} onSort={() => handleSort("brand", "asc")} className="hidden md:table-cell" />
                <SortableHead loading={loading} id="products-TableHead-3" label="ราคา" align="right" active={sort === "price"} dir={sortDir} onSort={() => handleSort("price", "desc")} />
                {canSeeMargin ? (
                  <>
                    <SortableHead loading={loading} id="products-TableHead-4" label="ต้นทุน" align="right" active={sort === "cost"} dir={sortDir} onSort={() => handleSort("cost", "desc")} />
                    <TableHead data-testid="products-TableHead-5" id="products-TableHead-5" className="hidden text-right lg:table-cell">
                      Margin
                    </TableHead>
                  </>
                ) : null}
                <SortableHead loading={loading} id="products-TableHead-6" label="สต็อก" align="right" active={sort === "stock"} dir={sortDir} onSort={() => handleSort("stock", "asc")} />
                <SortableHead loading={loading} id="products-TableHead-7" label="ขายแล้ว" align="right" active={sort === "sold"} dir={sortDir} onSort={() => handleSort("sold", "desc")} />
                <SortableHead loading={loading} id="products-TableHead-8" label="สถานะ" active={sort === "status"} dir={sortDir} onSort={() => handleSort("status", "asc")} />
                <TableHead data-testid="products-TableHead-9" id="products-TableHead-9" className="whitespace-nowrap text-right">รายละเอียด</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody data-testid="products-TableBody-1" id="products-TableBody-1" className="products-TableBody-1">
              {loading &&
                Array.from({ length: 6 }).map((_, index) => (
                  <TableRow data-testid="products-TableRow-2" id={`products-TableRow-2-${`skeleton-${index}`}`} className="products-TableRow-2" key={`skeleton-${index}`}>
                    <TableCell data-testid="products-TableCell-1" id={`products-TableCell-1-${`skeleton-${index}`}`} className="products-TableCell-1" colSpan={9}>
                      <Skeleton data-testid="products-Skeleton-1" id={`products-Skeleton-1-${`skeleton-${index}`}`} className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))}

              {!loading && !error && items.length === 0 && (
                <TableRow data-testid="products-TableRow-3" id="products-TableRow-3" className="products-TableRow-3">
                  <TableCell data-testid="products-TableCell-2" id="products-TableCell-2"
                    colSpan={9}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    ไม่พบสินค้าที่ตรงกับเงื่อนไข
                  </TableCell>
                </TableRow>
              )}

              {!loading && items.map((product) => (
                <TableRow data-testid="products-TableRow-4" id={`products-TableRow-4-${product.id}`} className="products-TableRow-4" key={product.id}>
                  <TableCell data-testid="products-TableCell-3" id={`products-TableCell-3-${product.id}`} className="min-w-[200px]">
                    <div id={`products-div-5-${product.id}`} data-testid="products-div-5" className="flex flex-wrap items-center gap-2">
                      <ProductThumb path={product.image_path} name={product.name} />
                      <Link data-testid="products-Link-1" id={`products-Link-1-${product.id}`}
                        href={`/products/${product.slug}`}
                        className="block max-w-[220px] truncate font-medium underline-offset-4 hover:underline"
                      >
                        {product.name}
                      </Link>
                      {needsProductData(product) && <NeedsDataBadge />}
                    </div>
                    <p id={`products-p-1-${product.id}`} data-testid="products-p-1" className="text-xs text-muted-foreground">
                      {product.sku ?? "ไม่มี SKU"}
                      {product.model ? ` · ${product.model}` : ""}
                    </p>
                  </TableCell>
                  <TableCell data-testid="products-TableCell-4" id={`products-TableCell-4-${product.id}`} className="hidden text-muted-foreground md:table-cell">
                    {product.brand ?? "-"}
                    <span id={`products-span-1-${product.id}`} data-testid="products-span-1" className="text-xs">
                      {" · "}
                      {productCategoryLabel(product.category)}
                    </span>
                  </TableCell>
                  <TableCell data-testid="products-TableCell-5" id={`products-TableCell-5-${product.id}`} className="whitespace-nowrap text-right tabular-nums">
                    {formatTHB(product.price_satang)}
                  </TableCell>
                  {canSeeMargin ? (
                    <>
                      <TableCell data-testid="products-TableCell-6" id={`products-TableCell-6-${product.id}`} className="whitespace-nowrap text-right tabular-nums">
                        {product.cost_source === "unknown" ? (
                          <span id={`products-span-1-${product.id}`} data-testid="products-span-1" className="text-xs text-muted-foreground">ไม่ทราบ</span>
                        ) : (
                          formatTHB(product.cost_satang)
                        )}
                      </TableCell>
                      <TableCell data-testid="products-TableCell-7" id={`products-TableCell-7-${product.id}`} className="hidden whitespace-nowrap text-right tabular-nums lg:table-cell">
                        {product.cost_source === "unknown" ? (
                          <span id={`products-span-2-${product.id}`} data-testid="products-span-2" className="text-muted-foreground">—</span>
                        ) : (
                          formatMargin(product.margin_bp)
                        )}
                      </TableCell>
                    </>
                  ) : null}
                  <TableCell data-testid="products-TableCell-8" id={`products-TableCell-8-${product.id}`} className="text-right">
                    <StockBadge
                      stockQty={product.stock_qty}
                      lowStockThreshold={product.low_stock_threshold}
                      tracked={product.stock_tracked}
                    />
                  </TableCell>
                  <TableCell data-testid="products-TableCell-9" id={`products-TableCell-9-${product.id}`} className="whitespace-nowrap text-right tabular-nums">
                    {formatCount(product.units_sold)}
                    <p id={`products-p-2-${product.id}`} data-testid="products-p-2" className="text-xs text-muted-foreground">
                      {formatTHB(product.revenue_satang)}
                    </p>
                  </TableCell>
                  <TableCell data-testid="products-TableCell-10" id={`products-TableCell-10-${product.id}`} className="products-TableCell-10">
                    <ProductStatusBadge status={product.status} />
                  </TableCell>
                  <TableCell data-testid="products-TableCell-11" id={`products-TableCell-11-${product.id}`} className="text-right">
                    <Button data-testid="products-Button-1" id={`products-Button-1-${product.id}`} className="products-Button-1" asChild variant="ghost" size="sm">
                      <Link data-testid="products-Link-2" id={`products-Link-2-${product.id}`} className="products-Link-2" href={`/products/${product.slug}`}>เปิด</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>

          <Pagination
            page={page}
            limit={limit}
            total={total}
            onPageChange={setPage}
            onLimitChange={(value) => {
              setLimit(value);
              resetPage();
            }}
            unit="รายการ"
          />
        </CardContent>
      </Card>
    </div>
  );
}