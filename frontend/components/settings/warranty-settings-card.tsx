"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  RiAddLine,
  RiCheckLine,
  RiDeleteBinLine,
  RiFilePdfLine,
  RiLoader4Line,
  RiSaveLine,
  RiShieldCheckLine,
} from "@remixicon/react";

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
  getWarrantyPolicy,
  updateWarrantyPolicy,
  type WarrantyPolicy,
  type WarrantySection,
} from "@/lib/api/warranty";
import { formatDateTime } from "@/lib/format";

export function WarrantySettingsCard() {
  const [policy, setPolicy] = useState<WarrantyPolicy | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setLoading(true);
    void getWarrantyPolicy()
      .then((res) => setPolicy(res))
      .catch((err) => {
        setMsg({
          type: "err",
          text: err instanceof Error ? err.message : "โหลดเงื่อนไขการรับประกันไม่สำเร็จ",
        });
      })
      .finally(() => setLoading(false));
  }, []);

  function updateField<K extends keyof WarrantyPolicy>(key: K, value: WarrantyPolicy[K]) {
    setPolicy((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  function updateSectionTitle(idx: number, title: string) {
    setPolicy((prev) => {
      if (!prev) return prev;
      const next = prev.sections.map((s, i) => (i === idx ? { ...s, title } : s));
      return { ...prev, sections: next };
    });
  }

  function updateSectionItemsText(idx: number, raw: string) {
    const items = raw.split("\n");
    setPolicy((prev) => {
      if (!prev) return prev;
      const next = prev.sections.map((s, i) => (i === idx ? { ...s, items } : s));
      return { ...prev, sections: next };
    });
  }

  function addSection() {
    setPolicy((prev) => {
      if (!prev) return prev;
      const num = prev.sections.length + 1;
      const next: WarrantySection[] = [
        ...prev.sections,
        { title: `${num}. หัวข้อใหม่`, items: [""] },
      ];
      return { ...prev, sections: next };
    });
  }

  function removeSection(idx: number) {
    setPolicy((prev) => {
      if (!prev) return prev;
      return { ...prev, sections: prev.sections.filter((_, i) => i !== idx) };
    });
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!policy) return;
    setSaving(true);
    setMsg(null);
    try {
      const saved = await updateWarrantyPolicy({
        shop_name: policy.shop_name,
        doc_title: policy.doc_title,
        doc_code: policy.doc_code,
        warranty_days: Number(policy.warranty_days) || 14,
        intro_text: policy.intro_text,
        sections: policy.sections,
        footer_note: policy.footer_note,
        contact_text: policy.contact_text,
      });
      setPolicy(saved);
      setMsg({ type: "ok", text: "บันทึกเงื่อนไขการรับประกันเรียบร้อยแล้ว" });
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "บันทึกเงื่อนไขการรับประกันไม่สำเร็จ",
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading || !policy) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
          {loading ? (
            <>
              <RiLoader4Line className="h-4 w-4 animate-spin" aria-hidden />
              กำลังโหลดเงื่อนไขการรับประกัน...
            </>
          ) : (
            <span>{msg?.text ?? "ไม่พบข้อมูลเงื่อนไขการรับประกัน"}</span>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card id="settings-warranty-card" data-testid="settings-warranty-card">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base">
            <RiShieldCheckLine className="h-4 w-4 text-primary" aria-hidden />
            เงื่อนไขการรับประกันสินค้า
          </CardTitle>
          <CardDescription>
            แก้ไขรายละเอียดเงื่อนไขการรับประกันได้ทุกหมวด แล้วกดส่งออกเป็นเอกสาร PDF ทางการขนาด A4 สำหรับส่งให้ลูกค้า
          </CardDescription>
        </div>
        <Button asChild variant="outline" size="sm" className="shrink-0 gap-1.5">
          <Link href="/settings/warranty/print" target="_blank">
            <RiFilePdfLine className="h-4 w-4" aria-hidden />
            ดูตัวอย่าง / ส่งออก PDF
          </Link>
        </Button>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="warranty-shop-name">ชื่อร้าน</Label>
              <Input
                id="warranty-shop-name"
                value={policy.shop_name}
                onChange={(e) => updateField("shop_name", e.target.value)}
              />
            </div>
            <div className="space-y-1.5 lg:col-span-2">
              <Label htmlFor="warranty-doc-title">ชื่อเอกสาร</Label>
              <Input
                id="warranty-doc-title"
                value={policy.doc_title}
                onChange={(e) => updateField("doc_title", e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="warranty-days">จำนวนวัน</Label>
                <Input
                  id="warranty-days"
                  type="number"
                  min={1}
                  max={3650}
                  value={policy.warranty_days}
                  onChange={(e) => updateField("warranty_days", Number(e.target.value))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="warranty-doc-code">รหัสเอกสาร</Label>
                <Input
                  id="warranty-doc-code"
                  value={policy.doc_code}
                  onChange={(e) => updateField("doc_code", e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="warranty-intro">คำนำ / ข้อความเปิดเอกสาร</Label>
            <textarea
              id="warranty-intro"
              value={policy.intro_text}
              onChange={(e) => updateField("intro_text", e.target.value)}
              rows={2}
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-sm font-medium">หมวดหมู่เงื่อนไข (1 บรรทัด = 1 ข้อ)</Label>
              <Button type="button" variant="outline" size="sm" onClick={addSection} className="gap-1">
                <RiAddLine className="h-4 w-4" aria-hidden />
                เพิ่มหมวด
              </Button>
            </div>

            {policy.sections.map((section, idx) => (
              <div key={idx} className="space-y-2 rounded-lg border bg-muted/20 p-3.5">
                <div className="flex items-center gap-2">
                  <Input
                    value={section.title}
                    onChange={(e) => updateSectionTitle(idx, e.target.value)}
                    placeholder="หัวข้อหมวดหมู่"
                    className="font-medium"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="ลบหมวดนี้"
                    onClick={() => removeSection(idx)}
                    className="h-9 w-9 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <RiDeleteBinLine className="h-4 w-4" />
                  </Button>
                </div>
                <textarea
                  value={section.items.join("\n")}
                  onChange={(e) => updateSectionItemsText(idx, e.target.value)}
                  rows={Math.max(3, section.items.length)}
                  placeholder="พิมพ์ข้อย่อยบรรทัดละ 1 ข้อ"
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="warranty-footer-note">ข้อความสงวนสิทธิ์ท้ายเอกสาร</Label>
              <textarea
                id="warranty-footer-note"
                value={policy.footer_note}
                onChange={(e) => updateField("footer_note", e.target.value)}
                rows={2}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="warranty-contact">ช่องทางติดต่อเคลมสินค้า</Label>
              <textarea
                id="warranty-contact"
                value={policy.contact_text}
                onChange={(e) => updateField("contact_text", e.target.value)}
                rows={2}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
          </div>

          {policy.updated_at && (
            <p className="text-xs text-muted-foreground">
              อัปเดตล่าสุด: {formatDateTime(policy.updated_at)}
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
            <Button asChild type="button" variant="outline">
              <Link href="/settings/warranty/print" target="_blank">
                <RiFilePdfLine className="mr-1.5 h-4 w-4" aria-hidden />
                ส่งออก PDF (A4)
              </Link>
            </Button>
            <Button type="submit" disabled={saving}>
              <RiSaveLine className="mr-1.5 h-4 w-4" aria-hidden />
              {saving ? "กำลังบันทึก..." : "บันทึกเงื่อนไข"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
