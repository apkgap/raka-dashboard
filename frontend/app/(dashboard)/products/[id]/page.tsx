"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { RiMoneyDollarCircleLine, RiStackLine, RiCalendarLine, RiInboxLine, RiPercentLine, RiRefreshLine, RiPriceTagLine, RiWalletLine } from "@remixicon/react";

import { ApiError } from "@/lib/api/client";
import { getProduct } from "@/lib/api/products";
import {
  formatCount,
  formatDateTime,
  formatMargin,
  formatShortDate,
  formatTHB,
} from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
import type {
  Product,
  ProductDetailResponse,
  StockMovement,
} from "@/types/api";
import { ProductThumb } from "@/components/products/product-thumb";
import {
  NeedsDataBadge,
  ProductStatusBadge,
  StockBadge,
  needsProductData,
} from "@/components/products/product-badges";
import { ProductEditForm } from "@/components/products/product-edit-form";
import { StockAdjustForm } from "@/components/products/stock-adjust-form";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { StatCard } from "@/components/dashboard/stat-card";
import { productCategoryLabel } from "@/lib/product-categories";
import { PageHeader } from "@/components/layout/page-header";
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

const movementTypeLabels: Record<string, string> = {
  sale: "ขาย",
  adjustment: "ปรับสต็อก",
  restock: "รับเข้า",
  purchase: "รับเข้า",
  return: "รับคืน",
  import: "นำเข้า",
  initial: "ยกมา",
};

function toError(error: unknown, fallback: string): Error {
  return error instanceof Error ? error : new Error(fallback);
}

function headerLine(product: Product): string {
  const parts = [product.sku ? `SKU ${product.sku}` : "ไม่มี SKU"];
  if (product.brand) {
    parts.push(product.brand);
  }
  if (product.category) {
    parts.push(productCategoryLabel(product.category));
  }
  return parts.join(" · ");
}

function deltaClass(delta: number): string {
  if (delta > 0) {
    return "text-emerald-600 dark:text-emerald-400";
  }
  if (delta < 0) {
    return "text-destructive";
  }
  return "text-muted-foreground";
}

function deltaLabel(delta: number): string {
  return delta > 0 ? `+${formatCount(delta)}` : formatCount(delta);
}

function ProductSkeleton() {
  return (
    <div id="products-id-div-1" data-testid="products-id-div-1" className="space-y-4">
      <Skeleton data-testid="products-id-Skeleton-1" id="products-id-Skeleton-1" className="h-8 w-64" />
      <div id="products-id-div-2" data-testid="products-id-div-2" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton data-testid="products-id-Skeleton-2" id={`products-id-Skeleton-2-${index}`} key={index} className="h-24 w-full" />
        ))}
      </div>
      <Skeleton data-testid="products-id-Skeleton-3" id="products-id-Skeleton-3" className="h-64 w-full" />
      <Skeleton data-testid="products-id-Skeleton-4" id="products-id-Skeleton-4" className="h-40 w-full" />
    </div>
  );
}

