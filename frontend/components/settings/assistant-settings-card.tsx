"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  RiCheckLine,
  RiDeleteBinLine,
  RiEyeLine,
  RiEyeOffLine,
  RiLoader4Line,
  RiSaveLine,
  RiSparkling2Line,
} from "@remixicon/react";

import { Badge } from "@/components/ui/badge";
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
  description: string;
  defaultBaseUrl: string;
  defaultModel: string;
  baseUrlPlaceholder: string;
  apiKeyPlaceholder: string;
  apiKeyHelp: string;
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
    description: "รองรับ Function Calling + เสียงจากไมโครโฟน มี Free Tier",
    defaultBaseUrl: "",
    defaultModel: "gemini-2.5-flash",
    baseUrlPlaceholder: "",
    apiKeyPlaceholder: "วางคีย์จาก Google AI Studio (AIza...)",
    apiKeyHelp: "ขอคีย์ฟรีได้ที่ Google AI Studio (มี Free Tier รองรับ ~40 ออเดอร์/เดือนสบายๆ)",
    envFallback: "GEMINI_API_KEY",
    models: [
      { id: "gemini-2.5-flash", label: "gemini-2.5-flash (แนะนำ · เร็วและประหยัด)" },
      { id: "gemini-2.5-pro", label: "gemini-2.5-pro (ฉลาดขึ้น · ช้ากว่าเล็กน้อย)" },
      { id: "gemini-2.0-flash", label: "gemini-2.0-flash (รุ่นก่อนหน้า)" },
    ],
    showBaseUrl: false,
    showBotId: false,
    supportsAudio: true,
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    description: "เชื่อมได้หลายร้อยโมเดลผ่าน API เดียว รองรับ Function Calling ครบ 6 tools",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "google/gemini-2.5-flash",
    baseUrlPlaceholder: "https://openrouter.ai/api/v1",
    apiKeyPlaceholder: "วาง OpenRouter API Key (sk-or-v1-...)",
    apiKeyHelp: "สร้างคีย์ได้ที่ openrouter.ai/keys (พิมพ์ชื่อโมเดลเองหรือเลือกจาก preset ด้านล่างได้)",
    envFallback: "OPENROUTER_API_KEY",
    models: [
      { id: "google/gemini-2.5-flash", label: "google/gemini-2.5-flash" },
      { id: "deepseek/deepseek-chat", label: "deepseek/deepseek-chat" },
      { id: "openai/gpt-4o-mini", label: "openai/gpt-4o-mini" },
      { id: "anthropic/claude-3.5-sonnet", label: "anthropic/claude-3.5-sonnet" },
    ],
    showBaseUrl: true,
    showBotId: false,
    supportsAudio: false,
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    description: "ราคาประหยัด ตอบภาษาไทยดี รองรับ Function Calling ครบ 6 tools",
    defaultBaseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    baseUrlPlaceholder: "https://api.deepseek.com/v1",
    apiKeyPlaceholder: "วาง DeepSeek API Key (sk-...)",
    apiKeyHelp: "สร้างคีย์ได้ที่ platform.deepseek.com/api_keys",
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
    description: "เรียกใช้ Bot ที่สร้างไว้บน Coze Cloud ผ่าน API v3",
    defaultBaseUrl: "https://api.coze.com",
    defaultModel: "coze-bot",
    baseUrlPlaceholder: "https://api.coze.com",
    apiKeyPlaceholder: "วาง Coze Personal Access Token (pat_...)",
    apiKeyHelp: "สร้าง PAT และคัดลอก Bot ID จากหน้า Coze (ถ้าใช้ Coze จีนเปลี่ยน Base URL เป็น https://api.coze.cn)",
    envFallback: "COZE_API_KEY",
    models: [{ id: "coze-bot", label: "coze-bot (ใช้โมเดลที่ตั้งใน Coze Bot)" }],
    showBaseUrl: true,
    showBotId: true,
    supportsAudio: false,
  },
  {
    id: "openai_compat",
    label: "Custom OpenAI-Compatible",
    description: "ใช้ได้กับ OpenAI, Groq, Together, Ollama หรือ endpoint ที่รองรับ /chat/completions",
    defaultBaseUrl: "",
    defaultModel: "gpt-4o-mini",
    baseUrlPlaceholder: "https://api.openai.com/v1",
    apiKeyPlaceholder: "วาง API Key ของผู้ให้บริการ (sk-...)",
    apiKeyHelp: "ระบุ Base URL ที่มี /v1 (เช่น https://api.groq.com/openai/v1 หรือ http://localhost:11434/v1)",
    envFallback: "OPENAI_API_KEY",
    models: [
      { id: "gpt-4o-mini", label: "gpt-4o-mini" },
      { id: "gpt-4o", label: "gpt-4o" },
      { id: "llama-3.3-70b-versatile", label: "llama-3.3-70b-versatile (Groq)" },
    ],
    showBaseUrl: true,
    showBotId: false,
    supportsAudio: false,
  },
];

