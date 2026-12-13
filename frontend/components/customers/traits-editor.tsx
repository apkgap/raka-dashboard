"use client";

import { useEffect, useState } from "react";
import { RiCheckLine, RiSaveLine } from "@remixicon/react";

import { ApiError } from "@/lib/api/client";
import { updateCustomerTraits } from "@/lib/api/customers";
import type {
  Customer,
  CustomerTraitsPatch,
  Dimensions,
} from "@/types/api";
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
import { Label } from "@/components/ui/label";

type TraitKey =
  | "gender_code"
  | "price_grade_code"
  | "urgency_grade_code"
  | "talk_grade_code"
  | "customer_type_code"
  | "relationship_code"
  | "preferred_channel_code"
  | "preferred_payment_code";

const traitKeys: TraitKey[] = [
  "gender_code",
  "price_grade_code",
  "urgency_grade_code",
  "talk_grade_code",
  "customer_type_code",
  "relationship_code",
  "preferred_channel_code",
  "preferred_payment_code",
];

type Draft = Record<TraitKey, string>;

function optionsFrom(items: { code: string; label_th: string }[]) {
  return items.map((item) => ({
    value: item.code,
    label: `${item.code} - ${item.label_th}`,
  }));
}

function draftFromCustomer(customer: Customer): Draft {
  return {
    gender_code: customer.gender_code ?? "",
    price_grade_code: customer.price_grade_code ?? "",
    urgency_grade_code: customer.urgency_grade_code ?? "",
    talk_grade_code: customer.talk_grade_code ?? "",
    customer_type_code: customer.customer_type_code ?? "",
    relationship_code: customer.relationship_code ?? "",
    preferred_channel_code: customer.preferred_channel_code ?? "",
    preferred_payment_code: customer.preferred_payment_code ?? "",
  };
}

function traitErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "invalid_code":
        return "รหัสเงื่อนไขไม่ถูกต้อง ตรวจสอบตัวเลือกอีกครั้ง";
      case "customer_not_found":
        return "ไม่พบลูกค้ารายนี้ อาจถูกรวมหรือลบไปแล้ว";
      default:
        return error.message;
    }
  }
  return error instanceof Error ? error.message : "บันทึกไม่สำเร็จ";
}

