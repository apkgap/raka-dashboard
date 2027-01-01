"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RiArrowLeftLine, RiLoader4Line, RiPrinterLine } from "@remixicon/react";

import { Button } from "@/components/ui/button";
import { getWarrantyPolicy, type WarrantyPolicy } from "@/lib/api/warranty";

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

export default function WarrantyPrintPage() {
  const [policy, setPolicy] = useState<WarrantyPolicy | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getWarrantyPolicy()
      .then((res) => setPolicy(res))
      .catch((err) => {
        setError(err instanceof Error ? err.message : "โหลดเอกสารเงื่อนไขการรับประกันไม่สำเร็จ");
      });
  }, []);

  if (error) {
    return (
      <div className="mx-auto max-w-2xl p-8 text-center">
        <p className="text-sm text-destructive">{error}</p>
        <Button asChild variant="outline" size="sm" className="mt-4">
          <Link href="/settings?tab=warranty">กลับหน้าตั้งค่า</Link>
        </Button>
      </div>
    );
  }

  if (!policy) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        <RiLoader4Line className="h-4 w-4 animate-spin" aria-hidden />
        กำลังจัดเตรียมเอกสาร PDF...
      </div>
    );
  }

  return (
    <div id="warranty-print-root" className="min-h-screen bg-neutral-100 py-6 print:bg-white print:py-0">
      <style jsx global>{`
        @page {
          size: A4;
          margin: 10mm 13mm;
        }
        @media print {
          html,
          body {
            background: #ffffff !important;
            color: #111111 !important;
          }
          aside,
          header[data-site-header],
          nav[data-mobile-nav] {
            display: none !important;
          }
        }
      `}</style>

      {/* Toolbar hidden on print / PDF export */}
      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-2 px-4 print:hidden">
        <Button asChild variant="outline" size="sm" className="gap-1.5 bg-white text-neutral-900">
          <Link href="/settings?tab=warranty">
            <RiArrowLeftLine className="h-4 w-4" aria-hidden />
            กลับไปแก้ไขเงื่อนไข
          </Link>
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={() => window.print()}
          className="gap-1.5 bg-neutral-900 text-white hover:bg-neutral-800"
        >
          <RiPrinterLine className="h-4 w-4" aria-hidden />
          พิมพ์ / บันทึกเป็น PDF
        </Button>
      </div>

      {/* Plain Black & White Formal A4 Document */}
      <article
        id="warranty-a4-sheet"
        className="mx-auto w-full max-w-[210mm] bg-white px-8 py-7 text-neutral-900 shadow-sm ring-1 ring-neutral-200 print:max-w-none print:px-0 print:py-0 print:shadow-none print:ring-0"
      >
        <header className="border-b border-neutral-900 pb-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h1 className="text-[17px] font-semibold tracking-tight text-neutral-950">
                {policy.doc_title}
              </h1>
              <p className="mt-0.5 text-[11.5px] text-neutral-700">{policy.shop_name}</p>
            </div>
            <div className="text-right text-[10px] leading-snug text-neutral-600">
              <p>รหัสเอกสาร: {policy.doc_code}</p>
              <p>ระยะเวลารับประกัน: {policy.warranty_days} วัน</p>
              <p>ปรับปรุงล่าสุด: {formatThaiDate(policy.updated_at)}</p>
            </div>
          </div>
        </header>

        {policy.intro_text && (
          <p className="mt-2.5 text-[10.5px] leading-[1.48] text-neutral-800">
            {policy.intro_text}
          </p>
        )}

        <div className="mt-3 space-y-2.5">
          {policy.sections.map((section, idx) => {
            const num = sectionNumber(section.title, idx);
            return (
              <section key={idx} className="break-inside-avoid">
                <h2 className="text-[11.5px] font-semibold text-neutral-950">
                  {section.title}
                </h2>
                <ol className="mt-1 space-y-0.5 text-[10px] leading-[1.44] text-neutral-800">
                  {section.items.map((item, itemIdx) => (
                    <li key={itemIdx} className="grid grid-cols-[2rem_minmax(0,1fr)] items-baseline">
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

        <footer className="mt-3.5 break-inside-avoid border-t border-neutral-300 pt-2 text-[9.5px] leading-snug text-neutral-700">
          {policy.footer_note && <p>{policy.footer_note}</p>}
          {policy.contact_text && <p className="mt-0.5">{policy.contact_text}</p>}
          <p className="mt-1.5 text-[9px] text-neutral-500">
            {policy.shop_name} · {policy.doc_code} · ออกเอกสารเมื่อ {formatThaiDate(null)}
          </p>
        </footer>
      </article>
    </div>
  );
}
