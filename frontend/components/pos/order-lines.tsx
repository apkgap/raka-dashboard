"use client";

import { RiAlertLine, RiDeleteBinLine } from "@remixicon/react";

import { formatMargin, formatTHB } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PosLineControl } from "./pos-range";
import { ProductThumb } from "@/components/products/product-thumb";
import { RiArrowDownSLine } from "@remixicon/react";
import { useState } from "react";
import {
  lineCostSatang,
  lineIsBelowCost,
  lineMarginSatang,
  lineTotalSatang,
  lineUnitSatang,
} from "@/components/pos/pos-money";
import type { PosLine, PosLineFieldErrors } from "@/components/pos/pos-types";

export function PosOrderLines({
  lines,
  rowErrors,
  onChange,
  onRemove,
}: {
  lines: PosLine[];
  rowErrors: Record<number, PosLineFieldErrors>;
  onChange: (key: string, patch: Partial<PosLine>) => void;
  onRemove: (key: string) => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  return (
    <div
      id="pos-order-lines-root"
      data-testid="pos-order-lines-root"
      className="space-y-3"
    >
      {!lines.length && (
        <p className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">
          ค้นหาสินค้าด้านบนเพื่อเพิ่มในออเดอร์
        </p>
      )}
      {lines.map((line, index) => {
        const { product, key } = line;
        const errors = rowErrors[index] ?? {};
        const total = lineTotalSatang(line);
        const unit = lineUnitSatang(line);
        const margin = lineMarginSatang(line);
        const below = lineIsBelowCost(line);
        const open =
          !collapsed.has(key) ||
          Object.keys(errors).length > 0 ||
          (unit ?? -1) < 0 ||
          (lineCostSatang(line) ?? 0) < 0;
        const limit = Math.max(
          10000,
          Math.ceil(
            (Math.max(product.price_satang, product.cost_satang) * 1.5) / 10000,
          ) * 10000,
        );
        return (
          <article
            key={key}
            id={`pos-line-${key}`}
            className="rounded-xl border bg-card p-3 sm:p-4"
          >
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-expanded={open}
                aria-controls={`pos-controls-${key}`}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-left sm:gap-3"
                onClick={() =>
                  setCollapsed((prev) => {
                    const next = new Set(prev);
                    if (next.has(key)) next.delete(key);
                    else next.add(key);
                    return next;
                  })
                }
              >
                <ProductThumb
                  id={`pos-thumb-${key}`}
                  path={product.image_path}
                  name={product.name}
                />
                <span className="min-w-0 flex-1 break-words">
                  <strong className="block text-sm sm:text-base">
                    {product.name}
                  </strong>
                  <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">
                    {open
                      ? (product.sku ?? "ไม่มี SKU")
                      : `${line.qty} ชิ้น × ${unit === null ? "—" : formatTHB(unit)}`}
                  </span>
                </span>
                <strong className="shrink-0 text-sm tabular-nums sm:text-base">
                  {total === null
                    ? "—"
                    : "฿" + (total / 100).toLocaleString("th-TH")}
                </strong>
                <RiArrowDownSLine
                  className={open ? "size-5 rotate-180" : "size-5"}
                />
              </button>
              {open && (
                <Button
                  id={`pos-order-lines-Button-1-${key}`}
                  data-testid="pos-order-lines-Button-1"
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={"ลบ " + product.name}
                  onClick={() => onRemove(key)}
                >
                  <RiDeleteBinLine className="size-4" />
                </Button>
              )}
            </div>
            {(below ||
              lineCostSatang(line) === null ||
              unit !== product.price_satang) && (
              <div className="mt-2 flex flex-wrap gap-2">
                {below && (
                  <Badge variant="destructive">
                    <RiAlertLine className="mr-1 size-3" />
                    ต่ำกว่าต้นทุน
                  </Badge>
                )}
                {lineCostSatang(line) === null && (
                  <Badge variant="secondary">ไม่ทราบต้นทุน</Badge>
                )}
                {unit !== product.price_satang && (
                  <Badge variant="outline">
                    ราคาปกติ {formatTHB(product.price_satang)}
                  </Badge>
                )}
              </div>
            )}
            <div id={`pos-controls-${key}`} hidden={!open}>
              <div className="mt-3 grid divide-y border-t sm:grid-cols-3 sm:gap-3 sm:divide-y-0 sm:pt-3">
                <PosLineControl
                  id={`pos-order-lines-Input-1-${key}`}
                  label="จำนวน"
                  name={product.name}
                  quantity
                  value={String(line.qty)}
                  limit={20}
                  error={errors.qty}
                  onChange={(v) =>
                    onChange(key, {
                      qty: Math.max(1, Math.trunc(Number(v)) || 1),
                    })
                  }
                />
                <PosLineControl
                  id={`pos-order-lines-Input-2-${key}`}
                  label="ราคาขาย / ชิ้น"
                  name={product.name}
                  value={line.priceBaht}
                  limit={limit}
                  error={
                    errors.unit_price_satang ??
                    ((unit ?? -1) < 0 ? "กรอกราคาตั้งแต่ 0 บาท" : undefined)
                  }
                  onChange={(priceBaht) => onChange(key, { priceBaht })}
                />
                <PosLineControl
                  id={`pos-order-lines-Input-3-${key}`}
                  label="ต้นทุน / ชิ้น"
                  name={product.name}
                  value={line.costBaht}
                  placeholder={
                    product.cost_source === "unknown"
                      ? "ไม่ทราบ"
                      : formatTHB(product.cost_satang)
                  }
                  limit={limit}
                  error={
                    errors.unit_cost_satang ??
                    ((lineCostSatang(line) ?? 0) < 0
                      ? "กรอกต้นทุนตั้งแต่ 0 บาท"
                      : undefined)
                  }
                  onChange={(costBaht) => onChange(key, { costBaht })}
                />
              </div>
              {margin !== null && (
                <p
                  className={
                    "text-right text-xs tabular-nums " +
                    (below ? "text-destructive" : "text-muted-foreground")
                  }
                >
                  กำไรต่อชิ้น {formatTHB(margin)}{" "}
                  {unit !== null &&
                    unit > 0 &&
                    " · " + formatMargin(Math.round((margin / unit) * 10000))}
                </p>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