export function TraitsEditor({
  customer,
  dimensions,
  canEdit,
  onSaved,
}: {
  customer: Customer;
  dimensions: Dimensions | null;
  canEdit: boolean;
  onSaved: (customer: Customer) => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => draftFromCustomer(customer));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedTraitsAt, setSavedTraitsAt] = useState<string | null>(null);

  useEffect(() => {
    setDraft(draftFromCustomer(customer));
    setError(null);
  }, [customer]);

  const fields: { key: TraitKey; label: string; options: { value: string; label: string }[] }[] =
    dimensions
      ? [
          {
            key: "gender_code",
            label: "เพศ",
            options: optionsFrom(dimensions.genders),
          },
          {
            key: "price_grade_code",
            label: "เกรดราคา",
            options: optionsFrom(dimensions.price_grades),
          },
          {
            key: "urgency_grade_code",
            label: "เกรดความเร่งด่วน",
            options: optionsFrom(dimensions.urgency_grades),
          },
          {
            key: "talk_grade_code",
            label: "เกรดการคุย",
            options: optionsFrom(dimensions.talk_grades),
          },
          {
            key: "customer_type_code",
            label: "ประเภทลูกค้า",
            options: optionsFrom(dimensions.customer_types),
          },
          {
            key: "relationship_code",
            label: "ความสัมพันธ์",
            options: optionsFrom(dimensions.relationship_types),
          },
          {
            key: "preferred_channel_code",
            label: "ช่องทางที่ชอบ",
            options: optionsFrom(dimensions.delivery_channels),
          },
          {
            key: "preferred_payment_code",
            label: "วิธีจ่ายที่ชอบ",
            options: optionsFrom(dimensions.payment_methods),
          },
        ]
      : [];

  const initial = draftFromCustomer(customer);
  const saved =
    savedTraitsAt !== null && customer.traits_updated_at === savedTraitsAt;
  const dirty = traitKeys.some((key) => draft[key] !== initial[key]);

  function handleChange(key: TraitKey, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
    setSavedTraitsAt(null);
    setError(null);
  }

  async function handleSave() {
    const patch: CustomerTraitsPatch = {};
    for (const key of traitKeys) {
      if (draft[key] !== initial[key]) {
        patch[key] = draft[key] === "" ? null : draft[key];
      }
    }

    if (Object.keys(patch).length === 0) {
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const updated = await updateCustomerTraits(customer.id, patch);
      setSavedTraitsAt(updated.traits_updated_at);
      onSaved(updated);
    } catch (err: unknown) {
      setError(traitErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card data-testid="customers-traits-editor-Card-1" id="customers-traits-editor-Card-1" className="customers-traits-editor-Card-1">
      <CardHeader data-testid="customers-traits-editor-CardHeader-1" id="customers-traits-editor-CardHeader-1" className="customers-traits-editor-CardHeader-1">
        <CardTitle data-testid="customers-traits-editor-CardTitle-1" id="customers-traits-editor-CardTitle-1" className="customers-traits-editor-CardTitle-1">แก้ไขเงื่อนไขลูกค้า</CardTitle>
        <CardDescription data-testid="customers-traits-editor-CardDescription-1" id="customers-traits-editor-CardDescription-1" className="customers-traits-editor-CardDescription-1">
          เลือกเงื่อนไขทีละรายการแล้วกดบันทึก ระบบจะเปลี่ยนแหล่งที่มาเป็น manual
          และบันทึกประวัติการแก้ไข
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="customers-traits-editor-CardContent-1" id="customers-traits-editor-CardContent-1" className="space-y-4">
        {!dimensions && (
          <Alert data-testid="customers-traits-editor-Alert-1" id="customers-traits-editor-Alert-1" className="customers-traits-editor-Alert-1" variant="warning">
            <AlertTitle data-testid="customers-traits-editor-AlertTitle-1" id="customers-traits-editor-AlertTitle-1" className="customers-traits-editor-AlertTitle-1">ยังโหลดตัวเลือกไม่ได้</AlertTitle>
            <AlertDescription data-testid="customers-traits-editor-AlertDescription-1" id="customers-traits-editor-AlertDescription-1" className="customers-traits-editor-AlertDescription-1">
              ตัวเลือกเงื่อนไขมาจาก GET /api/v1/dimensions
              จึงยังแก้ไขไม่ได้ในขณะนี้
            </AlertDescription>
          </Alert>
        )}

        {dimensions && (
          <div id="customers-traits-editor-div-1" data-testid="customers-traits-editor-div-1" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {fields.map((field) => (
              <div id={`customers-traits-editor-div-2-${field.key}`} data-testid="customers-traits-editor-div-2" key={field.key} className="space-y-1.5">
                <Label data-testid="customers-traits-editor-Label-1" id={`customers-traits-editor-Label-1-${field.key}`} className="customers-traits-editor-Label-1" htmlFor={`trait-${field.key}`}>{field.label}</Label>
                <FilterSelect
                  id={`trait-${field.key}`}
                  value={draft[field.key]}
                  onChange={(value) => handleChange(field.key, value)}
                  options={field.options}
                  placeholder="ไม่ระบุ"
                  disabled={!canEdit || saving}
                  className="h-9 w-full"
                />
              </div>
            ))}
          </div>
        )}

        {error && (
          <Alert data-testid="customers-traits-editor-Alert-2" id="customers-traits-editor-Alert-2" className="customers-traits-editor-Alert-2" variant="destructive">
            <AlertTitle data-testid="customers-traits-editor-AlertTitle-2" id="customers-traits-editor-AlertTitle-2" className="customers-traits-editor-AlertTitle-2">บันทึกเงื่อนไขไม่สำเร็จ</AlertTitle>
            <AlertDescription data-testid="customers-traits-editor-AlertDescription-2" id="customers-traits-editor-AlertDescription-2" className="customers-traits-editor-AlertDescription-2">{error}</AlertDescription>
          </Alert>
        )}

        {saved && (
          <Alert data-testid="customers-traits-editor-Alert-3" id="customers-traits-editor-Alert-3" className="customers-traits-editor-Alert-3">
            <RiCheckLine data-testid="customers-traits-editor-RiCheckLine-1" id="customers-traits-editor-RiCheckLine-1" className="h-4 w-4" />
            <AlertTitle data-testid="customers-traits-editor-AlertTitle-3" id="customers-traits-editor-AlertTitle-3" className="customers-traits-editor-AlertTitle-3">บันทึกแล้ว</AlertTitle>
            <AlertDescription data-testid="customers-traits-editor-AlertDescription-3" id="customers-traits-editor-AlertDescription-3" className="customers-traits-editor-AlertDescription-3">เงื่อนไขลูกค้าถูกอัปเดตเรียบร้อย</AlertDescription>
          </Alert>
        )}

        <div id="customers-traits-editor-div-3" data-testid="customers-traits-editor-div-3" className="flex flex-wrap items-center gap-2">
          <Button data-testid="customers-traits-editor-Button-1" id="customers-traits-editor-Button-1" className="customers-traits-editor-Button-1"
            size="sm"
            onClick={handleSave}
            disabled={!canEdit || !dimensions || !dirty || saving}
          >
            <RiSaveLine data-testid="customers-traits-editor-RiSaveLine-1" id="customers-traits-editor-RiSaveLine-1" className={saving ? "h-4 w-4 animate-pulse" : "h-4 w-4"} />
            บันทึกเงื่อนไข
          </Button>
          {!canEdit && (
            <span id="customers-traits-editor-span-1" data-testid="customers-traits-editor-span-1" className="text-xs text-muted-foreground">
              การแก้ไขเงื่อนไขเปิดให้ owner, admin และ manager เท่านั้น
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}