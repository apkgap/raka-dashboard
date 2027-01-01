"use client";

import { useEffect, useState } from "react";
import { RiAddLine } from "@remixicon/react";

import { createCustomer, updateCustomerTraits } from "@/lib/api/customers";
import { getDimensions } from "@/lib/api/dimensions";
import { useCustomerMetaFields } from "@/hooks/use-customer-meta-fields";
import type {
  Customer,
  CustomerCreateInput,
  CustomerFlag,
  CustomerMetaInput,
  CustomerTraitsPatch,
  Dimensions,
} from "@/types/api";
import { CustomerField } from "@/components/customers/customer-field";
import {
  customerErrorMessage,
  customerFieldErrors,
} from "@/components/customers/customer-errors";
import { customerFlagOptions } from "@/components/customers/customer-flag";
import { CustomerMetaInputs } from "@/components/customers/customer-meta-inputs";
import { metaValueToInput } from "@/components/customers/customer-meta-values";
import { FilterSelect } from "@/components/dashboard/filter-select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EntitySheet } from "@/components/ui/entity-sheet";
import { Textarea } from "@/components/ui/textarea";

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

const emptyTraits: Record<TraitKey, string> = {
  gender_code: "",
  price_grade_code: "",
  urgency_grade_code: "",
  talk_grade_code: "",
  customer_type_code: "",
  relationship_code: "",
  preferred_channel_code: "",
  preferred_payment_code: "",
};

function optionsFrom(items: { code: string; label_th: string }[]) {
  return items.map((item) => ({
    value: item.code,
    label: `${item.code} - ${item.label_th}`,
  }));
}

type Draft = {
  name: string;
  phone: string;
  email: string;
  socialName: string;
  socialUrl: string;
  salesChannel: string;
  notes: string;
  flag: CustomerFlag;
  meta: Record<string, string>;
  traits: Record<TraitKey, string>;
};

const emptyDraft: Draft = {
  name: "",
  phone: "",
  email: "",
  socialName: "",
  socialUrl: "",
  salesChannel: "",
  notes: "",
  flag: "",
  meta: {},
  traits: emptyTraits,
};

