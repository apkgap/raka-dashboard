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
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>สินค้า</TableHead>
          <TableHead className="w-[90px] text-right">จำนวน</TableHead>
          <TableHead className="w-[140px] text-right">ราคา/หน่วย (บาท)</TableHead>
          <TableHead className="w-[140px] text-right">ต้นทุน/หน่วย (บาท)</TableHead>
          <TableHead className="text-right">กำไร/หน่วย</TableHead>
          <TableHead className="text-right">รวม</TableHead>
          <TableHead className="w-[56px]" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {lines.length === 0 && (
          <TableRow>
            <TableCell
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
            <TableRow key={line.key}>
              <TableCell className="min-w-[200px]">
                <p data-testid="pos-order-lines-p-1" className="font-medium">{line.product.name}</p>
                <p data-testid="pos-order-lines-p-2" className="text-xs text-muted-foreground">
                  {line.product.sku ?? "ไม่มี SKU"}
                  {` · ราคาปกติ ${formatTHB(line.product.price_satang)}`}
                </p>
                <div data-testid="pos-order-lines-div-1" className="mt-1 flex flex-wrap gap-1">
                  {cost === null && (
                    <Badge
                      variant="outline"
                      className="border-amber-500/50 text-amber-700 dark:text-amber-300"
                      title="ยังไม่ทราบต้นทุนของสินค้านี้ กำไรจะไม่ถูกต้อง"
                    >
                      ไม่ทราบต้นทุน
                    </Badge>
                  )}
                  {belowCost && (
                    <Badge variant="destructive" className="gap-1">
                      <RiAlertLine className="h-3 w-3" />
                      ต่ำกว่าต้นทุน
                    </Badge>
                  )}
                  {pricedElsewhere && !belowCost && (
                    <Badge variant="secondary">แก้ราคาแล้ว</Badge>
                  )}
                </div>
              </TableCell>
              <TableCell className="text-right">
                <Input
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  aria-label={`จำนวนของ ${line.product.name}`}
                  className="h-8 w-[76px] text-right tabular-nums"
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
                  <p data-testid="pos-order-lines-p-3" className="text-xs text-destructive">{errors.qty}</p>
                )}
              </TableCell>
              <TableCell className="text-right">
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  aria-label={`ราคาต่อหน่วยของ ${line.product.name}`}
                  className="h-8 w-[120px] text-right tabular-nums"
                  value={line.priceBaht}
                  aria-invalid={!!errors.unit_price_satang}
                  onChange={(event) =>
                    onChange(line.key, { priceBaht: event.target.value })
                  }
                />
                {errors.unit_price_satang && (
                  <p data-testid="pos-order-lines-p-4" className="text-xs text-destructive">
                    {errors.unit_price_satang}
                  </p>
                )}
              </TableCell>
              <TableCell className="text-right">
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  aria-label={`ต้นทุนต่อหน่วยของ ${line.product.name}`}
                  placeholder={
                    line.product.cost_source === "unknown" ? "ยังไม่ทราบ" : undefined
                  }
                  className="h-8 w-[120px] text-right tabular-nums"
                  value={line.costBaht}
                  aria-invalid={!!errors.unit_cost_satang}
                  onChange={(event) =>
                    onChange(line.key, { costBaht: event.target.value })
                  }
                />
                {errors.unit_cost_satang ? (
                  <p data-testid="pos-order-lines-p-5" className="text-xs text-destructive">
                    {errors.unit_cost_satang}
                  </p>
                ) : line.product.cost_source === "unknown" && line.costBaht.trim() === "" ? (
                  <p data-testid="pos-order-lines-p-6" className="text-xs text-muted-foreground">
                    ยังไม่ทราบต้นทุน
                  </p>
                ) : null}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right tabular-nums">
                {margin === null ? (
                  <span data-testid="pos-order-lines-span-2" className="text-xs text-muted-foreground">
                    —
                  </span>
                ) : (
                  <span data-testid="pos-order-lines-span-3" className="space-y-0.5">
                    <span data-testid="pos-order-lines-span-1"
                      className={
                        margin >= 0
                          ? "block font-medium text-emerald-700 dark:text-emerald-300"
                          : "block font-medium text-destructive"
                      }
                    >
                      {formatTHB(margin)}
                    </span>
                    {marginBp !== null && (
                      <span data-testid="pos-order-lines-span-4" className="block text-xs text-muted-foreground">
                        {formatMargin(marginBp)}
                      </span>
                    )}
                  </span>
                )}
              </TableCell>
              <TableCell className="whitespace-nowrap text-right tabular-nums">
                {total === null ? (
                  <span data-testid="pos-order-lines-span-1" className="text-xs text-destructive">ราคาไม่ถูกต้อง</span>
                ) : (
                  formatTHB(total)
                )}
              </TableCell>
              <TableCell className="text-right">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`ลบ ${line.product.name}`}
                  onClick={() => onRemove(line.key)}
                >
                  <RiDeleteBinLine className="h-4 w-4" />
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}