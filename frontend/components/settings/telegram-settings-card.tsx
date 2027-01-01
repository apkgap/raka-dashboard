"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  RiCheckLine,
  RiDeleteBinLine,
  RiEyeLine,
  RiEyeOffLine,
  RiLoader4Line,
  RiSaveLine,
  RiSendPlane2Line,
  RiTelegramLine,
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
  getTelegramSettings,
  sendTelegramDigestNow,
  testTelegramNotification,
  updateTelegramSettings,
  type TelegramSettingsResponse,
} from "@/lib/api/telegram";
import { formatDateTime } from "@/lib/format";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function TelegramSettingsCard() {
  const [settings, setSettings] = useState<TelegramSettingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [digesting, setDigesting] = useState(false);

  const [enabled, setEnabled] = useState(true);
  const [tokenInput, setTokenInput] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [chatId, setChatId] = useState("");
  const [digestTime, setDigestTime] = useState("21:00");

  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setLoading(true);
    void getTelegramSettings()
      .then((res) => {
        setSettings(res);
        setEnabled(res.enabled);
        setChatId(res.chat_id || "");
        setDigestTime(`${pad2(res.digest_hour)}:${pad2(res.digest_minute)}`);
      })
      .catch((err) => {
        setMsg({
          type: "err",
          text: err instanceof Error ? err.message : "โหลดการตั้งค่า Telegram ไม่สำเร็จ",
        });
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const [hStr, mStr] = digestTime.split(":");
    const digest_hour = Number.isFinite(Number(hStr)) ? Number(hStr) : 21;
    const digest_minute = Number.isFinite(Number(mStr)) ? Number(mStr) : 0;
    try {
      const updated = await updateTelegramSettings({
        enabled,
        bot_token: tokenInput.trim() || undefined,
        chat_id: chatId.trim(),
        digest_hour,
        digest_minute,
      });
      setSettings(updated);
      setTokenInput("");
      setMsg({ type: "ok", text: "บันทึกการตั้งค่า Telegram เรียบร้อยแล้ว" });
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "บันทึกการตั้งค่าไม่สำเร็จ",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleClearToken() {
    setSaving(true);
    setMsg(null);
    try {
      const updated = await updateTelegramSettings({ clear_bot_token: true });
      setSettings(updated);
      setTokenInput("");
      setMsg({ type: "ok", text: "ลบ Bot Token ออกจากฐานข้อมูลแล้ว" });
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "ลบ Bot Token ไม่สำเร็จ",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    setMsg(null);
    try {
      await testTelegramNotification();
      setMsg({ type: "ok", text: "ส่งข้อความทดสอบเข้า Telegram เรียบร้อยแล้ว" });
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "ส่งข้อความทดสอบไม่สำเร็จ",
      });
    } finally {
      setTesting(false);
    }
  }

  async function handleSendDigest() {
    setDigesting(true);
    setMsg(null);
    try {
      await sendTelegramDigestNow();
      setMsg({ type: "ok", text: "ส่งสรุปยอดประจำวันเข้า Telegram เรียบร้อยแล้ว" });
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "ส่งสรุปประจำวันไม่สำเร็จ",
      });
    } finally {
      setDigesting(false);
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
          <RiLoader4Line className="h-4 w-4 animate-spin" aria-hidden />
          กำลังโหลดการตั้งค่า Telegram...
        </CardContent>
      </Card>
    );
  }

  return (
    <Card id="settings-telegram-card" data-testid="settings-telegram-card">
      <CardHeader className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <RiTelegramLine className="h-4 w-4 text-primary" aria-hidden />
            แจ้งเตือนและสรุปยอดผ่าน Telegram
          </CardTitle>
          {settings?.configured ? (
            <Badge variant="success">พร้อมใช้งาน</Badge>
          ) : (
            <Badge
              variant="outline"
              className="border-amber-600/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
            >
              ยังไม่ครบ
            </Badge>
          )}
        </div>
        <CardDescription>
          ใส่ Bot Token และ Chat ID เพื่อรับสรุปยอดขาย กำไร ออเดอร์รอจัดส่ง และสินค้าสต็อกใกล้หมดทุกคืนอัตโนมัติ (เฉพาะ owner และ admin)
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSave} className="space-y-5">
          <label
            htmlFor="telegram-setting-enabled"
            className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border bg-muted/25 p-3.5"
          >
            <div className="space-y-0.5">
              <p className="text-sm font-medium">เปิดส่งสรุปประจำวันอัตโนมัติ</p>
              <p className="text-xs text-muted-foreground">
                หากปิดไว้ ระบบจะไม่ส่งข้อความสรุปประจำวันตามเวลาที่ตั้งไว้
              </p>
            </div>
            <input
              id="telegram-setting-enabled"
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-primary"
            />
          </label>

          {/* Bot Token */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="telegram-bot-token">Telegram Bot Token</Label>
              {settings?.has_bot_token && (
                <span className="text-xs text-muted-foreground">
                  ใช้งานอยู่:{" "}
                  <code className="font-mono">{settings.bot_token_masked}</code> (
                  {settings.token_source === "database" ? "บันทึกในฐานข้อมูล" : "จาก env"})
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Input
                  id="telegram-bot-token"
                  type={showToken ? "text" : "password"}
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder={
                    settings?.has_bot_token
                      ? "เว้นว่างไว้หากต้องการใช้ Token เดิม"
                      : "วาง Token จาก @BotFather (เช่น 123456789:AAH...)"
                  }
                  autoComplete="off"
                  className="pr-10 font-mono"
                />
                <button
                  type="button"
                  aria-label={showToken ? "ซ่อน Bot Token" : "แสดง Bot Token"}
                  onClick={() => setShowToken((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showToken ? (
                    <RiEyeOffLine className="h-4 w-4" />
                  ) : (
                    <RiEyeLine className="h-4 w-4" />
                  )}
                </button>
              </div>
              {settings?.token_source === "database" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleClearToken()}
                  className="h-10 shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <RiDeleteBinLine className="h-4 w-4" />
                  ล้างคีย์
                </Button>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {/* Chat ID */}
            <div className="space-y-1.5">
              <Label htmlFor="telegram-chat-id">Telegram Chat ID</Label>
              <Input
                id="telegram-chat-id"
                type="text"
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="เช่น 987654321 (หาได้จาก @userinfobot)"
                autoComplete="off"
                className="font-mono"
              />
            </div>

            {/* Digest Time */}
            <div className="space-y-1.5">
              <Label htmlFor="telegram-digest-time">เวลาส่งสรุปทุกคืน (เวลาไทย)</Label>
              <Input
                id="telegram-digest-time"
                type="time"
                value={digestTime}
                onChange={(e) => setDigestTime(e.target.value)}
                className="font-mono"
              />
            </div>
          </div>

          <div className="rounded-md border bg-muted/20 p-3 text-xs leading-relaxed text-muted-foreground">
            <p className="font-medium text-foreground">วิธีหาค่าใน 1 นาที:</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4">
              <li>ค้นหา <code>@BotFather</code> ใน Telegram → พิมพ์ <code>/newbot</code> เพื่อรับ Bot Token</li>
              <li>กดเข้าแชทบอทที่สร้าง แล้วกด <strong>Start</strong> 1 ครั้ง</li>
              <li>ค้นหา <code>@userinfobot</code> → กด Start → คัดลอกเลข <code>Id</code> มาใส่ช่อง Chat ID</li>
            </ol>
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
                  ? "flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400"
                  : "rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              }
            >
              {msg.type === "ok" && <RiCheckLine className="h-4 w-4 shrink-0" />}
              <span>{msg.text}</span>
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={testing || digesting || saving || !settings?.configured}
              onClick={() => void handleTest()}
            >
              {testing ? (
                <RiLoader4Line className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <RiTelegramLine className="mr-1.5 h-4 w-4" />
              )}
              ทดสอบส่งข้อความ
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={digesting || testing || saving || !settings?.configured}
              onClick={() => void handleSendDigest()}
            >
              {digesting ? (
                <RiLoader4Line className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <RiSendPlane2Line className="mr-1.5 h-4 w-4" />
              )}
              ส่งสรุปวันนี้เลย
            </Button>
            <Button type="submit" disabled={saving || testing || digesting}>
              <RiSaveLine className="mr-1.5 h-4 w-4" />
              {saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่า"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
