"use client";

import { RiAlertLine, RiDeleteBinLine } from "@remixicon/react";

import { formatMargin, formatTHB } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  return (
    <div id="pos-order-lines-root" data-testid="pos-order-lines-root" className="w-full">
      {/* Mobile & Tablet card list */}
      <div id="pos-order-lines-mobile" data-testid="pos-order-lines-mobile" className="flex flex-col gap-3 xl:hidden">
        {lines.length === 0 && (
          <div id="pos-order-lines-empty-mobile" data-testid="pos-order-lines-empty-mobile" className="flex h-24 items-center justify-center rounded-lg border border-dashed px-4 text-center text-sm text-muted-foreground">
            ยังไม่มีรายการสินค้า ใช้ช่องค้นหาด้านบนเพื่อเพิ่มสินค้า
          </div>
        )}

        {lines.map((line, index) => {
          const total = lineTotalSatang(line);
          const unit = lineUnitSatang(line);
          const cost = lineCostSatang(line);
          const margin = lineMarginSatang(line);
          const belowCost = lineIsBelowCost(line);
          const errors = rowErrors[index] ?? {};
          const pricedElsewhere =
            unit !== null && unit !== line.product.price_satang;
          const marginBp =
            margin !== null && unit !== null && unit > 0
              ? Math.round((margin / unit) * 10_000)
              : null;

          return (
            <div
              id={`pos-order-lines-card-${line.key}`}
              data-testid="pos-order-lines-card"
              key={line.key}
              className="flex flex-col gap-3 rounded-lg border bg-card p-3 text-sm"
            >
              <div id={`pos-order-lines-card-head-${line.key}`} data-testid="pos-order-lines-card-head" className="flex items-start justify-between gap-2">
                <div id={`pos-order-lines-card-title-${line.key}`} data-testid="pos-order-lines-card-title" className="min-w-0 flex-1">
                  <p id={`pos-order-lines-card-name-${line.key}`} data-testid="pos-order-lines-card-name" className="font-medium leading-snug">
                    {line.product.name}
                  </p>
                  <p id={`pos-order-lines-card-meta-${line.key}`} data-testid="pos-order-lines-card-meta" className="mt-0.5 text-xs text-muted-foreground">
                    {line.product.sku ?? "ไม่มี SKU"}
                    {` · ปกติ ${formatTHB(line.product.price_satang)}`}
                  </p>
                </div>
                <Button
                  id={`pos-order-lines-card-delete-${line.key}`}
                  data-testid="pos-order-lines-card-delete"
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0 text-muted-foreground hover:text-destructive"
                  aria-label={`ลบ ${line.product.name}`}
                  onClick={() => onRemove(line.key)}
                >
                  <RiDeleteBinLine data-testid="pos-order-lines-RiDeleteBinLine-1" id={`pos-order-lines-RiDeleteBinLine-1-${line.key}`} data-icon="inline-start" className="h-4 w-4" />
                </Button>
              </div>

              {(cost === null || belowCost || (pricedElsewhere && !belowCost)) && (
                <div id={`pos-order-lines-card-badges-${line.key}`} data-testid="pos-order-lines-card-badges" className="flex flex-wrap gap-1">
                  {cost === null && (
                    <span
                      id={`pos-order-lines-card-badge-cost-${line.key}`}
                      data-testid="pos-order-lines-card-badge-cost"
                      className="inline-flex items-center whitespace-nowrap rounded-md border border-[#9B6E29] bg-[#9B6E29] px-2.5 py-0.5 text-xs font-light text-[#FCF7EE] dark:border-[#7A5E2E] dark:bg-[#332919] dark:text-[#F0E1BE]"
                    >
                      ไม่ทราบต้นทุน
                    </span>
                  )}
                  {belowCost && (
                    <Badge
                      id={`pos-order-lines-card-badge-below-${line.key}`}
                      data-testid="pos-order-lines-card-badge-below"
                      variant="destructive"
                      className="gap-1"
                    >
                      <RiAlertLine data-testid="pos-order-lines-RiAlertLine-1" id={`pos-order-lines-RiAlertLine-1-${line.key}`} className="size-3" />
                      ต่ำกว่าต้นทุน
                    </Badge>
                  )}
                  {pricedElsewhere && !belowCost && (
                    <Badge className="pos-order-lines-card-badge-price"
                      id={`pos-order-lines-card-badge-price-${line.key}`}
                      data-testid="pos-order-lines-card-badge-price"
                      variant="secondary"
                    >
                      แก้ราคาแล้ว
                    </Badge>
                  )}
                </div>
              )}

              <div id={`pos-order-lines-card-inputs-${line.key}`} data-testid="pos-order-lines-card-inputs" className="grid grid-cols-3 gap-2">
                <div id={`pos-order-lines-card-qty-wrap-${line.key}`} data-testid="pos-order-lines-card-qty-wrap" className="flex min-w-0 flex-col gap-1">
                  <label data-testid="pos-order-lines-label-1" id={`pos-order-lines-label-1-${line.key}`} htmlFor={`pos-m-qty-${line.key}`} className="text-xs text-muted-foreground">
                    จำนวน
                  </label>
                  <Input
                    id={`pos-m-qty-${line.key}`}
                    data-testid="pos-order-lines-card-qty"
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    className="h-9 w-full text-right tabular-nums"
                    value={line.qty}
                    aria-invalid={!!errors.qty}
                    onChange={(event) => {
                      const next = Number(event.target.value);
                      onChange(line.key, {
                        qty: Number.isFinite(next) && next >= 1 ? Math.trunc(next) : 1,
                      });
                    }}
                  />
                  {errors.qty && (
                    <p data-testid="pos-order-lines-p-1" id={`pos-order-lines-p-1-${line.key}`} className="text-xs text-destructive">{errors.qty}</p>
                  )}
                </div>

                <div id={`pos-order-lines-card-price-wrap-${line.key}`} data-testid="pos-order-lines-card-price-wrap" className="flex min-w-0 flex-col gap-1">
                  <label data-testid="pos-order-lines-label-2" id={`pos-order-lines-label-2-${line.key}`} htmlFor={`pos-m-price-${line.key}`} className="truncate text-xs text-muted-foreground">
                    ราคา/หน่วย
                  </label>
                  <Input
                    id={`pos-m-price-${line.key}`}
                    data-testid="pos-order-lines-card-price"
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    className="h-9 w-full text-right tabular-nums"
                    value={line.priceBaht}
                    aria-invalid={!!errors.unit_price_satang}
                    onChange={(event) =>
                      onChange(line.key, { priceBaht: event.target.value })
                    }
                  />
                  {errors.unit_price_satang && (
                    <p data-testid="pos-order-lines-p-2" id={`pos-order-lines-p-2-${line.key}`} className="text-xs text-destructive">{errors.unit_price_satang}</p>
                  )}
                </div>

                <div id={`pos-order-lines-card-cost-wrap-${line.key}`} data-testid="pos-order-lines-card-cost-wrap" className="flex min-w-0 flex-col gap-1">
                  <label data-testid="pos-order-lines-label-3" id={`pos-order-lines-label-3-${line.key}`} htmlFor={`pos-m-cost-${line.key}`} className="truncate text-xs text-muted-foreground">
                    ต้นทุน/หน่วย
                  </label>
                  <Input
                    id={`pos-m-cost-${line.key}`}
                    data-testid="pos-order-lines-card-cost"
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    placeholder={line.product.cost_source === "unknown" ? "ไม่ทราบ" : undefined}
                    className="h-9 w-full text-right tabular-nums"
                    value={line.costBaht}
                    aria-invalid={!!errors.unit_cost_satang}
                    onChange={(event) =>
                      onChange(line.key, { costBaht: event.target.value })
                    }
                  />
                  {errors.unit_cost_satang && (
                    <p data-testid="pos-order-lines-p-3" id={`pos-order-lines-p-3-${line.key}`} className="text-xs text-destructive">{errors.unit_cost_satang}</p>
                  )}
                </div>
              </div>

              <div id={`pos-order-lines-card-foot-${line.key}`} data-testid="pos-order-lines-card-foot" className="flex items-center justify-between gap-2 border-t pt-2 text-xs">
                <div id={`pos-order-lines-card-margin-${line.key}`} data-testid="pos-order-lines-card-margin" className="flex items-center gap-1.5">
                  <span data-testid="pos-order-lines-span-1" id={`pos-order-lines-span-1-${line.key}`} className="text-muted-foreground">กำไร/หน่วย</span>
                  {margin === null ? (
                    <span data-testid="pos-order-lines-span-2" id={`pos-order-lines-span-2-${line.key}`} className="text-muted-foreground">—</span>
                  ) : (
                    <span data-testid="pos-order-lines-span-3" id={`pos-order-lines-span-3-${line.key}`}
                      className={
                        margin >= 0
                          ? "font-medium tabular-nums text-[#284231] dark:text-[#8FB098]"
                          : "font-medium tabular-nums text-destructive"
                      }
                    >
                      {formatTHB(margin)}
                      {marginBp !== null ? ` (${formatMargin(marginBp)})` : ""}
                    </span>
                  )}
                </div>
                <div id={`pos-order-lines-card-total-${line.key}`} data-testid="pos-order-lines-card-total" className="flex items-center gap-1.5">
                  <span data-testid="pos-order-lines-span-4" id={`pos-order-lines-span-4-${line.key}`} className="text-muted-foreground">รวม</span>
                  {total === null ? (
                    <span data-testid="pos-order-lines-span-5" id={`pos-order-lines-span-5-${line.key}`} className="text-destructive">ราคาไม่ถูกต้อง</span>
                  ) : (
                    <span data-testid="pos-order-lines-span-6" id={`pos-order-lines-span-6-${line.key}`} className="text-sm font-semibold tabular-nums">{formatTHB(total)}</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop table */}
      <div id="pos-order-lines-desktop" data-testid="pos-order-lines-desktop" className="hidden xl:block">
        <Table data-testid="pos-order-lines-Table-1" id="pos-order-lines-Table-1" className="pos-order-lines-Table-1">
      <TableHeader data-testid="pos-order-lines-TableHeader-1" id="pos-order-lines-TableHeader-1" className="pos-order-lines-TableHeader-1">
        <TableRow data-testid="pos-order-lines-TableRow-1" id="pos-order-lines-TableRow-1" className="pos-order-lines-TableRow-1">
          <TableHead data-testid="pos-order-lines-TableHead-1" id="pos-order-lines-TableHead-1" className="pos-order-lines-TableHead-1 whitespace-nowrap">สินค้า</TableHead>
          <TableHead data-testid="pos-order-lines-TableHead-2" id="pos-order-lines-TableHead-2" className="w-[72px] whitespace-nowrap text-right">จำนวน</TableHead>
          <TableHead data-testid="pos-order-lines-TableHead-3" id="pos-order-lines-TableHead-3" className="w-[104px] whitespace-nowrap text-right">ราคาขาย</TableHead>
          <TableHead data-testid="pos-order-lines-TableHead-4" id="pos-order-lines-TableHead-4" className="w-[104px] whitespace-nowrap text-right">ต้นทุน</TableHead>
          <TableHead data-testid="pos-order-lines-TableHead-5" id="pos-order-lines-TableHead-5" className="whitespace-nowrap text-right">กำไร</TableHead>
          <TableHead data-testid="pos-order-lines-TableHead-6" id="pos-order-lines-TableHead-6" className="whitespace-nowrap text-right">รวม</TableHead>
          <TableHead data-testid="pos-order-lines-TableHead-7" id="pos-order-lines-TableHead-7" className="w-[44px]" />
        </TableRow>
      </TableHeader>
      <TableBody data-testid="pos-order-lines-TableBody-1" id="pos-order-lines-TableBody-1" className="pos-order-lines-TableBody-1">
        {lines.length === 0 && (
          <TableRow data-testid="pos-order-lines-TableRow-2" id="pos-order-lines-TableRow-2" className="pos-order-lines-TableRow-2">
            <TableCell data-testid="pos-order-lines-TableCell-1" id="pos-order-lines-TableCell-1"
              colSpan={7}
              className="h-24 text-center text-sm text-muted-foreground"
            >
              ยังไม่มีรายการสินค้า ใช้ช่องค้นหาด้านบนเพื่อเพิ่มสินค้า
            </TableCell>
          </TableRow>
        )}

        {lines.map((line, index) => {
          const total = lineTotalSatang(line);
          const unit = lineUnitSatang(line);
          const cost = lineCostSatang(line);
          const margin = lineMarginSatang(line);
          const belowCost = lineIsBelowCost(line);
          const errors = rowErrors[index] ?? {};
          const pricedElsewhere =
            unit !== null && unit !== line.product.price_satang;
          const marginBp =
            margin !== null && unit !== null && unit > 0
              ? Math.round((margin / unit) * 10_000)
              : null;

          return (
            <TableRow data-testid="pos-order-lines-TableRow-3" id={`pos-order-lines-TableRow-3-${line.key}`} className="pos-order-lines-TableRow-3" key={line.key}>
              <TableCell data-testid="pos-order-lines-TableCell-2" id={`pos-order-lines-TableCell-2-${line.key}`} className="min-w-[140px]">
                <p id={`pos-order-lines-p-1-${line.key}`} data-testid="pos-order-lines-p-1" className="font-medium">{line.product.name}</p>
                <p id={`pos-order-lines-p-2-${line.key}`} data-testid="pos-order-lines-p-2" className="text-xs text-muted-foreground">
                  {line.product.sku ?? "ไม่มี SKU"}
                  {` · ราคาปกติ ${formatTHB(line.product.price_satang)}`}
                </p>
                <div id={`pos-order-lines-div-1-${line.key}`} data-testid="pos-order-lines-div-1" className="mt-1 flex flex-wrap gap-1">
                  {cost === null && (
                    <span data-testid="pos-order-lines-Badge-1" id={`pos-order-lines-Badge-1-${line.key}`}
                      className="inline-flex items-center whitespace-nowrap rounded-md border border-[#9B6E29] bg-[#9B6E29] px-2.5 py-0.5 text-xs font-light text-[#FCF7EE] dark:border-[#7A5E2E] dark:bg-[#332919] dark:text-[#F0E1BE]"
                      title="ยังไม่ทราบต้นทุนของสินค้านี้ กำไรจะไม่ถูกต้อง"
                    >
                      ไม่ทราบต้นทุน
                    </span>
                  )}
                  {belowCost && (
                    <Badge data-testid="pos-order-lines-Badge-2" id={`pos-order-lines-Badge-2-${line.key}`} variant="destructive" className="gap-1">
                      <RiAlertLine data-testid="pos-order-lines-RiAlertLine-1" id={`pos-order-lines-RiAlertLine-1-${line.key}`} className="h-3 w-3" />
                      ต่ำกว่าต้นทุน
                    </Badge>
                  )}
                  {pricedElsewhere && !belowCost && (
                    <Badge data-testid="pos-order-lines-Badge-3" id={`pos-order-lines-Badge-3-${line.key}`} className="pos-order-lines-Badge-3" variant="secondary">แก้ราคาแล้ว</Badge>
                  )}
                </div>
              </TableCell>
              <TableCell data-testid="pos-order-lines-TableCell-3" id={`pos-order-lines-TableCell-3-${line.key}`} className="text-right">
                <Input data-testid="pos-order-lines-Input-1" id={`pos-order-lines-Input-1-${line.key}`}
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  aria-label={`จำนวนของ ${line.product.name}`}
                  className="h-8 w-[64px] text-right tabular-nums"
                  value={line.qty}
                  aria-invalid={!!errors.qty}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    onChange(line.key, {
                      qty: Number.isFinite(next) && next >= 1 ? Math.trunc(next) : 1,
                    });
                  }}
                />
                {errors.qty && (
                  <p id={`pos-order-lines-p-3-${line.key}`} data-testid="pos-order-lines-p-3" className="text-xs text-destructive">{errors.qty}</p>
                )}
              </TableCell>
              <TableCell data-testid="pos-order-lines-TableCell-4" id={`pos-order-lines-TableCell-4-${line.key}`} className="text-right">
                <Input data-testid="pos-order-lines-Input-2" id={`pos-order-lines-Input-2-${line.key}`}
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  aria-label={`ราคาต่อหน่วยของ ${line.product.name}`}
                  className="h-8 w-[96px] text-right tabular-nums"
                  value={line.priceBaht}
                  aria-invalid={!!errors.unit_price_satang}
                  onChange={(event) =>
                    onChange(line.key, { priceBaht: event.target.value })
                  }
                />
                {errors.unit_price_satang && (
                  <p id={`pos-order-lines-p-4-${line.key}`} data-testid="pos-order-lines-p-4" className="text-xs text-destructive">
                    {errors.unit_price_satang}
                  </p>
                )}
              </TableCell>
              <TableCell data-testid="pos-order-lines-TableCell-5" id={`pos-order-lines-TableCell-5-${line.key}`} className="text-right">
                <Input data-testid="pos-order-lines-Input-3" id={`pos-order-lines-Input-3-${line.key}`}
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  aria-label={`ต้นทุนต่อหน่วยของ ${line.product.name}`}
                  placeholder={
                    line.product.cost_source === "unknown" ? "ยังไม่ทราบ" : undefined
                  }
                  className="h-8 w-[96px] text-right tabular-nums"
                  value={line.costBaht}
                  aria-invalid={!!errors.unit_cost_satang}
                  onChange={(event) =>
                    onChange(line.key, { costBaht: event.target.value })
                  }
                />
                {errors.unit_cost_satang ? (
                  <p id={`pos-order-lines-p-5-${line.key}`} data-testid="pos-order-lines-p-5" className="text-xs text-destructive">
                    {errors.unit_cost_satang}
                  </p>
                ) : line.product.cost_source === "unknown" && line.costBaht.trim() === "" ? (
                  <p id={`pos-order-lines-p-6-${line.key}`} data-testid="pos-order-lines-p-6" className="text-xs text-muted-foreground">
                    ยังไม่ทราบต้นทุน
                  </p>
                ) : null}
              </TableCell>
              <TableCell data-testid="pos-order-lines-TableCell-6" id={`pos-order-lines-TableCell-6-${line.key}`} className="whitespace-nowrap text-right tabular-nums">
                {margin === null ? (
                  <span id={`pos-order-lines-span-2-${line.key}`} data-testid="pos-order-lines-span-2" className="text-xs text-muted-foreground">
                    —
                  </span>
                ) : (
                  <span id={`pos-order-lines-span-3-${line.key}`} data-testid="pos-order-lines-span-3" className="space-y-0.5">
                    <span id={`pos-order-lines-span-1-${line.key}`} data-testid="pos-order-lines-span-1"
                      className={
                        margin >= 0
                          ? "block font-medium text-[#284231] dark:text-[#8FB098]"
                          : "block font-medium text-destructive"
                      }
                    >
                      {formatTHB(margin)}
                    </span>
                    {marginBp !== null && (
                      <span id={`pos-order-lines-span-4-${line.key}`} data-testid="pos-order-lines-span-4" className="block text-xs text-muted-foreground">
                        {formatMargin(marginBp)}
                      </span>
                    )}
                  </span>
                )}
              </TableCell>
              <TableCell data-testid="pos-order-lines-TableCell-7" id={`pos-order-lines-TableCell-7-${line.key}`} className="whitespace-nowrap text-right tabular-nums">
                {total === null ? (
                  <span id={`pos-order-lines-span-1-${line.key}`} data-testid="pos-order-lines-span-1" className="text-xs text-destructive">ราคาไม่ถูกต้อง</span>
                ) : (
                  formatTHB(total)
                )}
              </TableCell>
              <TableCell data-testid="pos-order-lines-TableCell-8" id={`pos-order-lines-TableCell-8-${line.key}`} className="text-right">
                <Button data-testid="pos-order-lines-Button-1" id={`pos-order-lines-Button-1-${line.key}`} className="pos-order-lines-Button-1"
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`ลบ ${line.product.name}`}
                  onClick={() => onRemove(line.key)}
                >
                  <RiDeleteBinLine data-testid="pos-order-lines-RiDeleteBinLine-1" id={`pos-order-lines-RiDeleteBinLine-1-${line.key}`} className="h-4 w-4" />
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
        </TableBody>
        </Table>
      </div>
    </div>
  );
}