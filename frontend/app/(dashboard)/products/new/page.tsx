"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RiArrowLeftLine, RiCheckLine, RiSaveLine } from "@remixicon/react";

import { NoAccess } from "@/components/dashboard/no-access";
import { PageHeader } from "@/components/layout/page-header";
import {
  productErrorMessage,
  productFieldErrors,
} from "@/components/products/product-errors";
import { ProductField } from "@/components/products/product-field";
import { SkuLabelScanner } from "@/components/products/sku-label-scanner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
import { adjustProductStock, createProduct } from "@/lib/api/products";
import { parseBahtInput } from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type { ProductCreateInput, Role } from "@/types/api";

const WRITE_ROLES: Role[] = ["owner", "admin", "manager"];

type ProductNewDraft = {
  name: string;
  sku: string;
  brand: string;
  model: string;
  category: string;
  priceBaht: string;
  costBaht: string;
  stockQty: string;
  lowStockThreshold: string;
};

const EMPTY_DRAFT: ProductNewDraft = {
  name: "",
  sku: "",
  brand: "",
  model: "",
  category: "",
  priceBaht: "",
  costBaht: "",
  stockQty: "",
  lowStockThreshold: "",
};

export default function NewProductPage() {
  const router = useRouter();
  const role = useAuthStore((state) => state.user?.role);
  const canSeeMargin = useCanSeeMargin();
  const canWrite = !!role && WRITE_ROLES.includes(role);

  const [draft, setDraft] = useState<ProductNewDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createdName, setCreatedName] = useState<string | null>(null);

  if (!canWrite) {
    return (
      <div id="products-new-denied" className="space-y-4">
        <PageHeader
          title="เพิ่มสินค้าใหม่"
          description="เพิ่มสินค้าและรหัส SKU เข้าระบบ"
        />
        <NoAccess
          title="ไม่มีสิทธิ์เพิ่มสินค้า"
          description="เฉพาะ owner, admin และ manager เท่านั้นที่เพิ่มสินค้าใหม่ได้"
        />
      </div>
    );
  }

  function change<K extends keyof ProductNewDraft>(key: K, value: ProductNewDraft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setError(null);
    setCreatedName(null);
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  async function submitProduct(stayOnPage: boolean) {
    const errors: Record<string, string> = {};
    if (draft.name.trim() === "") {
      errors.name = "กรุณากรอกชื่อสินค้า";
    }
    const priceSatang = parseBahtInput(draft.priceBaht);
    if (priceSatang === null || priceSatang < 0) {
      errors.price_satang = "กรอกราคาขายเป็นตัวเลขตั้งแต่ 0 บาท";
    }
    const costSatang =
      draft.costBaht.trim() === "" ? 0 : parseBahtInput(draft.costBaht);
    if (canSeeMargin && (costSatang === null || costSatang < 0)) {
      errors.cost_satang = "กรอกต้นทุนเป็นตัวเลขตั้งแต่ 0 บาท";
    }
    if (draft.stockQty.trim() !== "" && !/^-?\d+$/.test(draft.stockQty.trim())) {
      errors.stock_qty = "กรอกจำนวนสต็อกเป็นจำนวนเต็ม";
    }
    if (
      draft.lowStockThreshold.trim() !== "" &&
      !/^\d+$/.test(draft.lowStockThreshold.trim())
    ) {
      errors.low_stock_threshold = "กรอกเกณฑ์เตือนสต็อกต่ำเป็นจำนวนเต็มตั้งแต่ 0";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    const input: ProductCreateInput = {
      name: draft.name.trim(),
      price_satang: priceSatang ?? 0,
      cost_satang: canSeeMargin ? (costSatang ?? 0) : 0,
    };
    if (draft.sku.trim() !== "") input.sku = draft.sku.trim();
    if (draft.brand.trim() !== "") input.brand = draft.brand.trim();
    if (draft.model.trim() !== "") input.model = draft.model.trim();
    if (draft.category.trim() !== "") input.category = draft.category.trim();
    const stockText = draft.stockQty.trim();
    const initialStock =
      stockText === "" ? 0 : Number.parseInt(stockText, 10);
    if (draft.lowStockThreshold.trim() !== "") {
      input.low_stock_threshold = Number.parseInt(
        draft.lowStockThreshold.trim(),
        10,
      );
    }

    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      const response = await createProduct(input);
      if (initialStock !== 0) {
        await adjustProductStock(String(response.product.id), {
          qty_delta: initialStock,
          reason: "สต็อกเริ่มต้น",
        });
      }
      if (stayOnPage) {
        setCreatedName(response.product.name);
        setDraft(EMPTY_DRAFT);
      } else {
        router.push(`/products/${response.product.id}`);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught : new Error("สร้างสินค้าไม่สำเร็จ"));
      setFieldErrors(productFieldErrors(caught));
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void submitProduct(false);
  }

  return (
    <div id="products-new-page" data-testid="products-new-page" className="mx-auto w-full max-w-3xl space-y-4">
      <PageHeader
        title="เพิ่มสินค้าใหม่"
        description="กรอกรายละเอียดสินค้าหรือสแกนฉลาก SKU เพื่อบันทึกเข้าระบบ"
        actions={
          <Button id="products-new-back" variant="outline" size="sm" asChild>
            <Link href="/products">
              <RiArrowLeftLine id="products-new-back-icon" className="mr-1.5 h-4 w-4" aria-hidden="true" />
              กลับหน้ารายการสินค้า
            </Link>
          </Button>
        }
      />

      {createdName && (
        <p
          id="products-new-success"
          role="status"
          className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-700 dark:text-emerald-400"
        >
          <RiCheckLine id="products-new-ok-icon" className="h-4 w-4 shrink-0" aria-hidden="true" />
          เพิ่มสินค้า “{createdName}” เรียบร้อยแล้ว สามารถกรอกรายการถัดไปได้เลย
        </p>
      )}

      {error && (
        <p
          id="products-new-error"
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
        >
          {productErrorMessage(error, "สร้างสินค้าไม่สำเร็จ")}
        </p>
      )}

      <Card id="products-new-card">
        <CardHeader id="products-new-card-header">
          <CardTitle id="products-new-card-title" className="text-base">
            ข้อมูลสินค้า
          </CardTitle>
          <CardDescription id="products-new-card-desc">
            ช่องที่มีเครื่องหมาย * จำเป็นต้องกรอก รหัส SKU สามารถใช้ปุ่มสแกนฉลากช่วยกรอกได้
          </CardDescription>
        </CardHeader>
        <CardContent id="products-new-card-content">
          <form id="products-new-form" onSubmit={handleSubmit} className="space-y-4">
            <ProductField
              label="ชื่อสินค้า *"
              htmlFor="new-product-name"
              error={fieldErrors.name}
            >
              <Input
                id="new-product-name"
                value={draft.name}
                onChange={(e) => change("name", e.target.value)}
                placeholder="เช่น ATK N9 V2 Ultimate (สีดำ)"
                disabled={saving}
                required
              />
            </ProductField>

            <div id="products-new-row-1" className="grid gap-4 sm:grid-cols-2">
              <ProductField
                label="SKU"
                htmlFor="new-product-sku"
                hint="ไม่บังคับ แต่ถ้ากรอกต้องไม่ซ้ำกับสินค้าอื่น"
                error={fieldErrors.sku}
              >
                <div id="products-new-sku-row" className="flex items-center gap-2">
                  <Input
                    id="new-product-sku"
                    value={draft.sku}
                    onChange={(e) => change("sku", e.target.value)}
                    placeholder="เช่น ATK-N9-BLK"
                    disabled={saving}
                    className="flex-1 font-mono"
                  />
                  <SkuLabelScanner
                    mode="use-code"
                    triggerLabel="สแกน"
                    triggerSize="default"
                    triggerClassName="h-9 shrink-0 gap-1.5"
                    disabled={saving}
                    onUseCode={(code) => change("sku", code)}
                  />
                </div>
              </ProductField>

              <ProductField
                label="แบรนด์"
                htmlFor="new-product-brand"
                error={fieldErrors.brand}
              >
                <Input
                  id="new-product-brand"
                  value={draft.brand}
                  onChange={(e) => change("brand", e.target.value)}
                  placeholder="เช่น ATK"
                  disabled={saving}
                />
              </ProductField>
            </div>

            <div id="products-new-row-2" className="grid gap-4 sm:grid-cols-2">
              <ProductField
                label="รุ่น / โมเดล"
                htmlFor="new-product-model"
                error={fieldErrors.model}
              >
                <Input
                  id="new-product-model"
                  value={draft.model}
                  onChange={(e) => change("model", e.target.value)}
                  placeholder="เช่น N9 V2 Ultimate"
                  disabled={saving}
                />
              </ProductField>

              <ProductField
                label="หมวดหมู่"
                htmlFor="new-product-category"
                error={fieldErrors.category}
              >
                <Input
                  id="new-product-category"
                  value={draft.category}
                  onChange={(e) => change("category", e.target.value)}
                  placeholder="เช่น คีย์บอร์ด / เมาส์ / หูฟัง"
                  disabled={saving}
                />
              </ProductField>
            </div>

            <div id="products-new-row-3" className="grid gap-4 sm:grid-cols-2">
              <ProductField
                label="ราคาขาย (บาท) *"
                htmlFor="new-product-price"
                error={fieldErrors.price_satang}
              >
                <Input
                  id="new-product-price"
                  type="number"
                  min={0}
                  step="0.01"
                  inputMode="decimal"
                  value={draft.priceBaht}
                  onChange={(e) => change("priceBaht", e.target.value)}
                  placeholder="0.00"
                  disabled={saving}
                  className="tabular-nums"
                  required
                />
              </ProductField>

              {canSeeMargin && (
                <ProductField
                  label="ต้นทุน (บาท)"
                  htmlFor="new-product-cost"
                  hint="เห็นได้เฉพาะเจ้าของร้าน"
                  error={fieldErrors.cost_satang}
                >
                  <Input
                    id="new-product-cost"
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    value={draft.costBaht}
                    onChange={(e) => change("costBaht", e.target.value)}
                    placeholder="0.00"
                    disabled={saving}
                    className="tabular-nums"
                  />
                </ProductField>
              )}
            </div>

            <div id="products-new-row-4" className="grid gap-4 sm:grid-cols-2">
              <ProductField
                label="สต็อกเริ่มต้น"
                htmlFor="new-product-stock"
                hint="เว้นว่างหากไม่ต้องการติดตามสต็อก"
                error={fieldErrors.stock_qty}
              >
                <Input
                  id="new-product-stock"
                  type="number"
                  step="1"
                  inputMode="numeric"
                  value={draft.stockQty}
                  onChange={(e) => change("stockQty", e.target.value)}
                  placeholder="เช่น 10"
                  disabled={saving}
                  className="tabular-nums"
                />
              </ProductField>

              <ProductField
                label="แจ้งเตือนสต็อกต่ำเมื่อ ≤"
                htmlFor="new-product-low-stock"
                error={fieldErrors.low_stock_threshold}
              >
                <Input
                  id="new-product-low-stock"
                  type="number"
                  min={0}
                  step="1"
                  inputMode="numeric"
                  value={draft.lowStockThreshold}
                  onChange={(e) => change("lowStockThreshold", e.target.value)}
                  placeholder="เช่น 3"
                  disabled={saving}
                  className="tabular-nums"
                />
              </ProductField>
            </div>

            <div id="products-new-actions" className="flex flex-wrap justify-end gap-2 border-t pt-4">
              <Button
                id="products-new-save-next"
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => void submitProduct(true)}
              >
                บันทึกและเพิ่มต่อ
              </Button>
              <Button id="products-new-save" type="submit" disabled={saving}>
                <RiSaveLine id="products-new-save-icon" className="mr-1.5 h-4 w-4" aria-hidden="true" />
                {saving ? "กำลังบันทึก..." : "บันทึกสินค้า"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
