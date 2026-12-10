"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { createCustomer } from "@/lib/api/customers";
import { useCustomerMetaFields } from "@/hooks/use-customer-meta-fields";
import type {
  Customer,
  CustomerCreateInput,
  CustomerFlag,
  CustomerMetaInput,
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
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";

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
};

export function CustomerCreateSheet({
  disabled,
  onCreated,
}: {
  disabled?: boolean;
  onCreated: (customer: Customer) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const metaFields = useCustomerMetaFields(open && !disabled);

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
      const customer = await createCustomer(input);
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
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>
        <Button
          size="sm"
          disabled={disabled}
          title={
            disabled
              ? "การเพิ่มลูกค้าเปิดให้ owner, admin และ manager เท่านั้น"
              : undefined
          }
        >
          <Plus className="h-4 w-4" />
          เพิ่มลูกค้า
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        className="flex w-full flex-col sm:max-w-xl"
      >
        <SheetHeader>
          <SheetTitle>เพิ่มลูกค้า</SheetTitle>
          <SheetDescription>
            ชื่อลูกค้าเป็นข้อมูลบังคับ ช่องอื่นเว้นว่างได้
            ข้อมูลนี้ใช้ภายในร้านเท่านั้น ลูกค้าไม่ต้องมีบัญชีหรือเข้าสู่ระบบ
          </SheetDescription>
        </SheetHeader>

        <div data-testid="customers-customer-create-sheet-div-1" className="flex-1 space-y-4 overflow-y-auto py-4">
          <CustomerField
            label="ชื่อลูกค้า"
            htmlFor="create-customer-name"
            error={fields.name}
          >
            <Input
              id="create-customer-name"
              value={draft.name}
              onChange={(event) => change("name", event.target.value)}
              placeholder="เช่น สมชาย ใจดี"
              aria-invalid={!!fields.name}
            />
          </CustomerField>

          <div data-testid="customers-customer-create-sheet-div-2" className="grid gap-4 sm:grid-cols-2">
            <CustomerField
              label="เบอร์โทร"
              htmlFor="create-customer-phone"
              hint="เก็บเฉพาะตัวเลข + - และช่องว่าง"
              error={fields.phone}
            >
              <Input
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
              <Input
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
              <Input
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
              <Input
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
              <Input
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
            <Textarea
              id="create-customer-notes"
              rows={3}
              value={draft.notes}
              onChange={(event) => change("notes", event.target.value)}
              placeholder="คุยผ่านกลุ่มเมาส์"
              aria-invalid={!!fields.notes}
            />
          </CustomerField>

          {metaFields.fields.length > 0 && (
            <div data-testid="customers-customer-create-sheet-div-3" className="space-y-3 border-t pt-4">
              <p data-testid="customers-customer-create-sheet-p-1" className="text-sm font-medium">ข้อมูลเพิ่มเติม</p>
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
            <Alert variant="warning">
              <AlertTitle>ยังโหลดฟิลด์ข้อมูลเพิ่มเติมไม่ได้</AlertTitle>
              <AlertDescription>
                ฟิลด์มาจาก GET /api/v1/customers/meta-fields
                ซึ่งยังไม่ตอบสนอง บันทึกลูกค้าได้ตามปกติแล้วมาเติมภายหลัง
              </AlertDescription>
            </Alert>
          )}

          {error && (
            <Alert variant="destructive">
              <AlertTitle>เพิ่มลูกค้าไม่สำเร็จ</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>

        <SheetFooter className="gap-2">
          <SheetClose asChild>
            <Button variant="outline">ยกเลิก</Button>
          </SheetClose>
          <Button onClick={handleSubmit} disabled={!valid || saving}>
            {saving ? "กำลังบันทึก..." : "บันทึกลูกค้า"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}