"use client";

import { useEffect, useState } from "react";
import { RiCheckLine, RiBankCardLine } from "@remixicon/react";

import { ApiError } from "@/lib/api/client";
import {
  getPaymentSettings,
  updatePaymentSettings,
} from "@/lib/api/payments";
import type { PaymentSettings, PaymentSettingsUpdate } from "@/types/api";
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
import { Textarea } from "@/components/ui/textarea";

const EMPTY_SETTINGS: PaymentSettings = {
  promptpay_id: "",
  promptpay_name: "",
  bank_name: "",
  bank_account: "",
  bank_owner: "",
  note: "",
};

type TextFieldKey =
  | "promptpay_id"
  | "promptpay_name"
  | "bank_name"
  | "bank_account"
  | "bank_owner";

const TEXT_FIELDS: {
  key: TextFieldKey;
  label: string;
  hint?: string;
}[] = [
  {
    key: "promptpay_id",
    label: "PromptPay ID",
    hint: "เบอร์มือถือ 10 หลัก หรือเลข 13 หลัก ใส่ขีดหรือเว้นวรรคได้ ระบบจะตัดให้",
  },
  {
    key: "promptpay_name",
    label: "ชื่อบัญชี PromptPay",
    hint: "ชื่อที่ผู้ซื้อจะเห็นตอนสแกนจ่าย",
  },
  { key: "bank_name", label: "ธนาคาร" },
  {
    key: "bank_account",
    label: "เลขบัญชีธนาคาร",
    hint: "ไม่เกิน 40 ตัวอักษร ใช้ได้เฉพาะตัวเลข ช่องว่าง และ -",
  },
  { key: "bank_owner", label: "ชื่อเจ้าของบัญชี" },
];

// The API returns the effective value for each field, so a field that is still
// empty has no stored value and no environment fallback: label it instead of
// leaving the input blank with no explanation.
function isEmpty(value: string): boolean {
  return value.trim() === "";
}

// The API reports format problems per key. Keep the Thai copy here so the form
// does not surface the server's English validator text.
function fieldErrorText(key: string, fallback: string): string {
  switch (key) {
    case "promptpay_id":
      return "ต้องเป็นเบอร์มือถือ 10 หลักที่ขึ้นต้นด้วย 0 หรือเลข 13 หลัก";
    case "bank_account":
      return "ยาวไม่เกิน 40 ตัวอักษร และใช้ได้เฉพาะตัวเลข ช่องว่าง และ -";
    default:
      return fallback;
  }
}

