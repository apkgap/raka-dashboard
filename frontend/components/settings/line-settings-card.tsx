"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  RiCheckLine,
  RiDeleteBinLine,
  RiEyeLine,
  RiEyeOffLine,
  RiLineLine,
  RiLoader4Line,
  RiSaveLine,
  RiSendPlane2Line,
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
  getLineSettings,
  sendLineDigestNow,
  testLineNotification,
  updateLineSettings,
  type LineSettingsResponse,
} from "@/lib/api/line";
import { formatDateTime } from "@/lib/format";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function LineSettingsCard() {
  const [settings, setSettings] = useState<LineSettingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [digesting, setDigesting] = useState(false);

  const [enabled, setEnabled] = useState(true);
  const [tokenInput, setTokenInput] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [targetId, setTargetId] = useState("");
  const [digestTime, setDigestTime] = useState("21:00");

  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setLoading(true);
    void getLineSettings()
      .then((res) => {
        setSettings(res);
        setEnabled(res.enabled);
        setTargetId(res.target_id || "");
        setDigestTime(`${pad2(res.digest_hour)}:${pad2(res.digest_minute)}`);
      })
      .catch((err) => {
        setMsg({
          type: "err",
          text: err instanceof Error ? err.message : "โหลดการตั้งค่า LINE ไม่สำเร็จ",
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
      const updated = await updateLineSettings({
        enabled,
        channel_access_token: tokenInput.trim() || undefined,
        target_id: targetId.trim(),
        digest_hour,
        digest_minute,
      });
      setSettings(updated);
      setTokenInput("");
      setMsg({ type: "ok", text: "บันทึกการตั้งค่า LINE เรียบร้อยแล้ว" });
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
      const updated = await updateLineSettings({ clear_access_token: true });
      setSettings(updated);
      setTokenInput("");
      setMsg({ type: "ok", text: "ลบ Channel Access Token ออกจากฐานข้อมูลแล้ว" });
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "ลบ Channel Access Token ไม่สำเร็จ",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    setMsg(null);
    try {
      await testLineNotification();
      setMsg({ type: "ok", text: "ส่งข้อความทดสอบเข้า LINE เรียบร้อยแล้ว" });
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
      await sendLineDigestNow();
      setMsg({ type: "ok", text: "ส่งสรุปยอดประจำวันเข้า LINE เรียบร้อยแล้ว" });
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
          กำลังโหลดการตั้งค่า LINE...
        </CardContent>
      </Card>
    );
  }

  return (
    <Card id="line-settings-card" className="min-w-0">
      <CardHeader className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-lg">
            <RiLineLine className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden />
            การแจ้งเตือนผ่าน LINE
          </CardTitle>
          <Badge variant={settings?.configured && settings.enabled ? "success" : "outline"}>
            {settings?.configured
              ? settings.enabled
                ? "เชื่อมต่อแล้ว"
                : "ปิดใช้งานอยู่"
              : "ยังไม่ได้ตั้งค่า"}
          </Badge>
        </div>
        <CardDescription>
          ส่งแจ้งเตือนออเดอร์, ปฏิทินวันหยุด, เตือนซ้ำบัตรเครดิต, โน้ตส่วนตัว, ความปลอดภัย AI และสรุปยอดประจำวันผ่าน LINE Messaging API
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <form id="line-settings-form" onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <label
            htmlFor="line-enabled"
            className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-3.5 py-2.5 text-sm"
          >
            <div>
              <p className="font-medium text-foreground">เปิดใช้งานแจ้งเตือน LINE</p>
              <p className="text-xs text-muted-foreground">
                เมื่อปิด ระบบจะไม่ส่งข้อความและสรุปยอดเข้า LINE ชั่วคราว
              </p>
            </div>
            <input
              id="line-enabled"
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
          </label>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="line-access-token">Channel Access Token (Long-lived)</Label>
              {settings?.has_access_token && (
                <span className="text-xs text-muted-foreground">
                  บันทึกอยู่: <span className="font-mono">{settings.access_token_masked}</span>{" "}
                  ({settings.token_source === "database" ? "DB" : "env"})
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  id="line-access-token"
                  type={showToken ? "text" : "password"}
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder={
                    settings?.has_access_token
                      ? "เว้นว่างไว้หากใช้ Token เดิม"
                      : "วาง Channel Access Token จาก LINE Developers"
                  }
                  className="pr-10 font-mono text-xs"
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  aria-label={showToken ? "ซ่อน Token" : "แสดง Token"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showToken ? <RiEyeOffLine className="h-4 w-4" /> : <RiEyeLine className="h-4 w-4" />}
                </button>
              </div>
              {settings?.token_source === "database" && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={saving}
                  onClick={() => void handleClearToken()}
                  aria-label="ลบ Channel Access Token"
                  title="ลบ Token ออกจากฐานข้อมูล"
                >
                  <RiDeleteBinLine className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="line-target-id">Target ID (User ID หรือ Group ID)</Label>
              <Input
                id="line-target-id"
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                placeholder="เช่น U1234567890... หรือ C1234567890..."
                className="font-mono text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="line-digest-time">เวลาส่งสรุปยอดประจำคืน (Asia/Bangkok)</Label>
              <Input
                id="line-digest-time"
                type="time"
                value={digestTime}
                onChange={(e) => setDigestTime(e.target.value)}
                className="text-xs tabular-nums dark:[color-scheme:dark]"
              />
            </div>
          </div>

          {msg && (
            <p
              role="status"
              className={
                msg.type === "ok"
                  ? "flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300"
                  : "rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              }
            >
              {msg.type === "ok" && <RiCheckLine className="h-3.5 w-3.5 shrink-0" />}
              {msg.text}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={testing || !settings?.configured}
                onClick={() => void handleTest()}
                className="gap-1.5"
              >
                {testing ? (
                  <RiLoader4Line className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RiSendPlane2Line className="h-3.5 w-3.5" />
                )}
                ทดสอบส่ง
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={digesting || !settings?.configured}
                onClick={() => void handleSendDigest()}
                className="gap-1.5"
              >
                {digesting ? (
                  <RiLoader4Line className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RiSendPlane2Line className="h-3.5 w-3.5" />
                )}
                ส่งสรุปวันนี้เลย
              </Button>
            </div>

            <Button type="submit" size="sm" disabled={saving} className="gap-1.5">
              {saving ? (
                <RiLoader4Line className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RiSaveLine className="h-3.5 w-3.5" />
              )}
              บันทึกการตั้งค่า
            </Button>
          </div>
        </form>

        {settings?.updated_at && (
          <p className="text-[11px] text-muted-foreground">
            อัปเดตล่าสุด: {formatDateTime(settings.updated_at)}
          </p>
        )}

        <div className="rounded-lg border border-border/70 bg-muted/25 p-3.5 text-xs leading-relaxed text-muted-foreground">
          <p className="mb-1 font-medium text-foreground">วิธีตั้งค่า LINE Messaging API (ย่อ)</p>
          <ol className="list-decimal space-y-0.5 pl-4">
            <li>เข้า LINE Developers Console → สร้าง Messaging API Channel (LINE OA)</li>
            <li>แท็บ Messaging API → ออก <strong>Channel Access Token (Long-lived)</strong> มาวางด้านบน</li>
            <li>นำ <strong>Your user ID</strong> (ขึ้นต้นด้วย U...) หรือ <strong>Group ID</strong> (ขึ้นต้นด้วย C...) มาใส่ช่อง Target ID</li>
            <li>เพิ่ม LINE OA เป็นเพื่อน (หรือเชิญเข้ากลุ่ม) → กดบันทึก → กด <strong>ทดสอบส่ง</strong></li>
          </ol>
        </div>
      </CardContent>
    </Card>
  );
}
