"use client";

import { useState } from "react";
import { RiCheckLine, RiSaveLine } from "@remixicon/react";

import { updateCustomer } from "@/lib/api/customers";
import type { Customer, CustomerFlag, CustomerWriteInput } from "@/types/api";
import { CustomerField } from "@/components/customers/customer-field";
import {
  customerErrorMessage,
  customerFieldErrors,
} from "@/components/customers/customer-errors";
import { customerFlagOptions } from "@/components/customers/customer-flag";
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
};

function draftFromCustomer(customer: Customer): Draft {
  return {
    name: customer.name,
    phone: customer.phone ?? "",
    email: customer.email ?? "",
    socialName: customer.social_name ?? "",
    socialUrl: customer.social_url ?? "",
    salesChannel: customer.sales_channel ?? "",
    notes: customer.notes ?? "",
    flag: customer.flag,
  };
}

function textOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export function CustomerEditForm({
  customer,
  canEdit,
  onSaved,
}: {
  customer: Customer;
  canEdit: boolean;
  onSaved: (customer: Customer) => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => draftFromCustomer(customer));
  const [initial, setInitial] = useState<Draft>(() => draftFromCustomer(customer));
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const valid = draft.name.trim() !== "";
  const dirty =
    draft.name !== initial.name ||
    draft.phone !== initial.phone ||
    draft.email !== initial.email ||
    draft.socialName !== initial.socialName ||
    draft.socialUrl !== initial.socialUrl ||
    draft.salesChannel !== initial.salesChannel ||
    draft.notes !== initial.notes ||
    draft.flag !== initial.flag;

  const saved = savedAt !== null && customer.updated_at === savedAt;

  function change<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(null);
    setFields({});
    setSavedAt(null);
  }

  async function handleSave() {
    if (!valid || !dirty) {
      return;
    }

    const patch: CustomerWriteInput = {};

    if (draft.name !== initial.name) {
      patch.name = draft.name.trim();
    }
    if (draft.phone !== initial.phone) {
      patch.phone = textOrNull(draft.phone);
    }
    if (draft.email !== initial.email) {
      patch.email = textOrNull(draft.email);
    }
    if (draft.socialName !== initial.socialName) {
      patch.social_name = textOrNull(draft.socialName);
    }
    if (draft.socialUrl !== initial.socialUrl) {
      patch.social_url = textOrNull(draft.socialUrl);
    }
    if (draft.salesChannel !== initial.salesChannel) {
      patch.sales_channel = textOrNull(draft.salesChannel);
    }
    if (draft.notes !== initial.notes) {
      patch.notes = textOrNull(draft.notes);
    }
    if (draft.flag !== initial.flag) {
      patch.flag = draft.flag;
    }

    if (Object.keys(patch).length === 0) {
      return;
    }

    setSaving(true);
    setError(null);
    setFields({});

    try {
      const updated = await updateCustomer(customer.slug, patch);
      const next: Draft = {
        ...draftFromCustomer(updated),
        salesChannel: draft.salesChannel.trim(),
      };
      setDraft(next);
      setInitial(next);
      setSavedAt(updated.updated_at);
      onSaved(updated);
    } catch (err: unknown) {
      setFields(customerFieldErrors(err));
      setError(customerErrorMessage(err, "บันทึกข้อมูลลูกค้าไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card data-testid="customers-customer-edit-form-Card-1" id="customers-customer-edit-form-Card-1" className="customers-customer-edit-form-Card-1">
      <CardHeader data-testid="customers-customer-edit-form-CardHeader-1" id="customers-customer-edit-form-CardHeader-1" className="customers-customer-edit-form-CardHeader-1">
        <CardTitle data-testid="customers-customer-edit-form-CardTitle-1" id="customers-customer-edit-form-CardTitle-1" className="customers-customer-edit-form-CardTitle-1">ข้อมูลลูกค้า</CardTitle>
        <CardDescription data-testid="customers-customer-edit-form-CardDescription-1" id="customers-customer-edit-form-CardDescription-1" className="customers-customer-edit-form-CardDescription-1">
          แก้ข้อมูลติดต่อและสถานะธงของลูกค้า ระบบส่งเฉพาะช่องที่เปลี่ยน
          และเว้นว่างเพื่อล้างค่า การแก้ไขถูกบันทึกใน audit log
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="customers-customer-edit-form-CardContent-1" id="customers-customer-edit-form-CardContent-1" className="space-y-4">
        <div id="customers-customer-edit-form-div-1" data-testid="customers-customer-edit-form-div-1" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <CustomerField
            label="ชื่อลูกค้า"
            htmlFor="edit-customer-name"
            error={fields.name}
          >
            <Input data-testid="customers-customer-edit-form-Input-1" className="customers-customer-edit-form-Input-1"
              id="edit-customer-name"
              value={draft.name}
              onChange={(event) => change("name", event.target.value)}
              disabled={!canEdit || saving}
              aria-invalid={!!fields.name}
            />
          </CustomerField>

          <CustomerField
            label="เบอร์โทร"
            htmlFor="edit-customer-phone"
            hint="เว้นว่างเพื่อล้างค่า"
            error={fields.phone}
          >
            <Input data-testid="customers-customer-edit-form-Input-2" className="customers-customer-edit-form-Input-2"
              id="edit-customer-phone"
              type="tel"
              inputMode="tel"
              value={draft.phone}
              onChange={(event) => change("phone", event.target.value)}
              disabled={!canEdit || saving}
              aria-invalid={!!fields.phone}
            />
          </CustomerField>

          <CustomerField
            label="อีเมล"
            htmlFor="edit-customer-email"
            hint="เว้นว่างเพื่อล้างค่า"
            error={fields.email}
          >
            <Input data-testid="customers-customer-edit-form-Input-3" className="customers-customer-edit-form-Input-3"
              id="edit-customer-email"
              type="email"
              inputMode="email"
              value={draft.email}
              onChange={(event) => change("email", event.target.value)}
              disabled={!canEdit || saving}
              aria-invalid={!!fields.email}
            />
          </CustomerField>

          <CustomerField
            label="ชื่อโซเชียล"
            htmlFor="edit-customer-social-name"
            error={fields.social_name}
          >
            <Input data-testid="customers-customer-edit-form-Input-4" className="customers-customer-edit-form-Input-4"
              id="edit-customer-social-name"
              value={draft.socialName}
              onChange={(event) => change("socialName", event.target.value)}
              disabled={!canEdit || saving}
              aria-invalid={!!fields.social_name}
            />
          </CustomerField>

          <CustomerField
            label="ลิงก์โซเชียล"
            htmlFor="edit-customer-social-url"
            error={fields.social_url}
          >
            <Input data-testid="customers-customer-edit-form-Input-5" className="customers-customer-edit-form-Input-5"
              id="edit-customer-social-url"
              type="url"
              value={draft.socialUrl}
              onChange={(event) => change("socialUrl", event.target.value)}
              disabled={!canEdit || saving}
              aria-invalid={!!fields.social_url}
            />
          </CustomerField>

          <CustomerField
            label="ช่องทางที่ขาย"
            htmlFor="edit-customer-sales-channel"
            hint="เช่น facebook, line — ระบบบันทึกค่านี้แต่ยังไม่ส่งกลับมาแสดง"
            error={fields.sales_channel}
          >
            <Input data-testid="customers-customer-edit-form-Input-6" className="customers-customer-edit-form-Input-6"
              id="edit-customer-sales-channel"
              value={draft.salesChannel}
              onChange={(event) => change("salesChannel", event.target.value)}
              disabled={!canEdit || saving}
              aria-invalid={!!fields.sales_channel}
            />
          </CustomerField>

          <CustomerField
            label="สถานะธง"
            htmlFor="edit-customer-flag"
            hint="ธงใช้เตือนตอนคุยหรือปิดการขาย"
            error={fields.flag}
          >
            <FilterSelect
              id="edit-customer-flag"
              value={draft.flag}
              onChange={(value) => change("flag", value as CustomerFlag)}
              options={customerFlagOptions}
              placeholder="ว่าง (ไม่ระบุ)"
              disabled={!canEdit || saving}
              className="h-9 w-full"
            />
          </CustomerField>

          <CustomerField
            label="บันทึก"
            htmlFor="edit-customer-notes"
            className="space-y-1.5 sm:col-span-2"
            error={fields.notes}
          >
            <Textarea data-testid="customers-customer-edit-form-Textarea-1" className="customers-customer-edit-form-Textarea-1"
              id="edit-customer-notes"
              rows={2}
              value={draft.notes}
              onChange={(event) => change("notes", event.target.value)}
              disabled={!canEdit || saving}
              aria-invalid={!!fields.notes}
            />
          </CustomerField>
        </div>

        {error && (
          <Alert data-testid="customers-customer-edit-form-Alert-1" id="customers-customer-edit-form-Alert-1" className="customers-customer-edit-form-Alert-1" variant="destructive">
            <AlertTitle data-testid="customers-customer-edit-form-AlertTitle-1" id="customers-customer-edit-form-AlertTitle-1" className="customers-customer-edit-form-AlertTitle-1">บันทึกไม่สำเร็จ</AlertTitle>
            <AlertDescription data-testid="customers-customer-edit-form-AlertDescription-1" id="customers-customer-edit-form-AlertDescription-1" className="customers-customer-edit-form-AlertDescription-1">{error}</AlertDescription>
          </Alert>
        )}

        {saved && (
          <Alert data-testid="customers-customer-edit-form-Alert-2" id="customers-customer-edit-form-Alert-2" className="customers-customer-edit-form-Alert-2">
            <RiCheckLine data-testid="customers-customer-edit-form-RiCheckLine-1" id="customers-customer-edit-form-RiCheckLine-1" className="h-4 w-4" />
            <AlertTitle data-testid="customers-customer-edit-form-AlertTitle-2" id="customers-customer-edit-form-AlertTitle-2" className="customers-customer-edit-form-AlertTitle-2">บันทึกแล้ว</AlertTitle>
            <AlertDescription data-testid="customers-customer-edit-form-AlertDescription-2" id="customers-customer-edit-form-AlertDescription-2" className="customers-customer-edit-form-AlertDescription-2">ข้อมูลลูกค้าถูกอัปเดตเรียบร้อย</AlertDescription>
          </Alert>
        )}

        <div id="customers-customer-edit-form-div-2" data-testid="customers-customer-edit-form-div-2" className="flex flex-wrap items-center gap-2">
          <Button data-testid="customers-customer-edit-form-Button-1" id="customers-customer-edit-form-Button-1" className="customers-customer-edit-form-Button-1"
            size="sm"
            onClick={handleSave}
            disabled={!canEdit || !dirty || !valid || saving}
          >
            <RiSaveLine data-testid="customers-customer-edit-form-RiSaveLine-1" id="customers-customer-edit-form-RiSaveLine-1" className={saving ? "h-4 w-4 animate-pulse" : "h-4 w-4"} />
            บันทึกข้อมูล
          </Button>
          {!canEdit && (
            <span id="customers-customer-edit-form-span-1" data-testid="customers-customer-edit-form-span-1" className="text-xs text-muted-foreground">
              การแก้ไขลูกค้าเปิดให้ owner, admin และ manager เท่านั้น
            </span>
          )}
          {canEdit && dirty && !valid && (
            <span id="customers-customer-edit-form-span-2" data-testid="customers-customer-edit-form-span-2" className="text-xs text-destructive">
              ต้องมีชื่อลูกค้า
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}