"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RiRefreshLine } from "@remixicon/react";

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
import { FilterSelect } from "@/components/dashboard/filter-select";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { Pagination } from "@/components/dashboard/pagination";
import { SearchInput } from "@/components/dashboard/search-input";
import { PageHeader } from "@/components/layout/page-header";
import { ProductStatsPanel } from "@/components/stats/product-stats";
import { StatsPanel } from "@/components/stats/stats-panel";
import { Badge } from "@/components/ui/badge";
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

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [data, setData] = useState<ProductListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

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

      <Card data-testid="products-Card-1" id="products-Card-1" className="products-Card-1">
        <CardHeader data-testid="products-CardHeader-1" id="products-CardHeader-1" className="pb-4">
          <div id="products-div-3" data-testid="products-div-3" className="flex flex-wrap items-center gap-2">
            <CardTitle data-testid="products-CardTitle-1" id="products-CardTitle-1" className="products-CardTitle-1">ตัวกรอง</CardTitle>
            {data && <Badge data-testid="products-Badge-1" id="products-Badge-1" className="products-Badge-1" variant="outline">{formatCount(total)} รายการ</Badge>}
          </div>
          <CardDescription data-testid="products-CardDescription-1" id="products-CardDescription-1" className="products-CardDescription-1">
            หมวดหมู่และแบรนด์ดึงจากข้อมูลจริงในฐานข้อมูล
            ตัวเลขในวงเล็บคือจำนวนสินค้าในตัวเลือกนั้น
          </CardDescription>
        </CardHeader>
        <CardContent data-testid="products-CardContent-1" id="products-CardContent-1" className="space-y-3">
          <SearchInput
            value={query}
            onChange={(value) => {
              setQuery(value);
              resetPage();
            }}
            placeholder="ค้นหาชื่อสินค้า SKU หรือรุ่น"
          />

          <div id="products-div-4" data-testid="products-div-4" className="flex flex-wrap gap-2">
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
              className="h-9 w-full sm:w-[220px]"
            />
          </div>

          {facetsError && (
            <LoadError
              error={facetsError}
              notReadyPath="/api/v1/products/facets"
            />
          )}
        </CardContent>
      </Card>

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
          <Table data-testid="products-Table-1" id="products-Table-1" className="products-Table-1">
            <TableHeader data-testid="products-TableHeader-1" id="products-TableHeader-1" className="products-TableHeader-1">
              <TableRow data-testid="products-TableRow-1" id="products-TableRow-1" className="products-TableRow-1">
                <TableHead data-testid="products-TableHead-1" id="products-TableHead-1" className="products-TableHead-1">สินค้า</TableHead>
                <TableHead data-testid="products-TableHead-2" id="products-TableHead-2" className="hidden md:table-cell">แบรนด์</TableHead>
                <TableHead data-testid="products-TableHead-3" id="products-TableHead-3" className="text-right">ราคา</TableHead>
                {canSeeMargin ? (
                  <>
                    <TableHead data-testid="products-TableHead-4" id="products-TableHead-4" className="text-right">ต้นทุน</TableHead>
                    <TableHead data-testid="products-TableHead-5" id="products-TableHead-5" className="hidden text-right lg:table-cell">
                      Margin
                    </TableHead>
                  </>
                ) : null}
                <TableHead data-testid="products-TableHead-6" id="products-TableHead-6" className="text-right">สต็อก</TableHead>
                <TableHead data-testid="products-TableHead-7" id="products-TableHead-7" className="text-right">ขายแล้ว</TableHead>
                <TableHead data-testid="products-TableHead-8" id="products-TableHead-8" className="products-TableHead-8">สถานะ</TableHead>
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