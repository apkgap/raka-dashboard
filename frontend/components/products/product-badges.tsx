"use client";

import type { ProductListItem, ProductStatus } from "@/types/api";
import { formatCount } from "@/lib/format";
import { Badge } from "@/components/ui/badge";

export const productStatusLabels: Record<ProductStatus, string> = {
  active: "เปิดขาย",
  archived: "เก็บถาวร",
};

const lowStockClassName =
  "border-transparent bg-[#9B6E29] font-light text-[#FCF7EE] dark:border-[#7A5E2E] dark:bg-[#332919] dark:text-[#F0E1BE]";

export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  return (
    <Badge data-testid="products-product-badges-Badge-1" id="products-product-badges-Badge-1" className="products-product-badges-Badge-1 whitespace-nowrap" variant={status === "active" ? "success" : "secondary"}>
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
      <Badge data-testid="products-product-badges-Badge-2" id="products-product-badges-Badge-2" variant="outline" className="whitespace-nowrap text-muted-foreground" title="ยังไม่เคยนับสต็อกสินค้านี้">
        ยังไม่นับ
      </Badge>
    );
  }

  if (stockQty <= 0) {
    return (
      <Badge data-testid="products-product-badges-Badge-3" id="products-product-badges-Badge-3" className="products-product-badges-Badge-3" variant="destructive" title="สต็อกหมด">
        {formatCount(stockQty)}
      </Badge>
    );
  }

  if (stockQty <= lowStockThreshold) {
    return (
      <Badge data-testid="products-product-badges-Badge-4" id="products-product-badges-Badge-4" className={lowStockClassName} title="สต็อกต่ำถึงเกณฑ์แจ้งเตือน">
        {formatCount(stockQty)}
      </Badge>
    );
  }

  return (
    <Badge data-testid="products-product-badges-Badge-5" id="products-product-badges-Badge-5" className="products-product-badges-Badge-5" variant="secondary" title="สต็อกพร้อมขาย">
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
    <Badge data-testid="products-product-badges-Badge-6" id="products-product-badges-Badge-6"
      variant="outline"
      className="whitespace-nowrap text-muted-foreground"
      title="ข้อมูลจากไฟล์นำเข้า ยังไม่ได้เติม SKU และต้นทุน"
    >
      ต้องเติมข้อมูล
    </Badge>
  );
}
