"use client";

import { useState } from "react";
import { RiCheckLine, RiSaveLine } from "@remixicon/react";

import { updateCustomer } from "@/lib/api/customers";
import type {
  Customer,
  CustomerMetaField,
  CustomerMetaInput,
  CustomerMetaValue,
  CustomerWriteInput,
} from "@/types/api";
import {
  customerErrorMessage,
  customerFieldErrors,
} from "@/components/customers/customer-errors";
import { CustomerMetaInputs } from "@/components/customers/customer-meta-inputs";
import {
  formatMetaValue,
  isUrlMetaValue,
  mergeMetaValues,
  metaDraftFromValues,
  metaValueToInput,
} from "@/components/customers/customer-meta-values";
import { LoadError } from "@/components/dashboard/load-error";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function MetaValueRows({
  fields,
  answered,
}: {
  fields: CustomerMetaField[];
  answered: CustomerMetaValue[];
}) {
  const rows =
    fields.length > 0
      ? fields.map((field) => ({
          key: field.key,
          label: field.label_th,
          dataType: field.data_type,
          value:
            answered.find((entry) => entry.key === field.key)?.value ?? null,
        }))
      : answered.map((entry) => ({
          key: entry.key,
          label: entry.label_th,
          dataType: entry.data_type,
          value: entry.value,
        }));

  if (rows.length === 0) {
    return (
      <p id="customers-customer-meta-editor-p-1" data-testid="customers-customer-meta-editor-p-1" className="text-sm text-muted-foreground">
        ยังไม่มีฟิลด์ข้อมูลเพิ่มเติมในระบบ
      </p>
    );
  }

  return (
    <dl id="customers-customer-meta-editor-dl-1" data-testid="customers-customer-meta-editor-dl-1" className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 xl:grid-cols-3">
      {rows.map((row) => (
        <div id={`customers-customer-meta-editor-div-1-${row.key}`} data-testid="customers-customer-meta-editor-div-1" key={row.key} className="min-w-0">
          <dt id={`customers-customer-meta-editor-dt-1-${row.key}`} data-testid="customers-customer-meta-editor-dt-1" className="text-xs text-muted-foreground">{row.label}</dt>
          <dd id={`customers-customer-meta-editor-dd-1-${row.key}`} data-testid="customers-customer-meta-editor-dd-1" className="break-words">
            {row.value === null || row.value === undefined ? (
              <span id={`customers-customer-meta-editor-span-1-${row.key}`} data-testid="customers-customer-meta-editor-span-1" className="text-muted-foreground">ยังไม่กรอก</span>
            ) : isUrlMetaValue(row.dataType, row.value) ? (
              <a id={`customers-customer-meta-editor-a-1-${row.key}`} data-testid="customers-customer-meta-editor-a-1"
                href={row.value}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-4"
              >
                {row.value}
              </a>
            ) : (
              formatMetaValue(row.dataType, row.value)
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function MetaForm({
  customer,
  fields,
  canEdit,
  onSaved,
}: {
  customer: Customer;
  fields: CustomerMetaField[];
  canEdit: boolean;
  onSaved: (customer: Customer) => void;
}) {
  const answered = customer.meta ?? [];
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    metaDraftFromValues(fields, answered),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const initial = metaDraftFromValues(fields, answered);
  const dirty = fields.some(
    (field) => (draft[field.key] ?? "") !== (initial[field.key] ?? ""),
  );
  const saved = savedAt !== null && customer.updated_at === savedAt;

  function change(key: string, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(null);
    setFieldErrors({});
    setSavedAt(null);
  }

  async function handleSave() {
    if (!dirty) {
      return;
    }

    const meta: Record<string, CustomerMetaInput> = {};
    const localErrors: Record<string, string> = {};

    for (const field of fields) {
      if ((draft[field.key] ?? "") === (initial[field.key] ?? "")) {
        continue;
      }
      const result = metaValueToInput(field, draft[field.key] ?? "");
      if (result.invalid) {
        localErrors[`meta.${field.key}`] =
          "ค่าที่กรอกไม่ตรงกับชนิดข้อมูลของฟิลด์นี้";
        continue;
      }
      meta[field.key] = result.value;
    }

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      setError("กรอกข้อมูลบางช่องไม่ถูกต้อง");
      return;
    }

    if (Object.keys(meta).length === 0) {
      return;
    }

    const patch: CustomerWriteInput = { meta };

    setSaving(true);
    setError(null);
    setFieldErrors({});

    try {
      const updated = await updateCustomer(customer.slug, patch);
      const merged: Customer = {
        ...updated,
        meta: updated.meta ?? mergeMetaValues(fields, answered, meta),
      };
      setDraft(metaDraftFromValues(fields, merged.meta));
      setSavedAt(updated.updated_at);
      onSaved(merged);
    } catch (err: unknown) {
      setFieldErrors(customerFieldErrors(err));
      setError(customerErrorMessage(err, "บันทึกข้อมูลเพิ่มเติมไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div id="customers-customer-meta-editor-div-2" data-testid="customers-customer-meta-editor-div-2" className="space-y-4 border-t pt-4">
      <p id="customers-customer-meta-editor-p-2" data-testid="customers-customer-meta-editor-p-2" className="text-sm font-medium">กรอกหรือแก้ไขค่า</p>

      <CustomerMetaInputs
        fields={fields}
        draft={draft}
        onChange={change}
        errors={fieldErrors}
        idPrefix="customer-meta"
        disabled={!canEdit || saving}
      />

      {error && (
        <Alert data-testid="customers-customer-meta-editor-Alert-1" id="customers-customer-meta-editor-Alert-1" className="customers-customer-meta-editor-Alert-1" variant="destructive">
          <AlertTitle data-testid="customers-customer-meta-editor-AlertTitle-1" id="customers-customer-meta-editor-AlertTitle-1" className="customers-customer-meta-editor-AlertTitle-1">บันทึกไม่สำเร็จ</AlertTitle>
          <AlertDescription data-testid="customers-customer-meta-editor-AlertDescription-1" id="customers-customer-meta-editor-AlertDescription-1" className="customers-customer-meta-editor-AlertDescription-1">{error}</AlertDescription>
        </Alert>
      )}

      {saved && (
        <Alert data-testid="customers-customer-meta-editor-Alert-2" id="customers-customer-meta-editor-Alert-2" className="customers-customer-meta-editor-Alert-2">
          <RiCheckLine data-testid="customers-customer-meta-editor-RiCheckLine-1" id="customers-customer-meta-editor-RiCheckLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="customers-customer-meta-editor-AlertTitle-2" id="customers-customer-meta-editor-AlertTitle-2" className="customers-customer-meta-editor-AlertTitle-2">บันทึกแล้ว</AlertTitle>
          <AlertDescription data-testid="customers-customer-meta-editor-AlertDescription-2" id="customers-customer-meta-editor-AlertDescription-2" className="customers-customer-meta-editor-AlertDescription-2">ข้อมูลเพิ่มเติมถูกอัปเดตเรียบร้อย</AlertDescription>
        </Alert>
      )}

      <div id="customers-customer-meta-editor-div-3" data-testid="customers-customer-meta-editor-div-3" className="flex flex-wrap items-center gap-2">
        <Button data-testid="customers-customer-meta-editor-Button-1" id="customers-customer-meta-editor-Button-1" className="customers-customer-meta-editor-Button-1"
          size="sm"
          onClick={handleSave}
          disabled={!canEdit || !dirty || saving}
        >
          <RiSaveLine data-testid="customers-customer-meta-editor-RiSaveLine-1" id="customers-customer-meta-editor-RiSaveLine-1" className={saving ? "h-4 w-4 animate-pulse" : "h-4 w-4"} />
          บันทึกข้อมูลเพิ่มเติม
        </Button>
        {!canEdit && (
          <span id="customers-customer-meta-editor-span-2" data-testid="customers-customer-meta-editor-span-2" className="text-xs text-muted-foreground">
            การแก้ไขลูกค้าเปิดให้ owner, admin และ manager เท่านั้น
          </span>
        )}
        <span id="customers-customer-meta-editor-span-3" data-testid="customers-customer-meta-editor-span-3" className="text-xs text-muted-foreground">
          เว้นว่างแล้วบันทึกเพื่อล้างค่า
        </span>
      </div>
    </div>
  );
}

export function CustomerMetaEditor({
  customer,
  fields,
  loading,
  error,
  canEdit,
  onRetry,
  onSaved,
}: {
  customer: Customer;
  fields: CustomerMetaField[];
  loading: boolean;
  error: Error | null;
  canEdit: boolean;
  onRetry: () => void;
  onSaved: (customer: Customer) => void;
}) {
  const answered = customer.meta ?? [];

  return (
    <Card data-testid="customers-customer-meta-editor-Card-1" id="customers-customer-meta-editor-Card-1" className="customers-customer-meta-editor-Card-1">
      <CardHeader data-testid="customers-customer-meta-editor-CardHeader-1" id="customers-customer-meta-editor-CardHeader-1" className="customers-customer-meta-editor-CardHeader-1">
        <div id="customers-customer-meta-editor-div-4" data-testid="customers-customer-meta-editor-div-4" className="flex flex-wrap items-center gap-2">
          <CardTitle data-testid="customers-customer-meta-editor-CardTitle-1" id="customers-customer-meta-editor-CardTitle-1" className="customers-customer-meta-editor-CardTitle-1">ข้อมูลเพิ่มเติม (meta)</CardTitle>
          {fields.length > 0 && (
            <Badge data-testid="customers-customer-meta-editor-Badge-1" id="customers-customer-meta-editor-Badge-1" className="customers-customer-meta-editor-Badge-1" variant="outline">
              กรอกแล้ว {answered.length} จาก {fields.length} ฟิลด์
            </Badge>
          )}
        </div>
        <CardDescription data-testid="customers-customer-meta-editor-CardDescription-1" id="customers-customer-meta-editor-CardDescription-1" className="customers-customer-meta-editor-CardDescription-1">
          ฟิลด์ข้อมูลเพิ่มเติมมาจากการตั้งค่าในระบบ ใช้บันทึกสิ่งที่ร้านต้องรู้
          เช่น LINE ID จังหวัด หรือวันเกิด
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="customers-customer-meta-editor-CardContent-1" id="customers-customer-meta-editor-CardContent-1" className="space-y-4">
        {error && (
          <LoadError
            error={error}
            notReadyPath="/api/v1/customers/meta-fields"
            onRetry={onRetry}
          />
        )}

        {loading && fields.length === 0 && (
          <p id="customers-customer-meta-editor-p-3" data-testid="customers-customer-meta-editor-p-3" className="text-sm text-muted-foreground">
            กำลังโหลดฟิลด์ข้อมูลเพิ่มเติม...
          </p>
        )}

        <MetaValueRows fields={fields} answered={answered} />

        {fields.length > 0 && (
          <MetaForm
            key={customer.id}
            customer={customer}
            fields={fields}
            canEdit={canEdit}
            onSaved={onSaved}
          />
        )}
      </CardContent>
    </Card>
  );
}