export function PaymentSettingsCard() {
  const [values, setValues] = useState<PaymentSettings>(EMPTY_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    getPaymentSettings(controller.signal)
      .then((settings) => {
        if (active) {
          setValues(settings);
          setLoadError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setLoadError(
            err instanceof Error ? err.message : "โหลดการตั้งค่าการรับเงินไม่สำเร็จ",
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  function setField(key: keyof PaymentSettings, value: string) {
    setValues((previous) => ({ ...previous, [key]: value }));
    setFields((previous) => {
      if (!previous[key]) {
        return previous;
      }
      const next = { ...previous };
      delete next[key];
      return next;
    });
    setError(null);
    setMessage(null);
  }

  async function handleSubmit() {
    setSaving(true);
    setError(null);
    setFields({});
    setMessage(null);

    const input: PaymentSettingsUpdate = {
      promptpay_id: values.promptpay_id.trim(),
      promptpay_name: values.promptpay_name.trim(),
      bank_name: values.bank_name.trim(),
      bank_account: values.bank_account.trim(),
      bank_owner: values.bank_owner.trim(),
      note: values.note.trim(),
    };

    try {
      const saved = await updatePaymentSettings(input);
      setValues(saved);
      setMessage("บันทึกการตั้งค่าการรับเงินแล้ว");
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        const problems: Record<string, string> = {};
        for (const [key, text] of Object.entries(err.fields ?? {})) {
          problems[key] = fieldErrorText(key, text);
        }
        setFields(problems);
        setError(
          err.code === "invalid_field"
            ? "ข้อมูลบางช่องไม่ถูกต้อง ดูข้อความใต้ช่องที่ระบุ"
            : err.message,
        );
      } else {
        setError(err instanceof Error ? err.message : "บันทึกการตั้งค่าไม่สำเร็จ");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card data-testid="settings-payment-settings-card-Card-1" id="settings-payment-settings-card-Card-1" className="settings-payment-settings-card-Card-1">
      <CardHeader data-testid="settings-payment-settings-card-CardHeader-1" id="settings-payment-settings-card-CardHeader-1" className="settings-payment-settings-card-CardHeader-1">
        <CardTitle data-testid="settings-payment-settings-card-CardTitle-1" id="settings-payment-settings-card-CardTitle-1" className="flex items-center gap-2">
          <RiBankCardLine data-testid="settings-payment-settings-card-RiBankCardLine-1" id="settings-payment-settings-card-RiBankCardLine-1" className="h-4 w-4" />
          การรับเงิน
        </CardTitle>
        <CardDescription data-testid="settings-payment-settings-card-CardDescription-1" id="settings-payment-settings-card-CardDescription-1" className="settings-payment-settings-card-CardDescription-1">
          ตั้งค่า PromptPay และบัญชีธนาคารที่ใช้แสดงในหน้าชำระเงินของร้าน
          ช่องที่ว่างจะใช้ค่าจาก environment ของเซิร์ฟเวอร์ถ้ามี
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="settings-payment-settings-card-CardContent-1" id="settings-payment-settings-card-CardContent-1" className="space-y-4">
        {loading ? (
          <p id="settings-payment-settings-card-p-1" data-testid="settings-payment-settings-card-p-1" className="text-sm text-muted-foreground">กำลังโหลดการตั้งค่า...</p>
        ) : (
          <>
            {loadError && (
              <Alert data-testid="settings-payment-settings-card-Alert-1" id="settings-payment-settings-card-Alert-1" className="settings-payment-settings-card-Alert-1" variant="destructive">
                <AlertTitle data-testid="settings-payment-settings-card-AlertTitle-1" id="settings-payment-settings-card-AlertTitle-1" className="settings-payment-settings-card-AlertTitle-1">โหลดการตั้งค่าไม่สำเร็จ</AlertTitle>
                <AlertDescription data-testid="settings-payment-settings-card-AlertDescription-1" id="settings-payment-settings-card-AlertDescription-1" className="settings-payment-settings-card-AlertDescription-1">{loadError}</AlertDescription>
              </Alert>
            )}

            <div id="settings-payment-settings-card-div-1" data-testid="settings-payment-settings-card-div-1" className="grid gap-4 sm:grid-cols-2">
              {TEXT_FIELDS.map((field) => (
                <div id={`settings-payment-settings-card-div-2-${field.key}`} data-testid="settings-payment-settings-card-div-2" key={field.key} className="space-y-1.5">
                  <Label data-testid="settings-payment-settings-card-Label-1" id={`settings-payment-settings-card-Label-1-${field.key}`} className="settings-payment-settings-card-Label-1" htmlFor={`payment-${field.key}`}>{field.label}</Label>
                  <Input data-testid="settings-payment-settings-card-Input-1" className="settings-payment-settings-card-Input-1"
                    id={`payment-${field.key}`}
                    value={values[field.key]}
                    onChange={(event) => setField(field.key, event.target.value)}
                    placeholder="ยังไม่ได้ตั้งค่า"
                    disabled={saving}
                    aria-invalid={!!fields[field.key]}
                  />
                  {fields[field.key] ? (
                    <p id={`settings-payment-settings-card-p-2-${field.key}`} data-testid="settings-payment-settings-card-p-2" className="text-xs text-destructive">{fields[field.key]}</p>
                  ) : (
                    isEmpty(values[field.key]) && (
                      <p id={`settings-payment-settings-card-p-3-${field.key}`} data-testid="settings-payment-settings-card-p-3" className="text-xs text-muted-foreground">ยังไม่ได้ตั้งค่า</p>
                    )
                  )}
                  {field.hint && (
                    <p id={`settings-payment-settings-card-p-4-${field.key}`} data-testid="settings-payment-settings-card-p-4" className="text-xs text-muted-foreground">{field.hint}</p>
                  )}
                </div>
              ))}

              <div id="settings-payment-settings-card-div-3" data-testid="settings-payment-settings-card-div-3" className="space-y-1.5 sm:col-span-2">
                <Label data-testid="settings-payment-settings-card-Label-2" id="settings-payment-settings-card-Label-2" className="settings-payment-settings-card-Label-2" htmlFor="payment-note">หมายเหตุ</Label>
                <Textarea data-testid="settings-payment-settings-card-Textarea-1" className="settings-payment-settings-card-Textarea-1"
                  id="payment-note"
                  value={values.note}
                  onChange={(event) => setField("note", event.target.value)}
                  placeholder="ยังไม่ได้ตั้งค่า"
                  disabled={saving}
                  aria-invalid={!!fields.note}
                />
                {fields.note ? (
                  <p id="settings-payment-settings-card-p-5" data-testid="settings-payment-settings-card-p-5" className="text-xs text-destructive">{fields.note}</p>
                ) : (
                  isEmpty(values.note) && (
                    <p id="settings-payment-settings-card-p-6" data-testid="settings-payment-settings-card-p-6" className="text-xs text-muted-foreground">ยังไม่ได้ตั้งค่า</p>
                  )
                )}
              </div>
            </div>

            {error && (
              <Alert data-testid="settings-payment-settings-card-Alert-2" id="settings-payment-settings-card-Alert-2" className="settings-payment-settings-card-Alert-2" variant="destructive">
                <AlertTitle data-testid="settings-payment-settings-card-AlertTitle-2" id="settings-payment-settings-card-AlertTitle-2" className="settings-payment-settings-card-AlertTitle-2">บันทึกการตั้งค่าไม่สำเร็จ</AlertTitle>
                <AlertDescription data-testid="settings-payment-settings-card-AlertDescription-2" id="settings-payment-settings-card-AlertDescription-2" className="settings-payment-settings-card-AlertDescription-2">{error}</AlertDescription>
              </Alert>
            )}

            {message && (
              <Alert data-testid="settings-payment-settings-card-Alert-3" id="settings-payment-settings-card-Alert-3" className="settings-payment-settings-card-Alert-3">
                <RiCheckLine data-testid="settings-payment-settings-card-RiCheckLine-1" id="settings-payment-settings-card-RiCheckLine-1" className="h-4 w-4" />
                <AlertTitle data-testid="settings-payment-settings-card-AlertTitle-3" id="settings-payment-settings-card-AlertTitle-3" className="settings-payment-settings-card-AlertTitle-3">บันทึกแล้ว</AlertTitle>
                <AlertDescription data-testid="settings-payment-settings-card-AlertDescription-3" id="settings-payment-settings-card-AlertDescription-3" className="settings-payment-settings-card-AlertDescription-3">{message}</AlertDescription>
              </Alert>
            )}

            <div id="settings-payment-settings-card-div-4" data-testid="settings-payment-settings-card-div-4" className="flex flex-wrap items-center gap-2">
              <Button data-testid="settings-payment-settings-card-Button-1" id="settings-payment-settings-card-Button-1" className="settings-payment-settings-card-Button-1" size="sm" onClick={handleSubmit} disabled={saving || loading}>
                {saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่าการรับเงิน"}
              </Button>
              <span id="settings-payment-settings-card-span-1" data-testid="settings-payment-settings-card-span-1" className="text-xs text-muted-foreground">
                แก้ไขได้เฉพาะ owner และ admin
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}