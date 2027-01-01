"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  RiCheckLine,
  RiArrowDownSLine,
  RiKey2Line,
  RiErrorWarningLine,
  RiMicLine,
  RiSettings3Line,
  RiChat3Line,
  RiPlugLine,
  RiRefreshLine,
  RiDeleteBinLine,
  RiEyeLine,
  RiEyeOffLine,
  RiLoader4Line,
  RiSaveLine,
  RiSparkling2Line,
} from "@remixicon/react";

import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getAssistantSettings,
  testAssistantSettings,
  updateAssistantSettings,
  type AssistantProvider,
  type AssistantSettingsResponse,
} from "@/lib/api/assistant";
import { formatDateTime } from "@/lib/format";

type ProviderPreset = {
  id: AssistantProvider;
  label: string;
  defaultBaseUrl: string;
  defaultModel: string;
  baseUrlPlaceholder: string;
  apiKeyPlaceholder: string;
  envFallback: string;
  models: { id: string; label: string }[];
  showBaseUrl: boolean;
  showBotId: boolean;
  supportsAudio: boolean;
};

const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: "gemini",
    label: "Google Gemini",
    defaultBaseUrl: "",
    defaultModel: "gemini-3.5-flash-lite",
    baseUrlPlaceholder: "",
    apiKeyPlaceholder: "วางคีย์จาก Google AI Studio (AIza...)",
    envFallback: "GEMINI_API_KEY",
    models: [
      {
        id: "gemini-3.5-flash-lite",
        label: "gemini-3.5-flash-lite (แนะนำ · รุ่นใหม่ เร็วและประหยัด)",
      },
      {
        id: "gemini-2.5-flash",
        label: "gemini-2.5-flash (บัญชีเก่าเท่านั้น)",
      },
      {
        id: "gemini-2.5-pro",
        label: "gemini-2.5-pro (ฉลาดขึ้น · ช้ากว่าเล็กน้อย)",
      },
    ],
    showBaseUrl: false,
    showBotId: false,
    supportsAudio: true,
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "google/gemini-2.5-flash",
    baseUrlPlaceholder: "https://openrouter.ai/api/v1",
    apiKeyPlaceholder: "วาง OpenRouter API Key (sk-or-v1-...)",
    envFallback: "OPENROUTER_API_KEY",
    models: [
      { id: "google/gemini-2.5-flash", label: "google/gemini-2.5-flash" },
      { id: "deepseek/deepseek-chat", label: "deepseek/deepseek-chat" },
      { id: "openai/gpt-4o-mini", label: "openai/gpt-4o-mini" },
      {
        id: "anthropic/claude-3.5-sonnet",
        label: "anthropic/claude-3.5-sonnet",
      },
    ],
    showBaseUrl: true,
    showBotId: false,
    supportsAudio: false,
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    defaultBaseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    baseUrlPlaceholder: "https://api.deepseek.com/v1",
    apiKeyPlaceholder: "วาง DeepSeek API Key (sk-...)",
    envFallback: "DEEPSEEK_API_KEY",
    models: [
      { id: "deepseek-chat", label: "deepseek-chat (V3 · แนะนำ)" },
      { id: "deepseek-reasoner", label: "deepseek-reasoner (R1 · คิดลึก)" },
    ],
    showBaseUrl: true,
    showBotId: false,
    supportsAudio: false,
  },
  {
    id: "coze",
    label: "Coze Cloud",
    defaultBaseUrl: "https://api.coze.com",
    defaultModel: "coze-bot",
    baseUrlPlaceholder: "https://api.coze.com",
    apiKeyPlaceholder: "วาง Coze Personal Access Token (pat_...)",
    envFallback: "COZE_API_KEY",
    models: [
      { id: "coze-bot", label: "coze-bot (ใช้โมเดลที่ตั้งใน Coze Bot)" },
    ],
    showBaseUrl: true,
    showBotId: true,
    supportsAudio: false,
  },
  {
    id: "openai_compat",
    label: "OpenAI Compatible",
    defaultBaseUrl: "",
    defaultModel: "gpt-4o-mini",
    baseUrlPlaceholder: "https://api.openai.com/v1",
    apiKeyPlaceholder: "วาง API Key ของผู้ให้บริการ (sk-...)",
    envFallback: "OPENAI_API_KEY",
    models: [
      { id: "gpt-4o-mini", label: "gpt-4o-mini" },
      { id: "gpt-4o", label: "gpt-4o" },
      {
        id: "llama-3.3-70b-versatile",
        label: "llama-3.3-70b-versatile (Groq)",
      },
    ],
    showBaseUrl: true,
    showBotId: false,
    supportsAudio: false,
  },
];

