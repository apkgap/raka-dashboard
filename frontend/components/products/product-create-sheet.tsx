"use client";

import { useState } from "react";
import { RiAddLine } from "@remixicon/react";

import { createProduct } from "@/lib/api/products";
import { parseBahtInput } from "@/lib/format";
import type { Product, ProductCreateInput } from "@/types/api";
import { productErrorMessage, productFieldErrors } from "@/components/products/product-errors";
import { ProductField } from "@/components/products/product-field";
import { SkuLabelScanner } from "@/components/products/sku-label-scanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EntitySheet } from "@/components/ui/entity-sheet";

type Draft = {
  name: string;
  sku: string;
  brand: string;
  model: string;
  category: string;
  price: string;
  cost: string;
  lowStockThreshold: string;
};

const emptyDraft: Draft = {
  name: "",
  sku: "",
  brand: "",
  model: "",
  category: "",
  price: "",
  cost: "",
  lowStockThreshold: "0",
};

export function CreateProductSheet({
  onCreated,
  disabled,
  desktopCentered,
  triggerClassName,
}: {
  onCreated: (product: Product) => void;
  disabled?: boolean;
  desktopCentered?: boolean;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const priceSatang = draft.price.trim() === "" ? 0 : parseBahtInput(draft.price);
  const costSatang = draft.cost.trim() === "" ? 0 : parseBahtInput(draft.cost);
  const threshold =
    draft.lowStockThreshold.trim() === ""
      ? 0
      : Number(draft.lowStockThreshold);
  const thresholdValid = Number.isInteger(threshold) && threshold >= 0;
  const valid =
    draft.name.trim() !== "" &&
    priceSatang !== null &&
    costSatang !== null &&
    thresholdValid;

  function change(key: keyof Draft, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(null);
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setDraft(emptyDraft);
      setFields({});
      setError(null);
    }
  }

  async function handleSubmit() {
    if (!valid || priceSatang === null || costSatang === null) {
      return;
    }

    const input: ProductCreateInput = {
      name: draft.name.trim(),
      price_satang: priceSatang,
      cost_satang: costSatang,
      low_stock_threshold: threshold,
    };

    if (draft.sku.trim() !== "") {
      input.sku = draft.sku.trim();
    }
    if (draft.brand.trim() !== "") {
      input.brand = draft.brand.trim();
    }
    if (draft.model.trim() !== "") {
      input.model = draft.model.trim();
    }
    if (draft.category.trim() !== "") {
      input.category = draft.category.trim();
    }

    setSaving(true);
    setError(null);
    setFields({});

    try {
      const result = await createProduct(input);
      onCreated(result.product);
      handleOpenChange(false);
    } catch (err: unknown) {
      setFields(productFieldErrors(err));
      setError(productErrorMessage(err, "เพิ่มสินค้าไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button data-testid="products-product-create-sheet-Button-1" id="products-product-create-sheet-Button-1" className={`products-product-create-sheet-Button-1 h-9 shrink-0 gap-1.5 px-4 text-sm font-medium ${triggerClassName ?? ""}`}
        size="sm"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        title={
          disabled
            ? "การเพิ่มสินค้าเปิดให้ owner, admin และ manager เท่านั้น"
            : undefined
        }
      >
        <RiAddLine data-testid="products-product-create-sheet-RiAddLine-1" id="products-product-create-sheet-RiAddLine-1" className="h-4 w-4" />
        เพิ่มสินค้า
      </Button>
      <EntitySheet
        open={open}
        onOpenChange={handleOpenChange}
        title="เพิ่มสินค้า"
        description="ชื่อสินค้าเป็นข้อมูลบังคับ ส่วนราคาและต้นทุนกรอกเป็นบาท ถ้าเว้นว่างระบบจะบันทึกเป็น 0 และสินค้าจะเริ่มต้นด้วยสถานะเปิดขาย"
        size="md"
        desktopCentered={desktopCentered}
        busy={saving}
        footer={{
          cancelLabel: "ยกเลิก",
          primary: {
            label: "บันทึกสินค้า",
            busyLabel: "กำลังบันทึก...",
            onClick: handleSubmit,
            disabled: !valid,
          },
        }}
      >
          <ProductField
            label="ชื่อสินค้า"
            htmlFor="create-product-name"
            error={fields.name}
          >
            <Input data-testid="products-product-create-sheet-Input-1" className="products-product-create-sheet-Input-1"
              id="create-product-name"
              value={draft.name}
              onChange={(event) => change("name", event.target.value)}
              placeholder="เช่น ATK A9 Air"
              aria-invalid={!!fields.name}
            />
          </ProductField>

          <div id="products-product-create-sheet-div-2" data-testid="products-product-create-sheet-div-2" className="grid gap-4 sm:grid-cols-2">
            <ProductField
              label="SKU"
              htmlFor="create-product-sku"
              hint="ไม่บังคับ แต่ถ้ากรอกต้องไม่ซ้ำกับสินค้าอื่น"
              error={fields.sku}
            >
              <div id="create-product-sku-row" className="flex items-center gap-2">
                <Input data-testid="products-product-create-sheet-Input-2" className="products-product-create-sheet-Input-2 flex-1 font-mono"
                  id="create-product-sku"
                  value={draft.sku}
                  onChange={(event) => change("sku", event.target.value)}
                  placeholder="เช่น ATK-A9-AIR"
                  aria-invalid={!!fields.sku}
                />
                <SkuLabelScanner
                  mode="use-code"
                  triggerLabel="สแกน"
                  triggerSize="default"
                  triggerClassName="h-9 shrink-0 gap-1.5"
                  onUseCode={(code) => change("sku", code)}
                />
              </div>
            </ProductField>
            <ProductField
              label="แบรนด์"
              htmlFor="create-product-brand"
              error={fields.brand}
            >
              <Input data-testid="products-product-create-sheet-Input-3" className="products-product-create-sheet-Input-3"
                id="create-product-brand"
                value={draft.brand}
                onChange={(event) => change("brand", event.target.value)}
                placeholder="เช่น ATK"
                aria-invalid={!!fields.brand}
              />
            </ProductField>
            <ProductField
              label="รุ่น"
              htmlFor="create-product-model"
              error={fields.model}
            >
              <Input data-testid="products-product-create-sheet-Input-4" className="products-product-create-sheet-Input-4"
                id="create-product-model"
                value={draft.model}
                onChange={(event) => change("model", event.target.value)}
                placeholder="เช่น A9 Air"
                aria-invalid={!!fields.model}
              />
            </ProductField>
            <ProductField
              label="หมวดหมู่"
              htmlFor="create-product-category"
              error={fields.category}
            >
              <Input data-testid="products-product-create-sheet-Input-5" className="products-product-create-sheet-Input-5"
                id="create-product-category"
                value={draft.category}
                onChange={(event) => change("category", event.target.value)}
                placeholder="เช่น เมาส์"
                aria-invalid={!!fields.category}
              />
            </ProductField>
            <ProductField
              label="ราคาขาย (บาท)"
              htmlFor="create-product-price"
              hint="ทศนิยมไม่เกิน 2 ตำแหน่ง"
              error={fields.price_satang}
            >
              <Input data-testid="products-product-create-sheet-Input-6" className="products-product-create-sheet-Input-6"
                id="create-product-price"
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={draft.price}
                onChange={(event) => change("price", event.target.value)}
                placeholder="0.00"
                aria-invalid={!!fields.price_satang}
              />
            </ProductField>
            <ProductField
              label="ต้นทุน (บาท)"
              htmlFor="create-product-cost"
              hint="ต้นทุนต่อหน่วย ใช้คำนวณ margin"
              error={fields.cost_satang}
            >
              <Input data-testid="products-product-create-sheet-Input-7" className="products-product-create-sheet-Input-7"
                id="create-product-cost"
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={draft.cost}
                onChange={(event) => change("cost", event.target.value)}
                placeholder="0.00"
                aria-invalid={!!fields.cost_satang}
              />
            </ProductField>
          </div>

          <ProductField
            label="เกณฑ์สต็อกต่ำ"
            htmlFor="create-product-threshold"
            hint="จำนวนเต็มไม่ติดลบ ระบบจะเตือนเมื่อสต็อกเหลือไม่เกินค่านี้"
            error={fields.low_stock_threshold}
          >
            <Input data-testid="products-product-create-sheet-Input-8" className="products-product-create-sheet-Input-8"
              id="create-product-threshold"
              type="number"
              min={0}
              step="1"
              inputMode="numeric"
              value={draft.lowStockThreshold}
              onChange={(event) =>
                change("lowStockThreshold", event.target.value)
              }
              aria-invalid={!!fields.low_stock_threshold}
            />
          </ProductField>

          {error && (
            <Alert data-testid="products-product-create-sheet-Alert-1" id="products-product-create-sheet-Alert-1" className="products-product-create-sheet-Alert-1" variant="destructive">
              <AlertTitle data-testid="products-product-create-sheet-AlertTitle-1" id="products-product-create-sheet-AlertTitle-1" className="products-product-create-sheet-AlertTitle-1">เพิ่มสินค้าไม่สำเร็จ</AlertTitle>
              <AlertDescription data-testid="products-product-create-sheet-AlertDescription-1" id="products-product-create-sheet-AlertDescription-1" className="products-product-create-sheet-AlertDescription-1">{error}</AlertDescription>
            </Alert>
          )}
      </EntitySheet>
    </>
  );
}
