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
    <div id="warranty-print-root" className="min-h-screen bg-[#ECE7DD] py-6 print:bg-white print:py-0">
      <style jsx global>{`
        @page {
          size: A4;
          margin: 10mm;
        }
        @media print {
          html,
          body {
            background: #ffffff !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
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
        <Button asChild variant="outline" size="sm" className="gap-1.5 bg-white text-[#1F3123]">
          <Link href="/settings?tab=warranty">
            <RiArrowLeftLine className="h-4 w-4" aria-hidden />
            กลับไปแก้ไขเงื่อนไข
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-[#4A5349] sm:inline">
            แนะนำ: เลือกปลายทางเป็น &ldquo;บันทึกเป็น PDF&rdquo; และเปิด &ldquo;กราฟิกพื้นหลัง&rdquo;
          </span>
          <Button
            type="button"
            size="sm"
            onClick={() => window.print()}
            className="gap-1.5 bg-[#1F3123] text-[#F4EBD6] hover:bg-[#2C4733]"
          >
            <RiPrinterLine className="h-4 w-4" aria-hidden />
            พิมพ์ / บันทึกเป็น PDF
          </Button>
        </div>
      </div>

      {/* Formal A4 Sheet */}
      <article
        id="warranty-a4-sheet"
        className="mx-auto w-full max-w-[210mm] bg-[#FFFEFB] px-8 py-9 text-[#1F241F] shadow-xl ring-1 ring-[#D4CCB8] print:max-w-none print:px-6 print:py-5 print:shadow-none print:ring-0"
      >
        <div className="border-2 border-[#1F3123] p-1">
          <div className="border border-[#B08942] px-6 py-6 print:px-5 print:py-5">
            {/* Formal Header */}
            <header className="flex items-start justify-between gap-4 border-b-2 border-[#1F3123] pb-5">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#B08942]/60 bg-[#1F3123]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/raka-rooster-mark.jpg"
                    alt={policy.shop_name}
                    className="h-full w-full scale-[1.35] object-cover"
                  />
                </div>
                <div>
                  <p className="text-[11px] font-medium tracking-[0.22em] text-[#8E6D30]">
                    OFFICIAL WARRANTY POLICY
                  </p>
                  <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-[#1F3123]">
                    {policy.shop_name}
                  </h1>
                  <p className="text-sm text-[#3B443B]">{policy.doc_title}</p>
                </div>
              </div>

              <div className="shrink-0 rounded-md border border-[#1F3123]/25 bg-[#F6F1E6] px-3.5 py-2 text-right text-[11px] leading-relaxed">
                <p className="font-semibold text-[#1F3123]">
                  รหัสเอกสาร: <span className="font-mono">{policy.doc_code}</span>
                </p>
                <p className="text-[#4A5349]">
                  ระยะเวลาประกัน: <strong className="text-[#1F3123]">{policy.warranty_days} วัน</strong>
                </p>
                <p className="text-[#4A5349]">
                  ปรับปรุงล่าสุด: {formatThaiDate(policy.updated_at)}
                </p>
              </div>
            </header>

            {/* Intro */}
            {policy.intro_text && (
              <p className="mt-4 rounded-md border-l-4 border-[#B08942] bg-[#FAF6EC] px-4 py-2.5 text-[12.5px] leading-relaxed text-[#2C332C]">
                {policy.intro_text}
              </p>
            )}

            {/* Policy Sections */}
            <div className="mt-5 space-y-3.5">
              {policy.sections.map((section, idx) => (
                <section
                  key={idx}
                  className="break-inside-avoid overflow-hidden rounded-md border border-[#D8D0BE]"
                >
                  <h2 className="border-b border-[#D8D0BE] bg-[#1F3123] px-3.5 py-1.5 text-[12.5px] font-medium tracking-wide text-[#F4EBD6]">
                    {section.title}
                  </h2>
                  <ul className="space-y-1.5 px-4 py-2.5 text-[11.5px] leading-[1.6] text-[#242A24]">
                    {section.items.map((item, itemIdx) => (
                      <li key={itemIdx} className="flex items-start gap-2">
                        <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#B08942]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            {/* Footer Disclaimer & Contact */}
            <footer className="mt-5 break-inside-avoid space-y-4 border-t border-[#1F3123]/30 pt-4">
              {policy.footer_note && (
                <p className="rounded-md bg-[#F6F1E6] px-3.5 py-2 text-[11px] leading-relaxed text-[#3B443B]">
                  <strong className="text-[#1F3123]">หมายเหตุสำคัญ:</strong> {policy.footer_note}
                </p>
              )}

              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div className="text-[11px] leading-relaxed text-[#4A5349]">
                  {policy.contact_text && <p>{policy.contact_text}</p>}
                  <p className="mt-1 font-mono text-[10px] text-[#7A7E77]">
                    {policy.shop_name} · {policy.doc_code} · ออกเอกสารเมื่อ {formatThaiDate(null)}
                  </p>
                </div>

                <div className="w-56 shrink-0 text-center">
                  <div className="h-10 border-b border-[#1F3123]/50" />
                  <p className="mt-1 text-[11px] font-medium text-[#1F3123]">
                    {policy.shop_name}
                  </p>
                  <p className="text-[10px] text-[#666C63]">ผู้จัดจำหน่าย / ฝ่ายบริการลูกค้า</p>
                </div>
              </div>
            </footer>
          </div>
        </div>
      </article>
    </div>
  );
}