export function CustomerCreateSheet({
  disabled,
  onCreated,
  desktopCentered,
  dimensions: dimensionsProp,
  triggerClassName,
}: {
  disabled?: boolean;
  onCreated: (customer: Customer) => void;
  desktopCentered?: boolean;
  dimensions?: Dimensions | null;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadedDimensions, setLoadedDimensions] = useState<Dimensions | null>(null);

  const metaFields = useCustomerMetaFields(open && !disabled);
  const dimensions = dimensionsProp ?? loadedDimensions;

  useEffect(() => {
    if (!open || disabled || dimensionsProp || loadedDimensions) {
      return;
    }
    const controller = new AbortController();
    getDimensions(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setLoadedDimensions(result);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [open, disabled, dimensionsProp, loadedDimensions]);

  const valid = draft.name.trim() !== "";

  function change<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(null);
  }

  function changeMeta(key: string, value: string) {
    setDraft((current) => ({
      ...current,
      meta: { ...current.meta, [key]: value },
    }));
    setError(null);
  }

  function changeTrait(key: TraitKey, value: string) {
    setDraft((current) => ({
      ...current,
      traits: { ...current.traits, [key]: value },
    }));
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
    if (!valid) {
      return;
    }

    const input: CustomerCreateInput = {
      name: draft.name.trim(),
      flag: draft.flag,
    };

    const phone = draft.phone.trim();
    if (phone !== "") {
      input.phone = phone;
    }
    const email = draft.email.trim();
    if (email !== "") {
      input.email = email;
    }
    const socialName = draft.socialName.trim();
    if (socialName !== "") {
      input.social_name = socialName;
    }
    const socialUrl = draft.socialUrl.trim();
    if (socialUrl !== "") {
      input.social_url = socialUrl;
    }
    const salesChannel = draft.salesChannel.trim();
    if (salesChannel !== "") {
      input.sales_channel = salesChannel;
    }
    const notes = draft.notes.trim();
    if (notes !== "") {
      input.notes = notes;
    }

    const meta: Record<string, CustomerMetaInput> = {};
    const localErrors: Record<string, string> = {};

    for (const field of metaFields.fields) {
      const result = metaValueToInput(field, draft.meta[field.key] ?? "");
      if (result.invalid) {
        localErrors[`meta.${field.key}`] = "ค่าที่กรอกไม่ตรงกับชนิดข้อมูลของฟิลด์นี้";
        continue;
      }
      if (result.value === null) {
        if (field.is_required) {
          localErrors[`meta.${field.key}`] = "ฟิลด์นี้จำเป็นต้องกรอก";
        }
        continue;
      }
      meta[field.key] = result.value;
    }

    if (Object.keys(localErrors).length > 0) {
      setFields(localErrors);
      setError("กรอกข้อมูลบางช่องไม่ครบหรือไม่ถูกต้อง");
      return;
    }

    if (Object.keys(meta).length > 0) {
      input.meta = meta;
    }

    setSaving(true);
    setError(null);
    setFields({});

    try {
      let customer = await createCustomer(input);
      const traitPatch: CustomerTraitsPatch = {};
      for (const key of traitKeys) {
        if (draft.traits[key] !== "") {
          traitPatch[key] = draft.traits[key];
        }
      }
      if (Object.keys(traitPatch).length > 0) {
        customer = await updateCustomerTraits(customer.slug, traitPatch);
      }
      onCreated(customer);
      handleOpenChange(false);
    } catch (err: unknown) {
      setFields(customerFieldErrors(err));
      setError(customerErrorMessage(err, "เพิ่มลูกค้าไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button data-testid="customers-customer-create-sheet-Button-1" id="customers-customer-create-sheet-Button-1" className={`customers-customer-create-sheet-Button-1 h-9 shrink-0 gap-1.5 px-4 text-sm font-medium ${triggerClassName ?? ""}`}
        size="sm"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        title={
          disabled
            ? "การเพิ่มลูกค้าเปิดให้ owner, admin และ manager เท่านั้น"
            : undefined
        }
      >
        <RiAddLine data-testid="customers-customer-create-sheet-RiAddLine-1" id="customers-customer-create-sheet-RiAddLine-1" className="h-4 w-4" />
        เพิ่มลูกค้า
      </Button>
      <EntitySheet
        open={open}
        onOpenChange={handleOpenChange}
        title="เพิ่มลูกค้า"
        description="ชื่อลูกค้าเป็นข้อมูลบังคับ ช่องอื่นเว้นว่างได้ ข้อมูลนี้ใช้ภายในร้านเท่านั้น ลูกค้าไม่ต้องมีบัญชีหรือเข้าสู่ระบบ"
        size="lg"
        desktopCentered={desktopCentered}
        busy={saving}
        footer={{
          cancelLabel: "ยกเลิก",
          primary: {
            label: "บันทึกลูกค้า",
            busyLabel: "กำลังบันทึก...",
            onClick: handleSubmit,
            disabled: !valid,
          },
        }}
      >
          <CustomerField
            label="ชื่อลูกค้า"
            htmlFor="create-customer-name"
            error={fields.name}
          >
            <Input data-testid="customers-customer-create-sheet-Input-1" className="customers-customer-create-sheet-Input-1"
              id="create-customer-name"
              value={draft.name}
              onChange={(event) => change("name", event.target.value)}
              placeholder="เช่น สมชาย ใจดี"
              aria-invalid={!!fields.name}
            />
          </CustomerField>

          <div id="customers-customer-create-sheet-div-2" data-testid="customers-customer-create-sheet-div-2" className="grid gap-4 sm:grid-cols-2">
            <CustomerField
              label="เบอร์โทร"
              htmlFor="create-customer-phone"
              hint="เก็บเฉพาะตัวเลข + - และช่องว่าง"
              error={fields.phone}
            >
              <Input data-testid="customers-customer-create-sheet-Input-2" className="customers-customer-create-sheet-Input-2"
                id="create-customer-phone"
                type="tel"
                inputMode="tel"
                value={draft.phone}
                onChange={(event) => change("phone", event.target.value)}
                placeholder="0812345678"
                aria-invalid={!!fields.phone}
              />
            </CustomerField>
            <CustomerField
              label="อีเมล"
              htmlFor="create-customer-email"
              error={fields.email}
            >
              <Input data-testid="customers-customer-create-sheet-Input-3" className="customers-customer-create-sheet-Input-3"
                id="create-customer-email"
                type="email"
                inputMode="email"
                value={draft.email}
                onChange={(event) => change("email", event.target.value)}
                placeholder="name@example.com"
                aria-invalid={!!fields.email}
              />
            </CustomerField>
            <CustomerField
              label="ชื่อโซเชียล"
              htmlFor="create-customer-social-name"
              error={fields.social_name}
            >
              <Input data-testid="customers-customer-create-sheet-Input-4" className="customers-customer-create-sheet-Input-4"
                id="create-customer-social-name"
                value={draft.socialName}
                onChange={(event) => change("socialName", event.target.value)}
                placeholder="ชื่อที่ใช้ในแชท"
                aria-invalid={!!fields.social_name}
              />
            </CustomerField>
            <CustomerField
              label="ลิงก์โซเชียล"
              htmlFor="create-customer-social-url"
              error={fields.social_url}
            >
              <Input data-testid="customers-customer-create-sheet-Input-5" className="customers-customer-create-sheet-Input-5"
                id="create-customer-social-url"
                type="url"
                value={draft.socialUrl}
                onChange={(event) => change("socialUrl", event.target.value)}
                placeholder="https://facebook.com/..."
                aria-invalid={!!fields.social_url}
              />
            </CustomerField>
            <CustomerField
              label="ช่องทางที่ขาย"
              htmlFor="create-customer-sales-channel"
              hint="ช่องทางที่คุยหรือปิดการขาย เช่น facebook, line"
              error={fields.sales_channel}
            >
              <Input data-testid="customers-customer-create-sheet-Input-6" className="customers-customer-create-sheet-Input-6"
                id="create-customer-sales-channel"
                value={draft.salesChannel}
                onChange={(event) =>
                  change("salesChannel", event.target.value)
                }
                placeholder="facebook"
                aria-invalid={!!fields.sales_channel}
              />
            </CustomerField>
            <CustomerField
              label="สถานะธง"
              htmlFor="create-customer-flag"
              error={fields.flag}
            >
              <FilterSelect
                id="create-customer-flag"
                value={draft.flag}
                onChange={(value) => change("flag", value as CustomerFlag)}
                options={customerFlagOptions}
                placeholder="ว่าง (ไม่ระบุ)"
                className="h-9 w-full"
              />
            </CustomerField>
          </div>

          <CustomerField
            label="บันทึก"
            htmlFor="create-customer-notes"
            hint="รายละเอียดที่ต้องจำ เช่น กลุ่มที่คุย หรือข้อตกลงพิเศษ"
            error={fields.notes}
          >
            <Textarea data-testid="customers-customer-create-sheet-Textarea-1" className="customers-customer-create-sheet-Textarea-1"
              id="create-customer-notes"
              rows={3}
              value={draft.notes}
              onChange={(event) => change("notes", event.target.value)}
              placeholder="คุยผ่านกลุ่มเมาส์"
              aria-invalid={!!fields.notes}
            />
          </CustomerField>

          {dimensions && (
            <div data-testid="customers-customer-create-sheet-div-1" id="customers-customer-create-sheet-div-1" className="space-y-3 border-t pt-4">
              <div data-testid="customers-customer-create-sheet-div-2" id="customers-customer-create-sheet-div-2" className="space-y-0.5">
                <p data-testid="customers-customer-create-sheet-p-1" id="customers-customer-create-sheet-p-1" className="text-sm font-medium">เงื่อนไขลูกค้า</p>
                <p data-testid="customers-customer-create-sheet-p-2" id="customers-customer-create-sheet-p-2" className="text-xs text-muted-foreground">
                  ไม่บังคับ — เลือกข้อมูลลูกค้าเบื้องต้นได้เลย (บันทึกเป็น manual)
                </p>
              </div>
              <div data-testid="customers-customer-create-sheet-div-3" id="customers-customer-create-sheet-div-3" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(
                  [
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
                  ] as const
                ).map((field) => (
                  <CustomerField
                    key={field.key}
                    label={field.label}
                    htmlFor={`create-customer-trait-${field.key}`}
                  >
                    <FilterSelect
                      id={`create-customer-trait-${field.key}`}
                      value={draft.traits[field.key]}
                      onChange={(value) => changeTrait(field.key, value)}
                      placeholder="ไม่ระบุ"
                      disabled={saving}
                      options={field.options}
                      className="h-9 w-full"
                    />
                  </CustomerField>
                ))}
              </div>
            </div>
          )}

          {metaFields.fields.length > 0 && (
            <div id="customers-customer-create-sheet-div-3" data-testid="customers-customer-create-sheet-div-3" className="space-y-3 border-t pt-4">
              <p id="customers-customer-create-sheet-p-1" data-testid="customers-customer-create-sheet-p-1" className="text-sm font-medium">ข้อมูลเพิ่มเติม</p>
              <CustomerMetaInputs
                fields={metaFields.fields}
                draft={draft.meta}
                onChange={changeMeta}
                errors={fields}
                idPrefix="create-customer-meta"
                disabled={saving}
              />
            </div>
          )}

          {metaFields.error && !metaFields.loading && (
            <Alert data-testid="customers-customer-create-sheet-Alert-1" id="customers-customer-create-sheet-Alert-1" className="customers-customer-create-sheet-Alert-1" variant="warning">
              <AlertTitle data-testid="customers-customer-create-sheet-AlertTitle-1" id="customers-customer-create-sheet-AlertTitle-1" className="customers-customer-create-sheet-AlertTitle-1">ยังโหลดฟิลด์ข้อมูลเพิ่มเติมไม่ได้</AlertTitle>
              <AlertDescription data-testid="customers-customer-create-sheet-AlertDescription-1" id="customers-customer-create-sheet-AlertDescription-1" className="customers-customer-create-sheet-AlertDescription-1">
                ฟิลด์มาจาก GET /api/v1/customers/meta-fields
                ซึ่งยังไม่ตอบสนอง บันทึกลูกค้าได้ตามปกติแล้วมาเติมภายหลัง
              </AlertDescription>
            </Alert>
          )}

          {error && (
            <Alert data-testid="customers-customer-create-sheet-Alert-2" id="customers-customer-create-sheet-Alert-2" className="customers-customer-create-sheet-Alert-2" variant="destructive">
              <AlertTitle data-testid="customers-customer-create-sheet-AlertTitle-2" id="customers-customer-create-sheet-AlertTitle-2" className="customers-customer-create-sheet-AlertTitle-2">เพิ่มลูกค้าไม่สำเร็จ</AlertTitle>
              <AlertDescription data-testid="customers-customer-create-sheet-AlertDescription-2" id="customers-customer-create-sheet-AlertDescription-2" className="customers-customer-create-sheet-AlertDescription-2">{error}</AlertDescription>
            </Alert>
          )}
      </EntitySheet>
    </>
  );
}