function getPreset(provider: AssistantProvider): ProviderPreset {
  return PROVIDER_PRESETS.find((p) => p.id === provider) ?? PROVIDER_PRESETS[0];
}

export function AssistantSettingsCard() {
  const [settings, setSettings] = useState<AssistantSettingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [enabled, setEnabled] = useState(true);
  const [provider, setProvider] = useState<AssistantProvider>("gemini");
  const [baseUrl, setBaseUrl] = useState("");
  const [botId, setBotId] = useState("");
  const [model, setModel] = useState("gemini-2.5-flash");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [promptExtra, setPromptExtra] = useState("");

  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const preset = getPreset(provider);

  useEffect(() => {
    setLoading(true);
    void getAssistantSettings()
      .then((res) => {
        const nextProvider = (res.provider || "gemini") as AssistantProvider;
        const nextPreset = getPreset(nextProvider);
        setSettings(res);
        setEnabled(res.enabled);
        setProvider(nextProvider);
        setBaseUrl(res.base_url || nextPreset.defaultBaseUrl);
        setBotId(res.bot_id || "");
        setModel(res.model || nextPreset.defaultModel);
        setPromptExtra(res.system_prompt_extra || "");
      })
      .catch((err) => {
        setMsg({
          type: "err",
          text: err instanceof Error ? err.message : "โหลดการตั้งค่าผู้ช่วย AI ไม่สำเร็จ",
        });
      })
      .finally(() => setLoading(false));
  }, []);

  function handleProviderChange(next: AssistantProvider) {
    const nextPreset = getPreset(next);
    setProvider(next);
    setBaseUrl(nextPreset.defaultBaseUrl);
    setModel(nextPreset.defaultModel);
    if (next !== "coze") {
      setBotId("");
    }
    setMsg(null);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const updated = await updateAssistantSettings({
        enabled,
        provider,
        base_url: preset.showBaseUrl ? baseUrl.trim() : "",
        bot_id: preset.showBotId ? botId.trim() : "",
        model: model.trim() || preset.defaultModel,
        api_key: apiKeyInput.trim() || undefined,
        system_prompt_extra: promptExtra,
      });
      setSettings(updated);
      setApiKeyInput("");
      setMsg({ type: "ok", text: "บันทึกการตั้งค่าผู้ช่วย AI เรียบร้อยแล้ว" });
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "บันทึกการตั้งค่าไม่สำเร็จ",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleClearKey() {
    setSaving(true);
    setMsg(null);
    try {
      const updated = await updateAssistantSettings({ clear_api_key: true });
      setSettings(updated);
      setApiKeyInput("");
      setMsg({ type: "ok", text: "ลบ API Key ออกจากฐานข้อมูลแล้ว" });
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "ลบ API Key ไม่สำเร็จ",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    setMsg(null);
    try {
      const res = await testAssistantSettings();
      setMsg({
        type: "ok",
        text: `เชื่อมต่อ ${res.model} (${res.provider ?? provider}) สำเร็จ — AI ตอบว่า: “${res.reply}”`,
      });
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "ทดสอบการเชื่อมต่อไม่สำเร็จ",
      });
    } finally {
      setTesting(false);
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
          <RiLoader4Line className="h-4 w-4 animate-spin" aria-hidden />
          กำลังโหลดการตั้งค่าผู้ช่วย AI...
        </CardContent>
      </Card>
    );
  }

  return (
    <Card id="settings-assistant-card" data-testid="settings-assistant-card">
      <CardHeader className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <RiSparkling2Line className="h-4 w-4 text-primary" aria-hidden />
            ตั้งค่าผู้ช่วย AI (Agentic Chat)
          </CardTitle>
          {settings?.has_api_key ? (
            <Badge variant="success">พร้อมใช้งาน</Badge>
          ) : (
            <Badge
              variant="outline"
              className="border-amber-600/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
            >
              ยังไม่พบ API Key
            </Badge>
          )}
        </div>
        <CardDescription>
          เข้าถึงและแก้ไขได้เฉพาะ owner และ admin เท่านั้น — รองรับ Gemini, OpenRouter, DeepSeek, Coze Cloud และ Custom OpenAI-Compatible API
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSave} className="space-y-5">
          {/* Enable/disable toggle */}
          <label
            htmlFor="assistant-setting-enabled"
            className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border bg-muted/25 p-3.5"
          >
            <div className="space-y-0.5">
              <p className="text-sm font-medium">เปิดใช้งานผู้ช่วย AI</p>
              <p className="text-xs text-muted-foreground">
                หากปิดไว้ ผู้ใช้จะไม่สามารถส่งข้อความหรือพูดสั่งงานในหน้า /assistant ได้
              </p>
            </div>
            <input
              id="assistant-setting-enabled"
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-primary"
            />
          </label>

          {/* Provider selection */}
          <div className="space-y-1.5">
            <Label htmlFor="assistant-setting-provider">ผู้ให้บริการ AI (Provider)</Label>
            <select
              id="assistant-setting-provider"
              value={provider}
              onChange={(e) => handleProviderChange(e.target.value as AssistantProvider)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {PROVIDER_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              {preset.description}
              {!preset.supportsAudio && " · หมายเหตุ: การสั่งงานด้วยไมโครโฟนรองรับเฉพาะ Gemini"}
            </p>
          </div>

          {/* Base URL (when applicable) */}
          {preset.showBaseUrl && (
            <div className="space-y-1.5">
              <Label htmlFor="assistant-setting-baseurl">Base URL</Label>
              <Input
                id="assistant-setting-baseurl"
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder={preset.baseUrlPlaceholder || "https://api.example.com/v1"}
                autoComplete="off"
                className="font-mono"
              />
            </div>
          )}

          {/* Bot ID (Coze only) */}
          {preset.showBotId && (
            <div className="space-y-1.5">
              <Label htmlFor="assistant-setting-botid">Coze Bot ID</Label>
              <Input
                id="assistant-setting-botid"
                type="text"
                value={botId}
                onChange={(e) => setBotId(e.target.value)}
                placeholder="เช่น 7391234567890123456"
                autoComplete="off"
                className="font-mono"
              />
            </div>
          )}

          {/* Model selection (free-text + quick presets) */}
          <div className="space-y-1.5">
            <Label htmlFor="assistant-setting-model">โมเดล ({preset.label})</Label>
            <Input
              id="assistant-setting-model"
              type="text"
              list="assistant-model-presets"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={preset.defaultModel}
              autoComplete="off"
              className="font-mono"
            />
            <datalist id="assistant-model-presets">
              {preset.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </datalist>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {preset.models.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setModel(m.id)}
                  className={
                    model === m.id
                      ? "rounded-md border border-primary/50 bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-light text-primary"
                      : "rounded-md border bg-muted/40 px-2 py-0.5 font-mono text-[11px] font-light text-muted-foreground hover:bg-accent hover:text-foreground"
                  }
                >
                  {m.id}
                </button>
              ))}
            </div>
          </div>

          {/* API Key */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="assistant-setting-apikey">{preset.label} API Key</Label>
              {settings?.has_api_key && (
                <span className="text-xs text-muted-foreground">
                  ใช้งานอยู่:{" "}
                  <code className="font-mono">{settings.api_key_masked}</code> (
                  {settings.key_source === "database"
                    ? "บันทึกในฐานข้อมูล"
                    : `จาก env ${preset.envFallback}`}
                  )
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Input
                  id="assistant-setting-apikey"
                  type={showKey ? "text" : "password"}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={
                    settings?.has_api_key
                      ? "เว้นว่างไว้หากต้องการใช้ key เดิม"
                      : preset.apiKeyPlaceholder
                  }
                  autoComplete="off"
                  className="pr-10 font-mono"
                />
                <button
                  type="button"
                  aria-label={showKey ? "ซ่อน API Key" : "แสดง API Key"}
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showKey ? (
                    <RiEyeOffLine className="h-4 w-4" />
                  ) : (
                    <RiEyeLine className="h-4 w-4" />
                  )}
                </button>
              </div>
              {settings?.key_source === "database" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleClearKey()}
                  className="h-10 shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <RiDeleteBinLine className="h-4 w-4" />
                  ล้างคีย์
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{preset.apiKeyHelp}</p>
          </div>

          {/* Extra shop prompt */}
          <div className="space-y-1.5">
            <Label htmlFor="assistant-setting-prompt">
              คำสั่งเพิ่มเติมสำหรับร้าน (ไม่บังคับ)
            </Label>
            <textarea
              id="assistant-setting-prompt"
              value={promptExtra}
              onChange={(e) => setPromptExtra(e.target.value)}
              maxLength={2000}
              rows={4}
              placeholder="เช่น ร้านส่งนครชัยแอร์เป็นประจำ หากลูกค้าต่อราคาเกิน 100 ให้ตั้งเกรดราคา D ขึ้นไป"
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <p className="text-right text-[11px] text-muted-foreground tabular-nums">
              {promptExtra.length}/2000
            </p>
          </div>

          {settings?.updated_at && (
            <p className="text-xs text-muted-foreground">
              อัปเดตล่าสุด: {formatDateTime(settings.updated_at)}
            </p>
          )}

          {msg && (
            <p
              role="status"
              className={
                msg.type === "ok"
                  ? "flex items-start gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400"
                  : "rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              }
            >
              {msg.type === "ok" && <RiCheckLine className="mt-0.5 h-4 w-4 shrink-0" />}
              <span>{msg.text}</span>
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={testing || saving || !settings?.has_api_key}
              onClick={() => void handleTest()}
            >
              {testing ? (
                <RiLoader4Line className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <RiSparkling2Line className="mr-1.5 h-4 w-4" />
              )}
              ทดสอบการเชื่อมต่อ
            </Button>
            <Button type="submit" disabled={saving || testing}>
              <RiSaveLine className="mr-1.5 h-4 w-4" />
              {saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่า"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
