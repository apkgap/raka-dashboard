"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  RiAddLine,
  RiCheckLine,
  RiDeleteBinLine,
  RiEditLine,
  RiEyeLine,
  RiFilePdfLine,
  RiLoader4Line,
  RiSaveLine,
} from "@remixicon/react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getWarrantyPolicy,
  updateWarrantyPolicy,
  type WarrantyPolicy,
  type WarrantySection,
} from "@/lib/api/warranty";
import { formatDateTime } from "@/lib/format";

function formatThaiDate(value?: string | null): string {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("th-TH", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function sectionNumber(title: string, fallbackIndex: number): string {
  const match = title.match(/^\s*(\d+)/);
  return match ? match[1] : String(fallbackIndex + 1);
}

export function WarrantySettingsCard() {
  const [policy, setPolicy] = useState<WarrantyPolicy | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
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
      setEditing(false);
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
      <div className="flex items-center gap-2 rounded-lg border bg-white p-6 text-sm text-neutral-600">
        {loading ? (
          <>
            <RiLoader4Line className="h-4 w-4 animate-spin" aria-hidden />
            กำลังโหลดเงื่อนไขการรับประกัน...
          </>
        ) : (
          <span>{msg?.text ?? "ไม่พบข้อมูลเงื่อนไขการรับประกัน"}</span>
        )}
      </div>
    );
  }

  return (
    <div id="settings-warranty-card" data-testid="settings-warranty-card" className="space-y-4">
      {/* Compact toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-muted-foreground">
          {policy.updated_at && <>อัปเดตล่าสุด: {formatDateTime(policy.updated_at)}</>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setEditing((v) => !v);
              setMsg(null);
            }}
            className="gap-1.5"
          >
            {editing ? (
              <>
                <RiEyeLine className="h-4 w-4" aria-hidden />
                ดูตัวอย่างเอกสาร
              </>
            ) : (
              <>
                <RiEditLine className="h-4 w-4" aria-hidden />
                แก้ไขเนื้อหา
              </>
            )}
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href="/settings/warranty/print" target="_blank">
              <RiFilePdfLine className="h-4 w-4" aria-hidden />
              ส่งออก PDF
            </Link>
          </Button>
        </div>
      </div>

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

      {/* White Plain B&W Paper Sheet (mirrors /settings/warranty/print exactly) */}
      <div className="rounded-lg border border-neutral-200 bg-neutral-100/80 p-3 sm:p-6 dark:border-border dark:bg-muted/30">
        {!editing ? (
          <article className="mx-auto w-full max-w-[210mm] bg-white px-6 py-8 text-neutral-900 shadow-sm ring-1 ring-neutral-200 sm:px-10 sm:py-10">
            <header className="border-b border-neutral-900 pb-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight text-neutral-950">
                    {policy.doc_title}
                  </h2>
                  <p className="mt-1 text-sm text-neutral-700">{policy.shop_name}</p>
                </div>
                <div className="text-left text-xs leading-relaxed text-neutral-600 sm:text-right">
                  <p>รหัสเอกสาร: {policy.doc_code}</p>
                  <p>ระยะเวลารับประกัน: {policy.warranty_days} วัน</p>
                  <p>ปรับปรุงล่าสุด: {formatThaiDate(policy.updated_at)}</p>
                </div>
              </div>
            </header>

            {policy.intro_text && (
              <p className="mt-5 text-[13px] leading-[1.7] text-neutral-800">
                {policy.intro_text}
              </p>
            )}

            <div className="mt-6 space-y-6">
              {policy.sections.map((section, idx) => {
                const num = sectionNumber(section.title, idx);
                return (
                  <section key={idx}>
                    <h3 className="text-[15px] font-semibold text-neutral-950">
                      {section.title}
                    </h3>
                    <ol className="mt-2.5 space-y-2 text-[13px] leading-[1.65] text-neutral-800">
                      {section.items.map((item, itemIdx) => (
                        <li
                          key={itemIdx}
                          className="grid grid-cols-[2.4rem_minmax(0,1fr)] items-baseline"
                        >
                          <span className="tabular-nums text-neutral-700">
                            {num}.{itemIdx + 1}.
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ol>
                  </section>
                );
              })}
            </div>

            <footer className="mt-8 border-t border-neutral-300 pt-4 text-[12px] leading-relaxed text-neutral-700">
              {policy.footer_note && <p>{policy.footer_note}</p>}
              {policy.contact_text && <p className="mt-1.5">{policy.contact_text}</p>}
              <p className="mt-3 text-[11px] text-neutral-500">
                {policy.shop_name} · {policy.doc_code} · ออกเอกสารเมื่อ {formatThaiDate(null)}
              </p>
            </footer>
          </article>
        ) : (
          <form
            onSubmit={handleSave}
            className="mx-auto w-full max-w-[210mm] space-y-5 bg-white px-6 py-8 text-neutral-900 shadow-sm ring-1 ring-neutral-200 sm:px-10 sm:py-10"
          >
            <header className="grid gap-3 border-b border-neutral-900 pb-4 sm:grid-cols-[minmax(0,1fr)_220px]">
              <div className="space-y-2">
                <Input
                  aria-label="ชื่อเอกสาร"
                  value={policy.doc_title}
                  onChange={(e) => updateField("doc_title", e.target.value)}
                  className="border-neutral-300 bg-white text-lg font-semibold text-neutral-950"
                />
                <Input
                  aria-label="ชื่อร้าน"
                  value={policy.shop_name}
                  onChange={(e) => updateField("shop_name", e.target.value)}
                  className="border-neutral-300 bg-white text-sm text-neutral-700"
                />
              </div>
              <div className="space-y-2 text-xs">
                <Input
                  aria-label="รหัสเอกสาร"
                  value={policy.doc_code}
                  onChange={(e) => updateField("doc_code", e.target.value)}
                  placeholder="รหัสเอกสาร"
                  className="border-neutral-300 bg-white font-mono text-xs text-neutral-800"
                />
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-neutral-600">จำนวนวัน</span>
                  <Input
                    aria-label="จำนวนวันรับประกัน"
                    type="number"
                    min={1}
                    max={3650}
                    value={policy.warranty_days}
                    onChange={(e) => updateField("warranty_days", Number(e.target.value))}
                    className="border-neutral-300 bg-white text-xs text-neutral-900"
                  />
                </div>
              </div>
            </header>

            <textarea
              aria-label="คำนำ"
              value={policy.intro_text}
              onChange={(e) => updateField("intro_text", e.target.value)}
              rows={2}
              placeholder="คำนำเอกสาร"
              className="flex w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-[13px] leading-[1.6] text-neutral-800 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-500"
            />

            <div className="space-y-5">
              {policy.sections.map((section, idx) => (
                <div key={idx} className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Input
                      value={section.title}
                      onChange={(e) => updateSectionTitle(idx, e.target.value)}
                      placeholder="หัวข้อหมวดหมู่"
                      className="border-neutral-300 bg-white text-[14px] font-semibold text-neutral-950"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="ลบหมวดนี้"
                      onClick={() => removeSection(idx)}
                      className="h-9 w-9 shrink-0 text-neutral-500 hover:bg-neutral-100 hover:text-destructive"
                    >
                      <RiDeleteBinLine className="h-4 w-4" />
                    </Button>
                  </div>
                  <textarea
                    value={section.items.join("\n")}
                    onChange={(e) => updateSectionItemsText(idx, e.target.value)}
                    rows={Math.max(3, section.items.length)}
                    placeholder="1 บรรทัด = 1 ข้อ"
                    className="flex w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-[13px] leading-[1.6] text-neutral-800 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-500"
                  />
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addSection}
                className="gap-1 border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-50"
              >
                <RiAddLine className="h-4 w-4" aria-hidden />
                เพิ่มหมวด
              </Button>
            </div>

            <footer className="space-y-2 border-t border-neutral-300 pt-4">
              <textarea
                aria-label="หมายเหตุท้ายเอกสาร"
                value={policy.footer_note}
                onChange={(e) => updateField("footer_note", e.target.value)}
                rows={2}
                placeholder="หมายเหตุสงวนสิทธิ์ท้ายเอกสาร"
                className="flex w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-[12px] text-neutral-700 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-500"
              />
              <textarea
                aria-label="ช่องทางติดต่อ"
                value={policy.contact_text}
                onChange={(e) => updateField("contact_text", e.target.value)}
                rows={2}
                placeholder="ช่องทางติดต่อเคลมสินค้า"
                className="flex w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-[12px] text-neutral-700 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-500"
              />
            </footer>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-neutral-200 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditing(false)}
                className="border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-50"
              >
                ยกเลิก
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-neutral-900 text-white hover:bg-neutral-800"
              >
                <RiSaveLine className="mr-1.5 h-4 w-4" aria-hidden />
                {saving ? "กำลังบันทึก..." : "บันทึกเอกสาร"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
