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
  type AssistantSettingsResponse,
} from "@/lib/api/assistant";
import { formatDateTime } from "@/lib/format";

const GEMINI_MODELS = [
  { id: "gemini-2.5-flash", label: "gemini-2.5-flash (แนะนำ · เร็วและประหยัด)" },
  { id: "gemini-2.5-pro", label: "gemini-2.5-pro (ฉลาดขึ้น · ช้ากว่าเล็กน้อย)" },
  { id: "gemini-2.0-flash", label: "gemini-2.0-flash (รุ่นก่อนหน้า)" },
];

export function AssistantSettingsCard() {
  const [settings, setSettings] = useState<AssistantSettingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [enabled, setEnabled] = useState(true);
  const [model, setModel] = useState("gemini-2.5-flash");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [promptExtra, setPromptExtra] = useState("");

  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setLoading(true);
    void getAssistantSettings()
      .then((res) => {
        setSettings(res);
        setEnabled(res.enabled);
        setModel(res.model || "gemini-2.5-flash");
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

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const updated = await updateAssistantSettings({
        enabled,
        model,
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
        text: `เชื่อมต่อ ${res.model} สำเร็จ — AI ตอบว่า: “${res.reply}”`,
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
          เข้าถึงและแก้ไขได้เฉพาะ owner และ admin เท่านั้น — API Key จะถูกเก็บฝั่งเซิร์ฟเวอร์และไม่ส่งกลับไปแสดงเต็มรูปแบบ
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

          {/* Model selection */}
          <div className="space-y-1.5">
            <Label htmlFor="assistant-setting-model">โมเดล Gemini</Label>
            <select
              id="assistant-setting-model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {GEMINI_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* API Key */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="assistant-setting-apikey">Gemini API Key</Label>
              {settings?.has_api_key && (
                <span className="text-xs text-muted-foreground">
                  ใช้งานอยู่:{" "}
                  <code className="font-mono">{settings.api_key_masked}</code> (
                  {settings.key_source === "database" ? "บันทึกในฐานข้อมูล" : "จาก env"})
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
                      : "วางคีย์จาก Google AI Studio (AIza...)"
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
            <p className="text-xs text-muted-foreground">
              ขอคีย์ฟรีได้ที่ Google AI Studio (มี Free Tier รองรับ ~40 ออเดอร์/เดือนสบายๆ)
            </p>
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
