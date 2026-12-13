"use client";

import { useState } from "react";
import { RiCheckLine, RiEqualizerLine } from "@remixicon/react";

import { adjustProductStock } from "@/lib/api/products";
import { formatCount } from "@/lib/format";
import type { Product, StockMovement } from "@/types/api";
import {
  productErrorMessage,
  productFieldErrors,
} from "@/components/products/product-errors";
import { ProductField } from "@/components/products/product-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function StockAdjustForm({
  product,
  canWrite,
  onAdjusted,
}: {
  product: Product;
  canWrite: boolean;
  onAdjusted: (product: Product, movement: StockMovement) => void;
}) {
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const delta = Number(qty);
  const qtyValid = qty.trim() !== "" && Number.isInteger(delta) && delta !== 0;

  async function handleSubmit() {
    if (!qtyValid) {
      return;
    }

    setSaving(true);
    setError(null);
    setFields({});
    setMessage(null);

    try {
      const result = await adjustProductStock(product.id, {
        qty_delta: delta,
        reason: reason.trim() === "" ? undefined : reason.trim(),
      });
      setMessage(
        `ปรับสต็อกจาก ${formatCount(product.stock_qty)} เป็น ${formatCount(
          result.product.stock_qty,
        )} ชิ้น`,
      );
      setQty("");
      setReason("");
      onAdjusted(result.product, result.movement);
    } catch (err: unknown) {
      setFields(productFieldErrors(err));
      setError(productErrorMessage(err, "ปรับสต็อกไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <RiEqualizerLine className="h-4 w-4" />
          ปรับสต็อก
        </CardTitle>
        <CardDescription>
          สต็อกปัจจุบัน {formatCount(product.stock_qty)} ชิ้น ·{" "}
          {product.allow_oversell
            ? "สินค้านี้เปิดให้ขายเกินสต็อก"
            : "สินค้านี้ไม่ให้ขายเกินสต็อก"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div id="products-stock-adjust-form-div-1" data-testid="products-stock-adjust-form-div-1" className="grid gap-4 sm:grid-cols-2">
          <ProductField
            label="จำนวนที่ปรับ"
            htmlFor="stock-qty"
            hint="ใส่ค่าลบเพื่อตัดออก เช่น -2"
            error={fields.qty_delta}
          >
            <Input
              id="stock-qty"
              type="number"
              step="1"
              inputMode="numeric"
              value={qty}
              onChange={(event) => {
                setQty(event.target.value);
                setError(null);
                setMessage(null);
              }}
              placeholder="เช่น 10 หรือ -2"
              disabled={!canWrite || saving}
              aria-invalid={!!fields.qty_delta}
            />
          </ProductField>

          <ProductField
            label="เหตุผล"
            htmlFor="stock-reason"
            hint="ใช้เป็นบันทึกในประวัติสต็อก"
            error={fields.reason}
          >
            <Input
              id="stock-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="เช่น ตัดจำหน่ายของเสีย"
              disabled={!canWrite || saving}
              aria-invalid={!!fields.reason}
            />
          </ProductField>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>ปรับสต็อกไม่สำเร็จ</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {message && (
          <Alert>
            <RiCheckLine className="h-4 w-4" />
            <AlertTitle>ปรับสต็อกแล้ว</AlertTitle>
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}

        <div id="products-stock-adjust-form-div-2" data-testid="products-stock-adjust-form-div-2" className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={!canWrite || !qtyValid || saving}
          >
            {saving ? "กำลังบันทึก..." : "บันทึกการปรับสต็อก"}
          </Button>
          {!canWrite && (
            <span id="products-stock-adjust-form-span-1" data-testid="products-stock-adjust-form-span-1" className="text-xs text-muted-foreground">
              การปรับสต็อกเปิดให้ owner, admin และ manager เท่านั้น
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}