function getPreset(provider: AssistantProvider): ProviderPreset {
  return PROVIDER_PRESETS.find((p) => p.id === provider) ?? PROVIDER_PRESETS[0];
}

const providerNotes: Record<AssistantProvider, string> = {
  gemini: "ข้อความและเสียง",
  openrouter: "เลือกใช้หลายโมเดล",
  deepseek: "แชตและวิเคราะห์",
  coze: "ใช้บอตที่มีอยู่",
  openai_compat: "กำหนดปลายทางเอง",
};

function valuesFor(source: AssistantSettingsResponse) {
  const preset = getPreset(source.provider);
  return {
    enabled: source.enabled,
    provider: preset.id,
    base_url: preset.showBaseUrl
      ? source.base_url || preset.defaultBaseUrl
      : "",
    bot_id: source.bot_id || "",
    model: source.model || preset.defaultModel,
    system_prompt_extra: source.system_prompt_extra || "",
  };
}
type Draft = ReturnType<typeof valuesFor>;

export function AssistantSettingsCard() {
  const [settings, setSettings] = useState<AssistantSettingsResponse | null>(
    null,
  );
  const [draft, setDraft] = useState<Draft | null>(null);
  const [key, setKey] = useState("");
  const [reveal, setReveal] = useState(false);
  const [remove, setRemove] = useState(false);
  const [custom, setCustom] = useState(false);
  const [busy, setBusy] = useState<"save" | "test" | null>(null);
  const [message, setMessage] = useState<{
    error: boolean;
    text: string;
  } | null>(null);
  const [reload, setReload] = useState(0);

  function restore(source: AssistantSettingsResponse) {
    const values = valuesFor(source);
    setSettings(source);
    setDraft(values);
    setKey("");
    setReveal(false);
    setRemove(false);
    setCustom(
      !getPreset(values.provider).models.some((m) => m.id === values.model),
    );
  }
  useEffect(() => {
    let active = true;
    getAssistantSettings()
      .then((data) => {
        if (active) restore(data);
      })
      .catch(() => {
        if (active)
          setMessage({ error: true, text: "โหลดการตั้งค่าไม่สำเร็จ" });
      });
    return () => {
      active = false;
    };
  }, [reload]);

  if (!settings || !draft)
    return (
      <Card className="space-y-4 p-5" role="status">
        {message ? (
          <div className="flex items-center justify-between gap-2 text-sm">
            {message.text}
            <Button
              variant="outline"
              onClick={() => {
                setMessage(null);
                setReload((x) => x + 1);
              }}
            >
              <RiRefreshLine />
              ลองอีกครั้ง
            </Button>
          </div>
        ) : (
          <>
            <span className="sr-only">กำลังโหลดการตั้งค่า</span>
            <Skeleton className="h-9 w-48" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-10 w-full" />
          </>
        )}
      </Card>
    );

  const original = valuesFor(settings);
  const preset = getPreset(draft.provider);
  const changedProvider = original.provider !== draft.provider;
  const destinationChanged =
    changedProvider ||
    draft.base_url.trim().replace(/\/+$/, "") !==
      original.base_url.replace(/\/+$/, "");
  const dirty =
    !!key.trim() ||
    remove ||
    Object.keys(original).some(
      (k) => draft[k as keyof Draft] !== original[k as keyof Draft],
    );
  const stored = settings.key_source === "database" && settings.has_api_key;
  const hasKey = settings.has_api_key && !destinationChanged && !remove;
  const needsNewKey = destinationChanged && stored && !key.trim() && !remove;
  const inputStyle =
    "h-11 min-w-0 w-full scroll-mb-36 rounded-lg border border-input bg-transparent px-3 text-base outline-offset-2 focus:border-ring focus:outline focus:outline-2 focus:outline-ring sm:text-sm";
  const testHint = dirty
    ? "บันทึกก่อนทดสอบ"
    : !settings.has_api_key
      ? "เพิ่ม API Key เพื่อทดสอบ"
      : null;
  const status =
    message?.text ||
    testHint ||
    (settings.updated_at
      ? "บันทึกล่าสุด " + formatDateTime(settings.updated_at)
      : "ทดสอบการเชื่อมต่อได้แล้ว");

  function change(patch: Partial<Draft>) {
    setDraft((current) => (current ? { ...current, ...patch } : current));
    setMessage(null);
  }
  function selectProvider(id: AssistantProvider) {
    if (id === preset.id) return;
    const next = getPreset(id);
    const values =
      id === original.provider
        ? original
        : {
            model: next.defaultModel,
            base_url: next.defaultBaseUrl,
            bot_id: "",
          };
    change({
      provider: id,
      model: values.model,
      base_url: values.base_url,
      bot_id: values.bot_id,
    });
    setKey("");
    setRemove(false);
    setReveal(false);
    setCustom(!next.models.some((m) => m.id === values.model));
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!draft || busy || !dirty || needsNewKey) return;
    if (
      stored &&
      (remove || key.trim()) &&
      !window.confirm(
        remove
          ? "ลบ API Key ที่บันทึกไว้หรือไม่ หากมีคีย์บนเซิร์ฟเวอร์ ระบบจะใช้คีย์นั้นแทน"
          : "แทนที่ API Key เดิมด้วยคีย์ใหม่หรือไม่",
      )
    )
      return;
    if (
      destinationChanged &&
      !key.trim() &&
      draft.base_url.trim() &&
      draft.base_url.trim() !== preset.defaultBaseUrl &&
      !window.confirm(
        "หากเซิร์ฟเวอร์มีคีย์ " +
          preset.envFallback +
          " ระบบจะใช้กับ " +
          draft.base_url.trim() +
          " ยืนยันปลายทางนี้หรือไม่",
      )
    )
      return;
    setBusy("save");
    setMessage(null);
    try {
      const saved = await updateAssistantSettings({
        ...draft,
        model: draft.model.trim() || preset.defaultModel,
        bot_id: preset.showBotId ? draft.bot_id.trim() : "",
        base_url: preset.showBaseUrl ? draft.base_url.trim() : "",
        api_key: key.trim() || undefined,
        clear_api_key: remove || undefined,
      });
      restore(saved);
      setMessage({
        error: false,
        text: saved.has_api_key
          ? "บันทึกแล้ว"
          : "บันทึกแล้ว · ยังไม่มี API Key",
      });
    } catch {
      setMessage({
        error: true,
        text: "บันทึกไม่สำเร็จ ตรวจสอบข้อมูลแล้วลองอีกครั้ง",
      });
    } finally {
      setBusy(null);
    }
  }
  async function test() {
    if (busy || testHint) return;
    setBusy("test");
    setMessage(null);
    try {
      const result = await testAssistantSettings();
      setMessage({
        error: !result.ok,
        text: result.ok
          ? "เชื่อมต่อสำเร็จ · " +
            result.model +
            (result.reply ? " · " + result.reply.slice(0, 100) : "")
          : "เชื่อมต่อไม่สำเร็จ ตรวจสอบคีย์และโมเดล",
      });
    } catch {
      setMessage({
        error: true,
        text: "เชื่อมต่อไม่สำเร็จ ตรวจสอบ API Key และโมเดล",
      });
    } finally {
      setBusy(null);
    }
  }
  return (
    <Card
      id="settings-assistant-card"
      data-testid="settings-assistant-card"
      className="min-w-0"
    >
      <form onSubmit={save} aria-busy={!!busy}>
        <fieldset disabled={!!busy} className="min-w-0">
          <header className="flex items-center justify-between gap-3 border-b p-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span className="hidden size-11 shrink-0 place-items-center rounded-xl bg-[#203626] text-[#f1dfb1] sm:grid">
                <RiSparkling2Line className="size-6" />
              </span>
              <div>
                <h2 className="text-lg font-semibold">ผู้ช่วย AI</h2>
                <p className="text-xs text-muted-foreground sm:text-sm [overflow-wrap:anywhere]">
                  {!draft.enabled
                    ? "ปิดการใช้งานแชตและเสียง"
                    : dirty
                      ? "กำลังแก้ไขการตั้งค่า"
                      : settings.has_api_key
                        ? preset.label + " · " + draft.model
                        : "เพิ่ม API Key เพื่อเริ่มใช้งาน"}
                </p>
              </div>
            </div>
            <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm font-medium">
              {draft.enabled ? "เปิดอยู่" : "ปิดอยู่"}
              <input
                id="assistant-setting-enabled"
                type="checkbox"
                role="switch"
                aria-label="เปิดใช้งานผู้ช่วย AI"
                checked={draft.enabled}
                onChange={(e) => change({ enabled: e.target.checked })}
                className="peer sr-only"
              />
              <span className="flex h-7 w-12 items-center rounded-full bg-muted-foreground/60 p-1 peer-checked:justify-end peer-checked:bg-primary peer-focus-visible:outline peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
                <span className="size-5 rounded-full bg-card" />
              </span>
            </label>
          </header>
          <div className="grid min-w-0 md:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[258px_minmax(0,1fr)]">
            <div className="border-b bg-muted/20 p-4 md:border-b-0 md:border-r">
              <h3 className="mb-2 text-sm font-semibold">ผู้ให้บริการ</h3>
              <select
                id="assistant-setting-provider"
                aria-label="ผู้ให้บริการ AI"
                value={draft.provider}
                onChange={(e) =>
                  selectProvider(e.target.value as AssistantProvider)
                }
                className={inputStyle + " md:hidden"}
              >
                {PROVIDER_PRESETS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
              <div
                className="hidden space-y-1 md:block"
                role="group"
                aria-label="ผู้ให้บริการ AI"
              >
                {PROVIDER_PRESETS.map((item) => {
                  const selected = item.id === draft.provider;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      aria-pressed={selected}
                      onClick={() => selectProvider(item.id)}
                      className="flex w-full items-center justify-between gap-1 rounded-lg border border-transparent px-3 py-2.5 text-left outline-offset-2 hover:bg-muted focus-visible:outline-ring aria-pressed:border-primary/25 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                    >
                      <span>
                        <span className="block text-sm font-semibold">
                          {item.label}
                        </span>
                        <span
                          className={
                            "block text-xs " +
                            (selected ? "opacity-80" : "text-muted-foreground")
                          }
                        >
                          {providerNotes[item.id]}
                        </span>
                      </span>
                      {selected && <RiCheckLine className="size-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="min-w-0 space-y-4 p-4 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="hidden font-semibold md:block">
                  {preset.label}
                </h3>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  {preset.supportsAudio ? (
                    <RiMicLine className="size-4" />
                  ) : (
                    <RiChat3Line className="size-4" />
                  )}
                  {preset.supportsAudio ? "แชตและเสียง" : "แชตข้อความ"}
                </span>
              </div>
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <Label
                    htmlFor="assistant-setting-apikey"
                    className="flex items-center gap-1.5"
                  >
                    <RiKey2Line className="size-4" />
                    {preset.showBotId ? "Access Token" : "API Key"}
                  </Label>
                  <span className="text-xs text-muted-foreground">
                    {remove
                      ? "รอลบเมื่อบันทึก"
                      : key
                        ? "คีย์ใหม่"
                        : hasKey
                          ? settings.api_key_masked +
                            " · " +
                            (stored ? "ฐานข้อมูล" : "เซิร์ฟเวอร์")
                          : changedProvider
                            ? "ตรวจสอบคีย์เมื่อบันทึก"
                            : "ยังไม่ได้ระบุคีย์"}
                  </span>
                </div>
                <div className="relative">
                  <Input
                    id="assistant-setting-apikey"
                    className={inputStyle + " pr-12 font-mono"}
                    type={reveal ? "text" : "password"}
                    placeholder={
                      hasKey
                        ? "เว้นว่างเพื่อใช้คีย์เดิม"
                        : preset.apiKeyPlaceholder
                    }
                    autoComplete="off"
                    spellCheck={false}
                    value={key}
                    onChange={(e) => {
                      setKey(e.target.value);
                      setRemove(false);
                      setMessage(null);
                    }}
                  />
                  <button
                    type="button"
                    aria-label={reveal ? "ซ่อน API Key" : "แสดง API Key"}
                    aria-pressed={reveal}
                    className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground hover:text-foreground"
                    onClick={() => setReveal(!reveal)}
                  >
                    {reveal ? (
                      <RiEyeOffLine className="size-4" />
                    ) : (
                      <RiEyeLine className="size-4" />
                    )}
                  </button>
                </div>
                {!hasKey && !key && !needsNewKey && !remove && (
                  <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                    หากตั้งค่า {preset.envFallback} ไว้บนเซิร์ฟเวอร์แล้ว
                    เว้นช่องนี้ว่างได้
                  </p>
                )}
                {needsNewKey && (
                  <p className="text-xs text-muted-foreground">
                    เปลี่ยนปลายทางแล้ว โปรดใส่คีย์ใหม่
                    หรือลบคีย์เดิมเพื่อใช้คีย์จากเซิร์ฟเวอร์
                  </p>
                )}
                {stored && !key && (
                  <button
                    type="button"
                    className="flex items-center gap-1 text-xs text-destructive hover:underline"
                    onClick={() => {
                      setRemove(!remove);
                      setMessage(null);
                    }}
                  >
                    <RiDeleteBinLine className="size-3.5" />
                    {remove ? "ยกเลิกการลบ" : "ลบคีย์ที่บันทึกไว้"}
                  </button>
                )}
              </div>
              {preset.showBotId ? (
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="assistant-setting-botid">Coze Bot ID</Label>
                  <Input
                    id="assistant-setting-botid"
                    className={inputStyle}
                    placeholder="ใส่ Bot ID จาก Coze"
                    value={draft.bot_id}
                    required={draft.enabled}
                    onChange={(e) => change({ bot_id: e.target.value })}
                  />
                </div>
              ) : (
                <div className="min-w-0 space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <Label htmlFor="assistant-setting-model">โมเดล</Label>
                    <button
                      type="button"
                      className="text-xs text-primary underline-offset-4 hover:underline"
                      onClick={() => {
                        setCustom(!custom);
                        if (
                          custom &&
                          !preset.models.some((m) => m.id === draft.model)
                        )
                          change({ model: preset.defaultModel });
                      }}
                    >
                      {custom ? "เลือกจากรายการ" : "พิมพ์ชื่อเอง"}
                    </button>
                  </div>
                  {custom ? (
                    <Input
                      id="assistant-setting-model"
                      value={draft.model}
                      placeholder={preset.defaultModel}
                      maxLength={120}
                      className={inputStyle}
                      onChange={(e) => change({ model: e.target.value })}
                    />
                  ) : (
                    <select
                      id="assistant-setting-model"
                      className={inputStyle}
                      value={draft.model}
                      onChange={(e) => change({ model: e.target.value })}
                    >
                      {preset.models.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
              {preset.showBaseUrl && (
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="assistant-setting-baseurl">Base URL</Label>
                  <Input
                    id="assistant-setting-baseurl"
                    required={
                      draft.enabled && draft.provider === "openai_compat"
                    }
                    type="url"
                    autoComplete="off"
                    value={draft.base_url}
                    placeholder={preset.baseUrlPlaceholder}
                    className={inputStyle}
                    onChange={(e) => change({ base_url: e.target.value })}
                  />
                </div>
              )}
              <details className="group scroll-mb-36 border-t pt-3">
                <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
                  <RiSettings3Line className="size-4" />
                  คำสั่งเพิ่มเติมสำหรับร้าน
                  <span className="ml-auto text-xs text-muted-foreground">
                    {draft.system_prompt_extra ? "ตั้งค่าแล้ว" : "ไม่บังคับ"}
                  </span>
                  <RiArrowDownSLine className="size-4 group-open:rotate-180" />
                </summary>
                <textarea
                  id="assistant-setting-prompt"
                  aria-label="คำสั่งเพิ่มเติมสำหรับร้าน"
                  value={draft.system_prompt_extra}
                  onChange={(e) =>
                    change({ system_prompt_extra: e.target.value })
                  }
                  rows={4}
                  maxLength={2000}
                  placeholder="เช่น ตอบเป็นภาษาไทย สรุปยอดขายเป็นรายวัน"
                  className="mt-3 w-full scroll-mb-36 rounded-lg border bg-transparent p-3 text-sm focus:outline-ring"
                />
                <p className="text-right text-xs tabular-nums text-muted-foreground">
                  {draft.system_prompt_extra.length}/2000
                </p>
              </details>
            </div>
          </div>
        </fieldset>
        <footer className="sticky bottom-0 z-10 flex flex-col gap-3 rounded-b-xl border-t bg-card p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div
            role="status"
            className={
              "flex min-w-0 items-center gap-1.5 break-words text-xs " +
              (message?.error ? "text-destructive" : "text-muted-foreground")
            }
          >
            {message?.error ? (
              <RiErrorWarningLine className="size-4 shrink-0" />
            ) : message ? (
              <RiCheckLine className="size-4 shrink-0" />
            ) : null}
            <span className="[overflow-wrap:anywhere]">{status}</span>
            {dirty && (
              <button
                type="button"
                disabled={!!busy}
                className="shrink-0 px-1 text-primary underline underline-offset-4"
                onClick={() => {
                  restore(settings);
                  setMessage(null);
                }}
              >
                คืนค่าเดิม
              </button>
            )}
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11 gap-1.5 px-2"
              disabled={!!busy || !!testHint}
              onClick={test}
            >
              {busy === "test" ? (
                <RiLoader4Line className="size-4 animate-spin" />
              ) : (
                <RiPlugLine className="size-4" />
              )}
              {busy === "test" ? "กำลังทดสอบ" : "ทดสอบ"}
            </Button>
            <Button
              type="submit"
              className="h-11 gap-1.5 px-2"
              disabled={!!busy || !dirty || needsNewKey}
            >
              {busy === "save" ? (
                <RiLoader4Line className="size-4 animate-spin" />
              ) : (
                <RiSaveLine className="size-4" />
              )}
              {busy === "save" ? "กำลังบันทึก" : "บันทึก"}
            </Button>
          </div>
        </footer>
      </form>
    </Card>
  );
}
