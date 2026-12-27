"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RiArrowDownSLine, RiRefreshLine } from "@remixicon/react";

import { ApiError } from "@/lib/api/client";
import { getProductFacets, getProducts } from "@/lib/api/products";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { formatCount, formatMargin, formatTHB } from "@/lib/format";
import { productCategoryLabel } from "@/lib/product-categories";
import { useAuthStore } from "@/stores/auth";
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
import type {
  ProductFacets,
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
import { FilterCard } from "@/components/dashboard/filter-card";
import { FilterSelect } from "@/components/dashboard/filter-select";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { Pagination } from "@/components/dashboard/pagination";
import { SearchInput } from "@/components/dashboard/search-input";
import { PageHeader } from "@/components/layout/page-header";
import { ProductStatsPanel } from "@/components/stats/product-stats";
import { StatsPanel } from "@/components/stats/stats-panel";
import { Button } from "@/components/ui/button";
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
  const [openProductId, setOpenProductId] = useState<number | null>(null);

  const debouncedQuery = useDebouncedValue(query);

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
        query: debouncedQuery,
        status,
        category,
        brand,
        stock,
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
    brand,
    category,
    debouncedQuery,
    limit,
    page,
    reloadKey,
    sort,
    sortDir,
    status,
    stock,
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

  return (
    <div id="products-div-2" data-testid="products-div-2" className="space-y-4">
      <PageHeader
        title="สินค้า"
        description="ค้นหา กรองตามหมวดหมู่และสต็อก และติดตามต้นทุนกับยอดขายของแต่ละสินค้า"
        actions={
          <>
            <CreateProductSheet
              disabled={!canWrite}
              onCreated={() => setReloadKey((value) => value + 1)}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => setReloadKey((value) => value + 1)}
              disabled={loading}
            >
              <RiRefreshLine
                className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"}
              />
              รีเฟรช
            </Button>
          </>
        }
      />

      <FilterCard
        title="ตัวกรอง"
        description="หมวดหมู่และแบรนด์ดึงจากข้อมูลจริงในฐานข้อมูล ตัวเลขในวงเล็บคือจำนวนสินค้าในตัวเลือกนั้น"
        countLabel={data ? `${formatCount(total)} รายการ` : undefined}
        activeCount={
          [query.trim(), status, category, brand, stock].filter(Boolean).length
        }
        onReset={() => {
          setQuery("");
          setStatus("");
          setCategory("");
          setBrand("");
          setStock("");
          resetPage();
        }}
      >
        <SearchInput
          value={query}
          onChange={(value) => {
            setQuery(value);
            resetPage();
          }}
          placeholder="ค้นหาชื่อสินค้า SKU หรือรุ่น"
        />

        <div id="products-div-4" data-testid="products-div-4" className="flex flex-wrap items-center gap-2">
          <FilterSelect
            value={status}
            onChange={(value) => {
              setStatus(value === "" ? "" : (value as ProductStatus));
              resetPage();
            }}
            placeholder="สถานะ: ทั้งหมด"
            disabled={!facets}
            options={(facets?.statuses ?? []).map((option) => ({
              value: option.value,
              label: `${statusLabel(option.value)} (${formatCount(option.count)})`,
            }))}
          />
          <FilterSelect
            value={category}
            onChange={(value) => {
              setCategory(value);
              resetPage();
            }}
            placeholder="หมวดหมู่: ทั้งหมด"
            disabled={!facets}
            options={(facets?.categories ?? []).map((option) => ({
              value: option.value,
              label: `${option.value} (${formatCount(option.count)})`,
            }))}
          />
          <FilterSelect
            value={brand}
            onChange={(value) => {
              setBrand(value);
              resetPage();
            }}
            placeholder="แบรนด์: ทั้งหมด"
            disabled={!facets}
            options={(facets?.brands ?? []).map((option) => ({
              value: option.value,
              label: `${option.value} (${formatCount(option.count)})`,
            }))}
          />
          <FilterSelect
            value={stock}
            onChange={(value) => {
              setStock(value === "" ? "" : (value as ProductStockFilter));
              resetPage();
            }}
            placeholder="สต็อก: ทั้งหมด"
            options={stockOptions}
          />
          <FilterSelect
            value={sort}
            onChange={(value) => {
              setSort((value || "name") as ProductSort);
              resetPage();
            }}
            placeholder="เรียงตาม"
            options={sortOptions}
            allowEmpty={false}
            className="sm:ml-auto sm:min-w-[200px]"
          />
        </div>

        {facetsError && (
          <LoadError
            error={facetsError}
            notReadyPath="/api/v1/products/facets"
          />
        )}
      </FilterCard>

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
          {/* Mobile & Tablet accordion cards */}
          <div id="products-mobile-list" data-testid="products-mobile-list" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:hidden">
            {loading &&
              !data &&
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

            {items.map((product) => {
              const isOpen = openProductId === product.id;
              return (
                <div
                  id={`products-card-${product.id}`}
                  data-testid="products-card"
                  key={product.id}
                  className={
                    isOpen
                      ? "overflow-hidden rounded-xl border border-primary/50 bg-card shadow-md transition-colors sm:col-span-2 dark:border-zinc-500 dark:bg-zinc-800/90"
                      : "overflow-hidden rounded-xl border border-border bg-muted/40 shadow-sm transition-colors dark:border-zinc-700 dark:bg-zinc-900"
                  }
                >
                  <button
                    id={`products-card-toggle-${product.id}`}
                    data-testid="products-card-toggle"
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenProductId(isOpen ? null : product.id)}
                    className="flex w-full min-w-0 items-center gap-3 p-3 text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                    <RiArrowDownSLine
                      id={`products-card-chevron-${product.id}`}
                      data-testid="products-card-chevron"
                      className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                      aria-hidden="true"
                    />
                  </button>

                  {isOpen && (
                    <div id={`products-card-body-${product.id}`} data-testid="products-card-body" className="space-y-2.5 border-t border-border/80 bg-muted/30 px-3 pb-3 pt-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-950/50">
                      <div id={`products-card-grid-${product.id}`} data-testid="products-card-grid" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        <div className="products-card-brand" id={`products-card-brand-${product.id}`} data-testid="products-card-brand">
                          <span id={`products-card-brand-lbl-${product.id}`} data-testid="products-card-brand-lbl" className="block text-muted-foreground">แบรนด์ / หมวด</span>
                          <span id={`products-card-brand-val-${product.id}`} data-testid="products-card-brand-val" className="font-medium text-foreground">
                            {product.brand ?? "-"} · {productCategoryLabel(product.category)}
                          </span>
                        </div>
                        <div className="products-card-price" id={`products-card-price-${product.id}`} data-testid="products-card-price">
                          <span id={`products-card-price-lbl-${product.id}`} data-testid="products-card-price-lbl" className="block text-muted-foreground">ราคาตั้ง</span>
                          <span id={`products-card-price-val-${product.id}`} data-testid="products-card-price-val" className="font-medium tabular-nums text-foreground">{formatTHB(product.price_satang)}</span>
                        </div>
                        {canSeeMargin ? (
                          <div className="products-card-margin" id={`products-card-margin-${product.id}`} data-testid="products-card-margin">
                            <span id={`products-card-margin-lbl-${product.id}`} data-testid="products-card-margin-lbl" className="block text-muted-foreground">กำไร %</span>
                            <span id={`products-card-margin-val-${product.id}`} data-testid="products-card-margin-val" className="font-medium tabular-nums text-foreground">
                              {product.cost_source === "unknown" ? "—" : formatMargin(product.margin_bp)}
                            </span>
                          </div>
                        ) : null}
                        <div className="products-card-sold" id={`products-card-sold-${product.id}`} data-testid="products-card-sold">
                          <span id={`products-card-sold-lbl-${product.id}`} data-testid="products-card-sold-lbl" className="block text-muted-foreground">ขายแล้ว</span>
                          <span id={`products-card-sold-val-${product.id}`} data-testid="products-card-sold-val" className="font-medium tabular-nums text-foreground">
                            {formatCount(product.units_sold)} ชิ้น ({formatTHB(product.revenue_satang)})
                          </span>
                        </div>
                        <div className="products-card-status" id={`products-card-status-${product.id}`} data-testid="products-card-status">
                          <span id={`products-card-status-lbl-${product.id}`} data-testid="products-card-status-lbl" className="mb-0.5 block text-muted-foreground">สถานะ</span>
                          <ProductStatusBadge status={product.status} />
                        </div>
                        <div className="products-card-sku" id={`products-card-sku-${product.id}`} data-testid="products-card-sku">
                          <span id={`products-card-sku-lbl-${product.id}`} data-testid="products-card-sku-lbl" className="block text-muted-foreground">SKU</span>
                          <span id={`products-card-sku-val-${product.id}`} data-testid="products-card-sku-val" className="font-medium text-foreground">{product.sku ?? "ไม่มี SKU"}</span>
                        </div>
                      </div>
                      <Button id={`products-card-open-${product.id}`} data-testid="products-card-open" asChild variant="secondary" size="sm" className="w-full font-medium">
                        <Link className="products-card-open-link" id={`products-card-open-link-${product.id}`} data-testid="products-card-open-link" href={`/products/${product.slug}`}>
                          เปิดดูสินค้า
                        </Link>
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop table */}
          <div id="products-desktop-table" data-testid="products-desktop-table" className="hidden lg:block">
          <Table data-testid="products-Table-1" id="products-Table-1" className="products-Table-1">
            <TableHeader data-testid="products-TableHeader-1" id="products-TableHeader-1" className="products-TableHeader-1">
              <TableRow data-testid="products-TableRow-1" id="products-TableRow-1" className="products-TableRow-1">
                <SortableHead id="products-TableHead-1" label="สินค้า" active={sort === "name"} dir={sortDir} onSort={() => handleSort("name", "asc")} />
                <SortableHead id="products-TableHead-2" label="แบรนด์" active={sort === "brand"} dir={sortDir} onSort={() => handleSort("brand", "asc")} className="hidden md:table-cell" />
                <SortableHead id="products-TableHead-3" label="ราคา" align="right" active={sort === "price"} dir={sortDir} onSort={() => handleSort("price", "desc")} />
                {canSeeMargin ? (
                  <>
                    <SortableHead id="products-TableHead-4" label="ต้นทุน" align="right" active={sort === "cost"} dir={sortDir} onSort={() => handleSort("cost", "desc")} />
                    <TableHead data-testid="products-TableHead-5" id="products-TableHead-5" className="hidden text-right lg:table-cell">
                      Margin
                    </TableHead>
                  </>
                ) : null}
                <SortableHead id="products-TableHead-6" label="สต็อก" align="right" active={sort === "stock"} dir={sortDir} onSort={() => handleSort("stock", "asc")} />
                <SortableHead id="products-TableHead-7" label="ขายแล้ว" align="right" active={sort === "sold"} dir={sortDir} onSort={() => handleSort("sold", "desc")} />
                <SortableHead id="products-TableHead-8" label="สถานะ" active={sort === "status"} dir={sortDir} onSort={() => handleSort("status", "asc")} />
                <TableHead data-testid="products-TableHead-9" id="products-TableHead-9" className="text-right">รายละเอียด</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody data-testid="products-TableBody-1" id="products-TableBody-1" className="products-TableBody-1">
              {loading &&
                !data &&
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

              {items.map((product) => (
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