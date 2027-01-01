"use client";

import { useEffect, useState } from "react";
import { RiCheckLine, RiSaveLine } from "@remixicon/react";

import { updateProduct } from "@/lib/api/products";
import { formatBahtInput, parseBahtInput } from "@/lib/format";
import type { Product, ProductStatus, ProductWriteInput } from "@/types/api";
import { productStatusLabels } from "@/components/products/product-badges";
import {
  productErrorMessage,
  productFieldErrors,
} from "@/components/products/product-errors";
import { ProductField } from "@/components/products/product-field";
import { SkuLabelScanner } from "@/components/products/sku-label-scanner";
import { FilterSelect } from "@/components/dashboard/filter-select";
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
import { Label } from "@/components/ui/label";

type Draft = {
  name: string;
  sku: string;
  brand: string;
  model: string;
  category: string;
  price: string;
  cost: string;
  threshold: string;
  allowOversell: boolean;
  status: ProductStatus;
};

const statusOptions: { value: ProductStatus; label: string }[] = [
  { value: "active", label: productStatusLabels.active },
  { value: "archived", label: productStatusLabels.archived },
];

function draftFromProduct(product: Product): Draft {
  return {
    name: product.name,
    sku: product.sku ?? "",
    brand: product.brand ?? "",
    model: product.model ?? "",
    category: product.category ?? "",
    price: formatBahtInput(product.price_satang),
    cost: formatBahtInput(product.cost_satang),
    threshold: String(product.low_stock_threshold),
    allowOversell: product.allow_oversell,
    status: product.status,
  };
}

function textOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function ProductEditForm({
  product,
  canEdit,
  onSaved,
}: {
  product: Product;
  canEdit: boolean;
  onSaved: (product: Product) => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => draftFromProduct(product));
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    setDraft(draftFromProduct(product));
    setFields({});
    setError(null);
  }, [product]);

  const initial = draftFromProduct(product);
  const priceSatang = parseBahtInput(draft.price);
  const costSatang = parseBahtInput(draft.cost);
  const threshold =
    draft.threshold.trim() === "" ? null : Number(draft.threshold);
  const thresholdValid =
    threshold !== null && Number.isInteger(threshold) && threshold >= 0;
  const valid =
    draft.name.trim() !== "" &&
    priceSatang !== null &&
    costSatang !== null &&
    thresholdValid;

  const dirty =
    draft.name !== initial.name ||
    draft.sku !== initial.sku ||
    draft.brand !== initial.brand ||
    draft.model !== initial.model ||
    draft.category !== initial.category ||
    draft.price !== initial.price ||
    draft.cost !== initial.cost ||
    draft.threshold !== initial.threshold ||
    draft.allowOversell !== initial.allowOversell ||
    draft.status !== initial.status;

  const saved = savedAt !== null && product.updated_at === savedAt;

  function change<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(null);
    setFields({});
    setSavedAt(null);
  }

  async function handleSave() {
    if (
      !valid ||
      !dirty ||
      priceSatang === null ||
      costSatang === null ||
      threshold === null
    ) {
      return;
    }

    const patch: ProductWriteInput = {};

    if (draft.name !== initial.name) {
      patch.name = draft.name.trim();
    }
    if (draft.sku !== initial.sku) {
      patch.sku = textOrNull(draft.sku);
    }
    if (draft.brand !== initial.brand) {
      patch.brand = textOrNull(draft.brand);
    }
    if (draft.model !== initial.model) {
      patch.model = textOrNull(draft.model);
    }
    if (draft.category !== initial.category) {
      patch.category = textOrNull(draft.category);
    }
    if (draft.price !== initial.price) {
      patch.price_satang = priceSatang;
    }
    if (draft.cost !== initial.cost) {
      patch.cost_satang = costSatang;
    }
    if (draft.threshold !== initial.threshold) {
      patch.low_stock_threshold = threshold;
    }
    if (draft.allowOversell !== initial.allowOversell) {
      patch.allow_oversell = draft.allowOversell;
    }
    if (draft.status !== initial.status) {
      patch.status = draft.status;
    }

    if (Object.keys(patch).length === 0) {
      return;
    }

    setSaving(true);
    setError(null);
    setFields({});

    try {
      const result = await updateProduct(product.slug, patch);
      setSavedAt(result.product.updated_at);
      onSaved(result.product);
    } catch (err: unknown) {
      setFields(productFieldErrors(err));
      setError(productErrorMessage(err, "บันทึกข้อมูลสินค้าไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card data-testid="products-product-edit-form-Card-1" id="products-product-edit-form-Card-1" className="products-product-edit-form-Card-1">
      <CardHeader data-testid="products-product-edit-form-CardHeader-1" id="products-product-edit-form-CardHeader-1" className="products-product-edit-form-CardHeader-1">
        <CardTitle data-testid="products-product-edit-form-CardTitle-1" id="products-product-edit-form-CardTitle-1" className="products-product-edit-form-CardTitle-1">แก้ไขข้อมูลสินค้า</CardTitle>
        <CardDescription data-testid="products-product-edit-form-CardDescription-1" id="products-product-edit-form-CardDescription-1" className="products-product-edit-form-CardDescription-1">
          กรอกราคาและต้นทุนเป็นบาท ระบบจะแปลงเป็นสตางค์ให้เอง
          การแก้ไขถูกบันทึกใน audit log
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="products-product-edit-form-CardContent-1" id="products-product-edit-form-CardContent-1" className="space-y-4">
        <div id="products-product-edit-form-div-1" data-testid="products-product-edit-form-div-1" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <ProductField
            label="ชื่อสินค้า"
            htmlFor="edit-product-name"
            error={fields.name}
          >
            <Input data-testid="products-product-edit-form-Input-1" className="products-product-edit-form-Input-1"
              id="edit-product-name"
              value={draft.name}
              onChange={(event) => change("name", event.target.value)}
              disabled={!canEdit || saving}
              aria-invalid={!!fields.name}
            />
          </ProductField>

          <ProductField
            label="SKU"
            htmlFor="edit-product-sku"
            hint="เว้นว่างเพื่อลบ SKU ออก"
            error={fields.sku}
          >
            <div id="edit-product-sku-row" className="flex items-center gap-2">
              <Input data-testid="products-product-edit-form-Input-2" className="products-product-edit-form-Input-2 flex-1 font-mono"
                id="edit-product-sku"
                value={draft.sku}
                onChange={(event) => change("sku", event.target.value)}
                disabled={!canEdit || saving}
                aria-invalid={!!fields.sku}
              />
              {canEdit && (
                <SkuLabelScanner
                  mode="use-code"
                  triggerLabel="สแกน"
                  triggerSize="default"
                  triggerClassName="h-9 shrink-0 gap-1.5"
                  disabled={saving}
                  onUseCode={(code) => change("sku", code)}
                />
              )}
            </div>
          </ProductField>

          <ProductField
            label="แบรนด์"
            htmlFor="edit-product-brand"
            hint="เว้นว่างเพื่อล้างค่า"
            error={fields.brand}
          >
            <Input data-testid="products-product-edit-form-Input-3" className="products-product-edit-form-Input-3"
              id="edit-product-brand"
              value={draft.brand}
              onChange={(event) => change("brand", event.target.value)}
              disabled={!canEdit || saving}
              aria-invalid={!!fields.brand}
            />
          </ProductField>

          <ProductField
            label="รุ่น"
            htmlFor="edit-product-model"
            hint="เว้นว่างเพื่อล้างค่า"
            error={fields.model}
          >
            <Input data-testid="products-product-edit-form-Input-4" className="products-product-edit-form-Input-4"
              id="edit-product-model"
              value={draft.model}
              onChange={(event) => change("model", event.target.value)}
              disabled={!canEdit || saving}
              aria-invalid={!!fields.model}
            />
          </ProductField>

          <ProductField
            label="หมวดหมู่"
            htmlFor="edit-product-category"
            hint="เว้นว่างเพื่อล้างค่า"
            error={fields.category}
          >
            <Input data-testid="products-product-edit-form-Input-5" className="products-product-edit-form-Input-5"
              id="edit-product-category"
              value={draft.category}
              onChange={(event) => change("category", event.target.value)}
              disabled={!canEdit || saving}
              aria-invalid={!!fields.category}
            />
          </ProductField>

          <ProductField
            label="สถานะ"
            htmlFor="edit-product-status"
            error={fields.status}
          >
            <FilterSelect
              id="edit-product-status"
              value={draft.status}
              onChange={(value) =>
                change("status", value === "archived" ? "archived" : "active")
              }
              options={statusOptions}
              placeholder="สถานะ"
              allowEmpty={false}
              disabled={!canEdit || saving}
              className="h-9 w-full"
            />
          </ProductField>

          <ProductField
            label="ราคาขาย (บาท)"
            htmlFor="edit-product-price"
            hint="ทศนิยมไม่เกิน 2 ตำแหน่ง"
            error={fields.price_satang}
          >
            <Input data-testid="products-product-edit-form-Input-6" className="products-product-edit-form-Input-6"
              id="edit-product-price"
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              value={draft.price}
              onChange={(event) => change("price", event.target.value)}
              disabled={!canEdit || saving}
              aria-invalid={!!fields.price_satang}
            />
          </ProductField>

          <ProductField
            label="ต้นทุน (บาท)"
            htmlFor="edit-product-cost"
            hint="ต้นทุนต่อหน่วย ใช้คำนวณ margin"
            error={fields.cost_satang}
          >
            <Input data-testid="products-product-edit-form-Input-7" className="products-product-edit-form-Input-7"
              id="edit-product-cost"
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              value={draft.cost}
              onChange={(event) => change("cost", event.target.value)}
              disabled={!canEdit || saving}
              aria-invalid={!!fields.cost_satang}
            />
          </ProductField>

          <ProductField
            label="เกณฑ์สต็อกต่ำ"
            htmlFor="edit-product-threshold"
            hint="จำนวนเต็มไม่ติดลบ"
            error={fields.low_stock_threshold}
          >
            <Input data-testid="products-product-edit-form-Input-8" className="products-product-edit-form-Input-8"
              id="edit-product-threshold"
              type="number"
              min={0}
              step="1"
              inputMode="numeric"
              value={draft.threshold}
              onChange={(event) => change("threshold", event.target.value)}
              disabled={!canEdit || saving}
              aria-invalid={!!fields.low_stock_threshold}
            />
          </ProductField>
        </div>

        <div id="products-product-edit-form-div-2" data-testid="products-product-edit-form-div-2" className="flex items-start gap-2">
          <input data-testid="products-product-edit-form-input-1"
            id="edit-product-oversell"
            type="checkbox"
            checked={draft.allowOversell}
            onChange={(event) => change("allowOversell", event.target.checked)}
            disabled={!canEdit || saving}
            className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
          />
          <div id="products-product-edit-form-div-3" data-testid="products-product-edit-form-div-3" className="space-y-1">
            <Label data-testid="products-product-edit-form-Label-1" id="products-product-edit-form-Label-1" className="products-product-edit-form-Label-1" htmlFor="edit-product-oversell">เปิดให้ขายเกินสต็อก</Label>
            <p id="products-product-edit-form-p-1" data-testid="products-product-edit-form-p-1" className="text-xs text-muted-foreground">
              ถ้าไม่เปิด ระบบจะปฏิเสธการตัดสต็อกที่ทำให้จำนวนติดลบ
            </p>
          </div>
        </div>

        {error && (
          <Alert data-testid="products-product-edit-form-Alert-1" id="products-product-edit-form-Alert-1" className="products-product-edit-form-Alert-1" variant="destructive">
            <AlertTitle data-testid="products-product-edit-form-AlertTitle-1" id="products-product-edit-form-AlertTitle-1" className="products-product-edit-form-AlertTitle-1">บันทึกไม่สำเร็จ</AlertTitle>
            <AlertDescription data-testid="products-product-edit-form-AlertDescription-1" id="products-product-edit-form-AlertDescription-1" className="products-product-edit-form-AlertDescription-1">{error}</AlertDescription>
          </Alert>
        )}

        {saved && (
          <Alert data-testid="products-product-edit-form-Alert-2" id="products-product-edit-form-Alert-2" className="products-product-edit-form-Alert-2">
            <RiCheckLine data-testid="products-product-edit-form-RiCheckLine-1" id="products-product-edit-form-RiCheckLine-1" className="h-4 w-4" />
            <AlertTitle data-testid="products-product-edit-form-AlertTitle-2" id="products-product-edit-form-AlertTitle-2" className="products-product-edit-form-AlertTitle-2">บันทึกแล้ว</AlertTitle>
            <AlertDescription data-testid="products-product-edit-form-AlertDescription-2" id="products-product-edit-form-AlertDescription-2" className="products-product-edit-form-AlertDescription-2">ข้อมูลสินค้าถูกอัปเดตเรียบร้อย</AlertDescription>
          </Alert>
        )}

        <div id="products-product-edit-form-div-4" data-testid="products-product-edit-form-div-4" className="flex flex-wrap items-center gap-2">
          <Button data-testid="products-product-edit-form-Button-1" id="products-product-edit-form-Button-1" className="products-product-edit-form-Button-1"
            size="sm"
            onClick={handleSave}
            disabled={!canEdit || !dirty || !valid || saving}
          >
            <RiSaveLine data-testid="products-product-edit-form-RiSaveLine-1" id="products-product-edit-form-RiSaveLine-1" className={saving ? "h-4 w-4 animate-pulse" : "h-4 w-4"} />
            บันทึกข้อมูล
          </Button>
          {!canEdit && (
            <span id="products-product-edit-form-span-1" data-testid="products-product-edit-form-span-1" className="text-xs text-muted-foreground">
              การแก้ไขสินค้าเปิดให้ owner, admin และ manager เท่านั้น
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}