export default function ProductDetailPage() {
  const canSeeMargin = useCanSeeMargin();
  const params = useParams<{ id: string }>();
  // The list links by slug (readable, not enumerable); the API accepts either,
  // so both /products/atk-a9 and /products/52 work.
  const productRef = decodeURIComponent((params.id ?? "").toString()).trim();
  const validId = productRef.length > 0;

  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && READ_ROLES.includes(role);
  const canWrite = !!role && WRITE_ROLES.includes(role);

  const [detail, setDetail] = useState<ProductDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!allowed || !validId) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getProduct(productRef, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setDetail(result);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setDetail(null);
        setError(toError(err, "ไม่สามารถโหลดข้อมูลสินค้าได้"));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [allowed, productRef, reloadKey, validId]);

  function handleSaved(product: Product) {
    setDetail((current) => (current ? { ...current, product } : current));
  }

  function handleAdjusted(product: Product, movement: StockMovement) {
    setDetail((current) =>
      current
        ? {
            ...current,
            product,
            movements: [movement, ...current.movements].slice(0, 50),
          }
        : current,
    );
  }

  if (!allowed) {
    return (
      <div id="products-id-div-3" data-testid="products-id-div-3" className="space-y-4">
        <PageHeader title="รายละเอียดสินค้า" description="ข้อมูลสินค้าและสต็อก" />
        <NoAccess
          title="ไม่มีสิทธิ์ดูข้อมูลสินค้า"
          description="ข้อมูลสินค้าเปิดให้ owner, admin, manager และ viewer เท่านั้น"
        />
      </div>
    );
  }

  if (!validId) {
    return (
      <div id="products-id-div-4" data-testid="products-id-div-4" className="space-y-4">
        <PageHeader title="รายละเอียดสินค้า" description="ข้อมูลสินค้าและสต็อก" />
        <LoadError error={new Error("รหัสสินค้าไม่ถูกต้อง")} />
        <Button data-testid="products-id-Button-1" id="products-id-Button-1" className="products-id-Button-1" asChild variant="outline">
          <Link data-testid="products-id-Link-1" id="products-id-Link-1" className="products-id-Link-1" href="/products">กลับไปรายการสินค้า</Link>
        </Button>
      </div>
    );
  }

  const product = detail?.product ?? null;
  const movements = detail?.movements ?? [];
  const orderLines = detail?.orders ?? [];

  return (
    <div id="products-id-div-5" data-testid="products-id-div-5" className="space-y-4">
      <PageHeader
        title={product?.name ?? "รายละเอียดสินค้า"}
        description={
          product
            ? headerLine(product)
            : "ต้นทุน สต็อก ประวัติการเคลื่อนไหว และออเดอร์ที่ขายสินค้านี้"
        }
        actions={
          <>
            {product && <ProductStatusBadge status={product.status} />}
            {product && needsProductData(product) && <NeedsDataBadge />}
            <Button asChild variant="ghost" size="sm">
              <Link href="/products">รายการสินค้า</Link>
            </Button>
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

      {error && (
        <LoadError
          error={error}
          notReadyPath="/api/v1/products/{id}"
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      )}

      {error instanceof ApiError && error.status === 404 && (
        <Button data-testid="products-id-Button-2" id="products-id-Button-2" className="products-id-Button-2" asChild variant="outline">
          <Link data-testid="products-id-Link-2" id="products-id-Link-2" className="products-id-Link-2" href="/products">กลับไปรายการสินค้า</Link>
        </Button>
      )}

      {loading && !detail && <ProductSkeleton />}

      {product && (
        <>
          <div id="products-id-div-image" data-testid="products-id-div-image" className="flex flex-wrap items-start gap-4">
            <ProductThumb path={product.image_path} name={product.name} size="lg" />
            <div id="products-id-div-9" data-testid="products-id-div-9" className="space-y-1 text-sm">
              <p id="products-id-p-1" data-testid="products-id-p-1" className="font-medium">รูปอ้างอิงจากผู้ผลิต</p>
              <p id="products-id-p-2" data-testid="products-id-p-2" className="text-xs text-muted-foreground">
                เป็นรูปของรุ่น ไม่ใช่สีของชิ้นที่ขายจริง
              </p>
              {product.source_url && (
                <a id="products-id-a-1" data-testid="products-id-a-1"
                  href={product.source_url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-xs underline underline-offset-4"
                >
                  ดูหน้าสินค้าต้นทาง
                </a>
              )}
              {!product.image_path && (
                <p id="products-id-p-3" data-testid="products-id-p-3" className="text-xs text-muted-foreground">
                  ยังไม่มีรูปในเครื่อง — อยู่ในคิว enrichment
                </p>
              )}
            </div>
          </div>

          <div id="products-id-div-6" data-testid="products-id-div-6" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="ราคา"
              value={formatTHB(product.price_satang)}
              hint={
                product.regular_price_satang > 0
                  ? `ราคาปกติ ${formatTHB(product.regular_price_satang)}`
                  : "ราคาขายปัจจุบัน"
              }
              icon={RiPriceTagLine}
            />
            {canSeeMargin ? (
              <StatCard
                label="ต้นทุน"
                value={
                  product.cost_source === "unknown"
                    ? "ไม่ทราบ"
                    : formatTHB(product.cost_satang)
                }
                hint={
                  product.cost_source === "sale_lines"
                    ? "คำนวณจากราคาทุนในออเดอร์ที่ขายไปแล้ว"
                    : product.cost_source === "unknown"
                      ? "ยังไม่มีใครกรอกต้นทุนของรุ่นนี้"
                      : "ต้นทุนต่อหน่วย"
                }
                icon={RiMoneyDollarCircleLine}
              />
            ) : null}
            {canSeeMargin ? (
              <StatCard
                label="Margin"
                value={
                  product.cost_source === "unknown"
                    ? "—"
                    : formatMargin(product.margin_bp)
                }
                hint={
                  product.cost_source === "unknown"
                    ? "คำนวณไม่ได้จนกว่าจะมีต้นทุน"
                    : `กำไรต่อหน่วย ${formatTHB(product.price_satang - product.cost_satang)}`
                }
                icon={RiPercentLine}
              />
            ) : null}
            <StatCard
              label="สต็อก"
              value={
                product.stock_tracked ? formatCount(product.stock_qty) : "ยังไม่นับ"
              }
              hint={
                !product.stock_tracked
                  ? "สินค้านี้มาจากไฟล์นำเข้า ยังไม่เคยนับสต็อก"
                  : product.low_stock_threshold > 0
                    ? `เกณฑ์แจ้งเตือน ${formatCount(product.low_stock_threshold)}`
                    : "ยังไม่ได้ตั้งเกณฑ์สต็อกต่ำ"
              }
              icon={RiStackLine}
            />
            <StatCard
              label="ขายแล้ว"
              value={`${formatCount(product.units_sold)} ชิ้น`}
              hint="จำนวนหน่วยที่ขายได้ทั้งหมด"
              icon={RiInboxLine}
            />
            <StatCard
              label="รายได้รวม"
              value={formatTHB(product.revenue_satang)}
              hint="ยอดขายตลอดชีพของสินค้านี้"
              icon={RiWalletLine}
            />
            <StatCard
              label="ขายล่าสุด"
              value={
                product.last_sold_on
                  ? formatShortDate(product.last_sold_on)
                  : "-"
              }
              hint="วันที่ขายครั้งล่าสุด"
              icon={RiCalendarLine}
            />
          </div>

          <ProductEditForm
            product={product}
            canEdit={canWrite}
            onSaved={handleSaved}
          />

          <StockAdjustForm
            product={product}
            canWrite={canWrite}
            onAdjusted={handleAdjusted}
          />

          <Card data-testid="products-id-Card-1" id="products-id-Card-1" className="products-id-Card-1">
            <CardHeader data-testid="products-id-CardHeader-1" id="products-id-CardHeader-1" className="products-id-CardHeader-1">
              <div id="products-id-div-7" data-testid="products-id-div-7" className="flex flex-wrap items-center gap-2">
                <CardTitle data-testid="products-id-CardTitle-1" id="products-id-CardTitle-1" className="products-id-CardTitle-1">การเคลื่อนไหวสต็อก</CardTitle>
                <Badge data-testid="products-id-Badge-1" id="products-id-Badge-1" className="products-id-Badge-1" variant="outline">
                  {formatCount(movements.length)} รายการ
                </Badge>
                <StockBadge
                  stockQty={product.stock_qty}
                  lowStockThreshold={product.low_stock_threshold}
                />
              </div>
              <CardDescription data-testid="products-id-CardDescription-1" id="products-id-CardDescription-1" className="products-id-CardDescription-1">
                รายการล่าสุดก่อน (สูงสุด 50 รายการ) ระบบบันทึกส่วนต่างและยอดคงเหลือ
                หลังปรับทุกครั้ง
              </CardDescription>
            </CardHeader>
            <CardContent data-testid="products-id-CardContent-1" id="products-id-CardContent-1" className="products-id-CardContent-1">
              <Table data-testid="products-id-Table-1" id="products-id-Table-1" className="products-id-Table-1">
                <TableHeader data-testid="products-id-TableHeader-1" id="products-id-TableHeader-1" className="products-id-TableHeader-1">
                  <TableRow data-testid="products-id-TableRow-1" id="products-id-TableRow-1" className="products-id-TableRow-1">
                    <TableHead data-testid="products-id-TableHead-1" id="products-id-TableHead-1" className="products-id-TableHead-1">ประเภท</TableHead>
                    <TableHead data-testid="products-id-TableHead-2" id="products-id-TableHead-2" className="text-right">ส่วนต่าง</TableHead>
                    <TableHead data-testid="products-id-TableHead-3" id="products-id-TableHead-3" className="text-right">คงเหลือ</TableHead>
                    <TableHead data-testid="products-id-TableHead-4" id="products-id-TableHead-4" className="hidden md:table-cell">เหตุผล</TableHead>
                    <TableHead data-testid="products-id-TableHead-5" id="products-id-TableHead-5" className="hidden lg:table-cell">เมื่อ</TableHead>
                    <TableHead data-testid="products-id-TableHead-6" id="products-id-TableHead-6" className="text-right">ออเดอร์</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody data-testid="products-id-TableBody-1" id="products-id-TableBody-1" className="products-id-TableBody-1">
                  {movements.length === 0 && (
                    <TableRow data-testid="products-id-TableRow-2" id="products-id-TableRow-2" className="products-id-TableRow-2">
                      <TableCell data-testid="products-id-TableCell-1" id="products-id-TableCell-1"
                        colSpan={6}
                        className="h-24 text-center text-sm text-muted-foreground"
                      >
                        ยังไม่มีการเคลื่อนไหวสต็อกของสินค้านี้
                      </TableCell>
                    </TableRow>
                  )}
                  {movements.map((movement) => (
                    <TableRow data-testid="products-id-TableRow-3" id={`products-id-TableRow-3-${movement.id}`} className="products-id-TableRow-3" key={movement.id}>
                      <TableCell data-testid="products-id-TableCell-2" id={`products-id-TableCell-2-${movement.id}`} className="products-id-TableCell-2">
                        <Badge data-testid="products-id-Badge-2" id={`products-id-Badge-2-${movement.id}`} className="products-id-Badge-2" variant="outline">
                          {movementTypeLabels[movement.type] ?? movement.type}
                        </Badge>
                      </TableCell>
                      <TableCell data-testid="products-id-TableCell-3" id={`products-id-TableCell-3-${movement.id}`}
                        className={`whitespace-nowrap text-right tabular-nums ${deltaClass(
                          movement.qty_delta,
                        )}`}
                      >
                        {deltaLabel(movement.qty_delta)}
                      </TableCell>
                      <TableCell data-testid="products-id-TableCell-4" id={`products-id-TableCell-4-${movement.id}`} className="whitespace-nowrap text-right tabular-nums">
                        {formatCount(movement.stock_after)}
                      </TableCell>
                      <TableCell data-testid="products-id-TableCell-5" id={`products-id-TableCell-5-${movement.id}`} className="hidden max-w-[240px] truncate text-muted-foreground md:table-cell">
                        {movement.reason ?? "-"}
                      </TableCell>
                      <TableCell data-testid="products-id-TableCell-6" id={`products-id-TableCell-6-${movement.id}`} className="hidden whitespace-nowrap text-muted-foreground lg:table-cell">
                        {formatDateTime(movement.created_at)}
                      </TableCell>
                      <TableCell data-testid="products-id-TableCell-7" id={`products-id-TableCell-7-${movement.id}`} className="text-right">
                        {movement.order_id ? (
                          <Link data-testid="products-id-Link-3" id={`products-id-Link-3-${movement.id}`}
                            href={`/orders/${movement.order_id}`}
                            className="underline underline-offset-4"
                          >
                            ดูออเดอร์
                          </Link>
                        ) : (
                          <span id={`products-id-span-1-${movement.id}`} data-testid="products-id-span-1" className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card data-testid="products-id-Card-2" id="products-id-Card-2" className="products-id-Card-2">
            <CardHeader data-testid="products-id-CardHeader-2" id="products-id-CardHeader-2" className="products-id-CardHeader-2">
              <div id="products-id-div-8" data-testid="products-id-div-8" className="flex flex-wrap items-center gap-2">
                <CardTitle data-testid="products-id-CardTitle-2" id="products-id-CardTitle-2" className="products-id-CardTitle-2">ออเดอร์ที่ขายสินค้านี้</CardTitle>
                <Badge data-testid="products-id-Badge-3" id="products-id-Badge-3" className="products-id-Badge-3" variant="outline">
                  {formatCount(orderLines.length)} รายการ
                </Badge>
              </div>
              <CardDescription data-testid="products-id-CardDescription-2" id="products-id-CardDescription-2" className="products-id-CardDescription-2">
                รายการล่าสุดก่อน (สูงสุด 20 รายการ) ราคาและต้นทุนเป็นค่าที่บันทึกไว้
                ณ วันขาย
              </CardDescription>
            </CardHeader>
            <CardContent data-testid="products-id-CardContent-2" id="products-id-CardContent-2" className="products-id-CardContent-2">
              <Table data-testid="products-id-Table-2" id="products-id-Table-2" className="products-id-Table-2">
                <TableHeader data-testid="products-id-TableHeader-2" id="products-id-TableHeader-2" className="products-id-TableHeader-2">
                  <TableRow data-testid="products-id-TableRow-4" id="products-id-TableRow-4" className="products-id-TableRow-4">
                    <TableHead data-testid="products-id-TableHead-7" id="products-id-TableHead-7" className="products-id-TableHead-7">เลขออเดอร์</TableHead>
                    <TableHead data-testid="products-id-TableHead-8" id="products-id-TableHead-8" className="products-id-TableHead-8">วันที่ขาย</TableHead>
                    <TableHead data-testid="products-id-TableHead-9" id="products-id-TableHead-9" className="text-right">จำนวน</TableHead>
                    <TableHead data-testid="products-id-TableHead-10" id="products-id-TableHead-10" className="text-right">ราคาขาย</TableHead>
                    {canSeeMargin ? (
                    <TableHead data-testid="products-id-TableHead-11" id="products-id-TableHead-11" className="text-right">ต้นทุน</TableHead>
                  ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody data-testid="products-id-TableBody-2" id="products-id-TableBody-2" className="products-id-TableBody-2">
                  {orderLines.length === 0 && (
                    <TableRow data-testid="products-id-TableRow-5" id="products-id-TableRow-5" className="products-id-TableRow-5">
                      <TableCell data-testid="products-id-TableCell-8" id="products-id-TableCell-8"
                        colSpan={5}
                        className="h-24 text-center text-sm text-muted-foreground"
                      >
                        ยังไม่มีออเดอร์ที่ขายสินค้านี้
                      </TableCell>
                    </TableRow>
                  )}
                  {orderLines.map((line) => (
                    <TableRow data-testid="products-id-TableRow-6" id={`products-id-TableRow-6-${`${line.order_id}-${line.order_no}`}`} className="products-id-TableRow-6" key={`${line.order_id}-${line.order_no}`}>
                      <TableCell data-testid="products-id-TableCell-9" id={`products-id-TableCell-9-${`${line.order_id}-${line.order_no}`}`} className="whitespace-nowrap font-medium">
                        <Link data-testid="products-id-Link-4" id={`products-id-Link-4-${`${line.order_id}-${line.order_no}`}`}
                          href={`/orders/${line.order_id}`}
                          className="underline-offset-4 hover:underline"
                        >
                          {line.order_no}
                        </Link>
                      </TableCell>
                      <TableCell data-testid="products-id-TableCell-10" id={`products-id-TableCell-10-${`${line.order_id}-${line.order_no}`}`} className="whitespace-nowrap text-muted-foreground">
                        {formatShortDate(line.sale_day)}
                      </TableCell>
                      <TableCell data-testid="products-id-TableCell-11" id={`products-id-TableCell-11-${`${line.order_id}-${line.order_no}`}`} className="text-right tabular-nums">
                        {formatCount(line.qty)}
                      </TableCell>
                      <TableCell data-testid="products-id-TableCell-12" id={`products-id-TableCell-12-${`${line.order_id}-${line.order_no}`}`} className="whitespace-nowrap text-right tabular-nums">
                        {formatTHB(line.line_price_satang)}
                      </TableCell>
                      {canSeeMargin ? (
                        <TableCell data-testid="products-id-TableCell-13" id={`products-id-TableCell-13-${`${line.order_id}-${line.order_no}`}`} className="whitespace-nowrap text-right tabular-nums">
                          {formatTHB(line.line_cost_satang)}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}