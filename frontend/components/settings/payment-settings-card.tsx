"use client";

import { useEffect, useState, useRef } from "react";
import {
  RiCheckLine,
  RiBankLine,
  RiQrCodeLine,
  RiSaveLine,
  RiEyeLine,
  RiCloseLine,
} from "@remixicon/react";

import { ApiError } from "@/lib/api/client";
import { getPaymentSettings, updatePaymentSettings } from "@/lib/api/payments";
import type { PaymentSettings, PaymentSettingsUpdate } from "@/types/api";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
    hint: "เบอร์มือถือ 10 หลัก หรือเลข 13 หลัก",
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
    hint: "ใส่ตัวเลข เว้นวรรค หรือขีดได้",
  },
  { key: "bank_owner", label: "ชื่อเจ้าของบัญชี" },
];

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
  const preview = useRef<HTMLDialogElement>(null);
  const [baseline, setBaseline] = useState(EMPTY_SETTINGS);
  const [attempt, setAttempt] = useState(0);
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
          setBaseline(settings);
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
  }, [attempt]);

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
    if (loading || saving || loadError || !dirty) return;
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
      setBaseline(saved);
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

  const dirty = Object.keys(EMPTY_SETTINGS).some(
    (k) =>
      values[k as keyof PaymentSettings] !==
      baseline[k as keyof PaymentSettings],
  );
  function cancel() {
    setValues(baseline);
    setFields({});
    setMessage(null);
    setError(null);
  }

  function group(
    title: string,
    Icon: typeof RiBankLine,
    items: typeof TEXT_FIELDS,
  ) {
    const changed = items.some(({ key }) => values[key] !== baseline[key]);
    const complete = items.every(({ key }) => baseline[key].trim());
    const ready = complete && !changed;
    return (
      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-lg bg-[#e3ead9] text-[#2e482b] dark:bg-[#2d392c] dark:text-[#e1ebd8]">
            <Icon aria-hidden className="size-6" />
          </span>
          <h2 className="text-lg font-semibold">{title}</h2>
          <span
            className={
              ready
                ? "inline-flex items-center gap-1 rounded-full bg-[#e3ead9] px-2.5 py-1 text-xs text-[#354e2a] dark:bg-[#2d392c] dark:text-[#d3e5c7]"
                : "rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground"
            }
          >
            {ready && <RiCheckLine aria-hidden className="size-4" />}
            {changed
              ? "ยังไม่บันทึก"
              : ready
                ? "ตั้งค่าแล้ว"
                : items.some(({ key }) => baseline[key].trim())
                  ? "ข้อมูลไม่ครบ"
                  : "ยังไม่ได้ตั้งค่า"}
          </span>
        </div>
        <div
          className={
            items.length === 2
              ? "grid gap-4 sm:grid-cols-2"
              : "grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
          }
        >
          {items.map(({ key, label, hint }) => (
            <div key={key} className="min-w-0 space-y-2">
              <Label htmlFor={"payment-" + key} className="text-sm font-medium">
                {label}
              </Label>
              <Input
                id={"payment-" + key}
                data-testid="settings-payment-settings-card-Input-1"
                className="h-11 rounded-lg bg-background/40 text-base sm:text-sm"
                value={values[key]}
                onChange={(e) => setField(key, e.target.value)}
                placeholder="ยังไม่ได้ตั้งค่า"
                list={key === "bank_name" ? "payment-banks" : undefined}
                aria-invalid={!!fields[key]}
                aria-describedby={
                  fields[key] || hint ? "help-" + key : undefined
                }
              />
              {(fields[key] || hint) && (
                <p
                  id={"help-" + key}
                  className={
                    fields[key]
                      ? "text-xs text-destructive"
                      : "text-xs leading-relaxed text-muted-foreground"
                  }
                >
                  {fields[key] || hint}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">รับชำระเงิน</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            จัดการช่องทางรับเงินของร้าน
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="gap-2"
          disabled={loading || !!loadError}
          onClick={() => preview.current?.showModal()}
        >
          <RiEyeLine className="size-4" />
          ดูตัวอย่าง
        </Button>
      </header>
      <Card
        id="settings-payment-settings-card-Card-1"
        data-testid="settings-payment-settings-card-Card-1"
        className="p-4 sm:p-6"
      >
        {loading ? (
          <div role="status" className="space-y-4">
            <span className="sr-only">กำลังโหลดการตั้งค่า</span>
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
        ) : loadError ? (
          <Alert variant="destructive">
            <AlertTitle>โหลดการตั้งค่าไม่สำเร็จ</AlertTitle>
            <AlertDescription>{loadError}</AlertDescription>
            <Button
              type="button"
              variant="outline"
              className="mt-3"
              onClick={() => {
                setLoading(true);
                setAttempt((a) => a + 1);
              }}
            >
              ลองใหม่
            </Button>
          </Alert>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmit();
            }}
          >
            <fieldset disabled={saving} className="min-w-0 space-y-5">
              {group("พร้อมเพย์", RiQrCodeLine, TEXT_FIELDS.slice(0, 2))}
              <div className="border-t pt-5">
                {group("บัญชีธนาคาร", RiBankLine, TEXT_FIELDS.slice(2))}
              </div>
              <datalist id="payment-banks">
                {[
                  "กสิกรไทย",
                  "ไทยพาณิชย์",
                  "กรุงเทพ",
                  "กรุงไทย",
                  "กรุงศรีอยุธยา",
                  "ทหารไทยธนชาต",
                  "ออมสิน",
                ].map((bank) => (
                  <option key={bank} value={bank} />
                ))}
              </datalist>
              <div className="space-y-2">
                <Label htmlFor="payment-note">หมายเหตุ</Label>
                <Textarea
                  id="payment-note"
                  className="min-h-20 rounded-lg bg-background/40 text-base sm:text-sm"
                  placeholder="เพิ่มข้อความถึงลูกค้า"
                  value={values.note}
                  onChange={(e) => setField("note", e.target.value)}
                  aria-invalid={!!fields.note}
                />
                {fields.note && (
                  <p className="text-xs text-destructive">{fields.note}</p>
                )}
              </div>
              {error && (
                <Alert variant="destructive">
                  <AlertTitle>บันทึกการตั้งค่าไม่สำเร็จ</AlertTitle>
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              {message && (
                <p role="status" className="flex items-center gap-2 text-sm">
                  <RiCheckLine className="size-4" />
                  {message}
                </p>
              )}
              <footer className="flex flex-wrap items-center justify-end gap-2 border-t pt-5">
                <p className="mr-auto w-full text-xs text-muted-foreground md:w-auto">
                  ช่องที่ว่างจะใช้ค่าเริ่มต้นของระบบ
                </p>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!dirty || saving}
                  onClick={cancel}
                >
                  ยกเลิก
                </Button>
                <Button
                  id="settings-payment-settings-card-Button-1"
                  data-testid="settings-payment-settings-card-Button-1"
                  type="submit"
                  disabled={!dirty || saving}
                  className="gap-2 bg-[#1f3123] px-3 text-[#f0e3c2] hover:bg-[#304932] disabled:opacity-80 dark:bg-[#33482e]"
                >
                  <RiSaveLine className="size-4" />
                  {saving ? "กำลังบันทึก…" : "บันทึกการตั้งค่า"}
                </Button>
              </footer>
            </fieldset>
          </form>
        )}
      </Card>
      <dialog
        ref={preview}
        aria-labelledby="payment-preview-title"
        className="m-auto max-h-[85dvh] w-[min(92vw,28rem)] overflow-auto rounded-2xl border bg-card p-5 text-foreground shadow-xl backdrop:bg-black/50"
      >
        <div className="flex items-center justify-between">
          <h2 id="payment-preview-title" className="text-lg font-semibold">
            ตัวอย่างข้อมูลรับเงิน
          </h2>
          <Button
            aria-label="ปิด"
            variant="ghost"
            size="icon"
            onClick={() => preview.current?.close()}
          >
            <RiCloseLine className="size-5" />
          </Button>
        </div>
        <p className="mb-4 text-sm text-muted-foreground">
          {dirty ? "แสดงค่าที่ยังไม่ได้บันทึก" : "ข้อมูลปัจจุบันของร้าน"}
        </p>
        <dl className="divide-y">
          {[...TEXT_FIELDS, { key: "note" as const, label: "หมายเหตุ" }].map(
            ({ key, label }) => (
              <div
                className="flex justify-between gap-4 py-3 text-sm"
                key={key}
              >
                <dt className="shrink-0 text-muted-foreground">{label}</dt>
                <dd className="whitespace-pre-wrap text-right [overflow-wrap:anywhere]">
                  {values[key].trim() || "—"}
                </dd>
              </div>
            ),
          )}
        </dl>
      </dialog>
    </>
  );
}
