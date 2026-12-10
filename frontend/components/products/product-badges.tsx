"use client";

import type { ProductListItem, ProductStatus } from "@/types/api";
import { formatCount } from "@/lib/format";
import { Badge } from "@/components/ui/badge";

export const productStatusLabels: Record<ProductStatus, string> = {
  active: "เปิดขาย",
  archived: "เก็บถาวร",
};

const lowStockClassName =
  "border-transparent bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200";

export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  return (
    <Badge variant={status === "active" ? "success" : "secondary"}>
      {productStatusLabels[status]}
    </Badge>
  );
}

export function StockBadge({
  stockQty,
  lowStockThreshold,
  tracked = true,
}: {
  stockQty: number;
  lowStockThreshold: number;
  tracked?: boolean;
}) {
  // An imported catalog row was never counted, so a zero is "unknown", not
  // "sold out". A red badge there would be a lie about 134 products.
  if (!tracked) {
    return (
      <Badge variant="outline" className="text-muted-foreground" title="ยังไม่เคยนับสต็อกสินค้านี้">
        ยังไม่นับ
      </Badge>
    );
  }

  if (stockQty <= 0) {
    return (
      <Badge variant="destructive" title="สต็อกหมด">
        {formatCount(stockQty)}
      </Badge>
    );
  }

  if (stockQty <= lowStockThreshold) {
    return (
      <Badge className={lowStockClassName} title="สต็อกต่ำถึงเกณฑ์แจ้งเตือน">
        {formatCount(stockQty)}
      </Badge>
    );
  }

  return (
    <Badge variant="secondary" title="สต็อกพร้อมขาย">
      {formatCount(stockQty)}
    </Badge>
  );
}

export function needsProductData(
  product: Pick<ProductListItem, "sku" | "cost_source" | "status">,
): boolean {
  return (
    product.sku === null &&
    product.cost_source === "unknown" &&
    product.status === "archived"
  );
}

export function NeedsDataBadge() {
  return (
    <Badge
      variant="outline"
      className="text-muted-foreground"
      title="ข้อมูลจากไฟล์นำเข้า ยังไม่ได้เติม SKU และต้นทุน"
    >
      ต้องเติมข้อมูล
    </Badge>
  );
}