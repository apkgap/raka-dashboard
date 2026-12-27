"use client";

import { useEffect, useState } from "react";
import { RiCheckLine, RiRestartLine, RiSaveLine } from "@remixicon/react";

import { ApiError } from "@/lib/api/client";
import { updateCustomerTraits } from "@/lib/api/customers";
import type {
  Customer,
  CustomerTraitsPatch,
  Dimensions,
} from "@/types/api";
import { GradeBadge, type GradeKind } from "@/components/dashboard/grade-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";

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

const NONE_VALUE = "__none__";

type Draft = Record<TraitKey, string>;

type TraitField = {
  key: TraitKey;
  label: string;
  options: { value: string; label: string }[];
  gradeKind?: GradeKind;
};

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

  const gradeFields: TraitField[] = dimensions
    ? [
        {
          key: "price_grade_code",
          label: "เกรดราคา",
          options: optionsFrom(dimensions.price_grades),
          gradeKind: "price",
        },
        {
          key: "talk_grade_code",
          label: "เกรดการคุย",
          options: optionsFrom(dimensions.talk_grades),
          gradeKind: "talk",
        },
        {
          key: "urgency_grade_code",
          label: "เกรดความเร่งด่วน",
          options: optionsFrom(dimensions.urgency_grades),
          gradeKind: "urgency",
        },
      ]
    : [];

  const profileFields: TraitField[] = dimensions
    ? [
        {
          key: "gender_code",
          label: "เพศ",
          options: optionsFrom(dimensions.genders),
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
  const changedKeys = traitKeys.filter((key) => draft[key] !== initial[key]);
  const dirty = changedKeys.length > 0;
  const saved =
    savedTraitsAt !== null && customer.traits_updated_at === savedTraitsAt;

  function handleChange(key: TraitKey, value: string) {
    setDraft((current) => ({
      ...current,
      [key]: value === NONE_VALUE ? "" : value,
    }));
    setSavedTraitsAt(null);
    setError(null);
  }

  function handleReset() {
    setDraft(initial);
    setError(null);
  }

  async function handleSave() {
    const patch: CustomerTraitsPatch = {};
    for (const key of changedKeys) {
      patch[key] = draft[key] === "" ? null : draft[key];
    }

    if (Object.keys(patch).length === 0) {
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const updated = await updateCustomerTraits(customer.slug, patch);
      setSavedTraitsAt(updated.traits_updated_at);
      onSaved(updated);
    } catch (err: unknown) {
      setError(traitErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function renderField(field: TraitField) {
    const currentValue = draft[field.key];
    const isChanged = currentValue !== initial[field.key];

    return (
      <div
        id={`customers-traits-editor-div-2-${field.key}`}
        data-testid="customers-traits-editor-div-2"
        key={field.key}
        className="flex min-w-0 flex-col gap-1.5"
      >
        <div
          id={`customers-traits-editor-label-row-${field.key}`}
          data-testid="customers-traits-editor-label-row"
          className="flex items-center justify-between gap-2"
        >
          <Label
            id={`customers-traits-editor-Label-1-${field.key}`}
            data-testid="customers-traits-editor-Label-1"
            htmlFor={`trait-${field.key}`}
            className="text-xs font-medium text-muted-foreground"
          >
            {field.label}
          </Label>
          {field.gradeKind && currentValue && (
            <GradeBadge
              id={`trait-badge-${field.key}`}
              kind={field.gradeKind}
              value={{
                code: currentValue,
                label:
                  field.options.find((o) => o.value === currentValue)?.label ??
                  currentValue,
              }}
            />
          )}
        </div>
        <Select
          value={currentValue === "" ? NONE_VALUE : currentValue}
          onValueChange={(value) => handleChange(field.key, value)}
          disabled={!canEdit || saving}
        >
          <SelectTrigger
            id={`trait-${field.key}`}
            data-testid={`customers-traits-editor-select-${field.key}`}
            className={
              isChanged
                ? "w-full border-primary ring-1 ring-primary/30"
                : "w-full"
            }
          >
            <SelectValue data-testid="customers-traits-editor-SelectValue-1" id={`customers-traits-editor-SelectValue-1-${field.key}`} className="customers-traits-editor-SelectValue-1" placeholder="ไม่ระบุ" />
          </SelectTrigger>
          <SelectContent data-testid="customers-traits-editor-SelectContent-1" id={`customers-traits-editor-SelectContent-1-${field.key}`} className="customers-traits-editor-SelectContent-1">
            <SelectGroup data-testid="customers-traits-editor-SelectGroup-1" id={`customers-traits-editor-SelectGroup-1-${field.key}`} className="customers-traits-editor-SelectGroup-1">
              <SelectItem data-testid="customers-traits-editor-SelectItem-1" id={`customers-traits-editor-SelectItem-1-${field.key}`} className="customers-traits-editor-SelectItem-1" value={NONE_VALUE}>ไม่ระบุ</SelectItem>
              {field.options.map((option) => (
                <SelectItem data-testid="customers-traits-editor-SelectItem-2" id={`customers-traits-editor-SelectItem-2-${option.value}`} className="customers-traits-editor-SelectItem-2" key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
    );
  }

  return (
    <Card
      id="customers-traits-editor-Card-1"
      data-testid="customers-traits-editor-Card-1"
      className="customers-traits-editor-Card-1"
    >
      <CardHeader
        id="customers-traits-editor-CardHeader-1"
        data-testid="customers-traits-editor-CardHeader-1"
        className="pb-4"
      >
        <div
          id="customers-traits-editor-head-row"
          data-testid="customers-traits-editor-head-row"
          className="flex flex-wrap items-start justify-between gap-2"
        >
          <div
            id="customers-traits-editor-head-text"
            data-testid="customers-traits-editor-head-text"
            className="flex flex-col gap-1"
          >
            <CardTitle className="customers-traits-editor-CardTitle-1"
              id="customers-traits-editor-CardTitle-1"
              data-testid="customers-traits-editor-CardTitle-1"
            >
              แก้ไขเงื่อนไขลูกค้า
            </CardTitle>
            <CardDescription className="customers-traits-editor-CardDescription-1"
              id="customers-traits-editor-CardDescription-1"
              data-testid="customers-traits-editor-CardDescription-1"
            >
              ปรับเกรดและพฤติกรรมการซื้อแล้วกดบันทึก ระบบจะเปลี่ยนแหล่งที่มาเป็น
              manual และเก็บประวัติไว้
            </CardDescription>
          </div>
          {dirty ? (
            <Badge className="customers-traits-editor-dirty-badge"
              id="customers-traits-editor-dirty-badge"
              data-testid="customers-traits-editor-dirty-badge"
              variant="secondary"
            >
              แก้ไขแล้ว {changedKeys.length} ช่อง
            </Badge>
          ) : saved ? (
            <span
              id="customers-traits-editor-saved-badge"
              data-testid="customers-traits-editor-saved-badge"
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[#284231] bg-[#284231] px-2.5 py-0.5 text-xs font-light text-[#F0E3C2] dark:border-emerald-500/40 dark:bg-transparent dark:text-emerald-400"
            >
              <RiCheckLine data-testid="customers-traits-editor-RiCheckLine-1" id="customers-traits-editor-RiCheckLine-1" className="size-3" />
              บันทึกแล้ว
            </span>
          ) : null}
        </div>
      </CardHeader>

      <CardContent
        id="customers-traits-editor-CardContent-1"
        data-testid="customers-traits-editor-CardContent-1"
        className="flex flex-col gap-5"
      >
        {!dimensions && (
          <Alert className="customers-traits-editor-Alert-1"
            id="customers-traits-editor-Alert-1"
            data-testid="customers-traits-editor-Alert-1"
            variant="warning"
          >
            <AlertTitle className="customers-traits-editor-AlertTitle-1"
              id="customers-traits-editor-AlertTitle-1"
              data-testid="customers-traits-editor-AlertTitle-1"
            >
              ยังโหลดตัวเลือกไม่ได้
            </AlertTitle>
            <AlertDescription className="customers-traits-editor-AlertDescription-1"
              id="customers-traits-editor-AlertDescription-1"
              data-testid="customers-traits-editor-AlertDescription-1"
            >
              ตัวเลือกเงื่อนไขมาจาก GET /api/v1/dimensions จึงยังแก้ไขไม่ได้ในขณะนี้
            </AlertDescription>
          </Alert>
        )}

        {dimensions && (
          <>
            <div
              id="customers-traits-editor-grades-section"
              data-testid="customers-traits-editor-grades-section"
              className="flex flex-col gap-3"
            >
              <p data-testid="customers-traits-editor-p-1" id="customers-traits-editor-p-1" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                เกรดประเมินลูกค้า
              </p>
              <div
                id="customers-traits-editor-grades-grid"
                data-testid="customers-traits-editor-grades-grid"
                className="grid gap-3 sm:grid-cols-3"
              >
                {gradeFields.map(renderField)}
              </div>
            </div>

            <Separator data-testid="customers-traits-editor-Separator-1" id="customers-traits-editor-Separator-1" className="customers-traits-editor-Separator-1" />

            <div
              id="customers-traits-editor-profile-section"
              data-testid="customers-traits-editor-profile-section"
              className="flex flex-col gap-3"
            >
              <p data-testid="customers-traits-editor-p-2" id="customers-traits-editor-p-2" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                ข้อมูลและพฤติกรรม
              </p>
              <div
                id="customers-traits-editor-profile-grid"
                data-testid="customers-traits-editor-profile-grid"
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
              >
                {profileFields.map(renderField)}
              </div>
            </div>
          </>
        )}

        {error && (
          <Alert className="customers-traits-editor-Alert-2"
            id="customers-traits-editor-Alert-2"
            data-testid="customers-traits-editor-Alert-2"
            variant="destructive"
          >
            <AlertTitle className="customers-traits-editor-AlertTitle-2"
              id="customers-traits-editor-AlertTitle-2"
              data-testid="customers-traits-editor-AlertTitle-2"
            >
              บันทึกเงื่อนไขไม่สำเร็จ
            </AlertTitle>
            <AlertDescription className="customers-traits-editor-AlertDescription-2"
              id="customers-traits-editor-AlertDescription-2"
              data-testid="customers-traits-editor-AlertDescription-2"
            >
              {error}
            </AlertDescription>
          </Alert>
        )}
      </CardContent>

      <CardFooter
        id="customers-traits-editor-footer"
        data-testid="customers-traits-editor-footer"
        className="flex flex-wrap items-center justify-between gap-2 border-t pt-4"
      >
        <div
          id="customers-traits-editor-footer-hint"
          data-testid="customers-traits-editor-footer-hint"
          className="text-xs text-muted-foreground"
        >
          {!canEdit
            ? "การแก้ไขเงื่อนไขเปิดให้ owner, admin และ manager เท่านั้น"
            : dirty
              ? "ช่องที่มีกรอบสีเด่นคือช่องที่ยังไม่บันทึก"
              : "เลือกเปลี่ยนค่าด้านบนเพื่อเปิดปุ่มบันทึก"}
        </div>
        <div
          id="customers-traits-editor-div-3"
          data-testid="customers-traits-editor-div-3"
          className="flex w-full items-center justify-end gap-2 sm:w-auto"
        >
          {dirty && (
            <Button className="customers-traits-editor-reset-btn"
              id="customers-traits-editor-reset-btn"
              data-testid="customers-traits-editor-reset-btn"
              type="button"
              variant="outline"
              size="sm"
              onClick={handleReset}
              disabled={saving}
            >
              <RiRestartLine data-testid="customers-traits-editor-RiRestartLine-1" id="customers-traits-editor-RiRestartLine-1" className="customers-traits-editor-RiRestartLine-1" data-icon="inline-start" />
              ยกเลิก
            </Button>
          )}
          <Button className="customers-traits-editor-Button-1"
            id="customers-traits-editor-Button-1"
            data-testid="customers-traits-editor-Button-1"
            size="sm"
            onClick={handleSave}
            disabled={!canEdit || !dimensions || !dirty || saving}
          >
            <RiSaveLine data-testid="customers-traits-editor-RiSaveLine-1" id="customers-traits-editor-RiSaveLine-1" className="customers-traits-editor-RiSaveLine-1" data-icon="inline-start" />
            บันทึกเงื่อนไข
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}
