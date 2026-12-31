"use client";

import { useMemo, useState } from "react";
import {
  RiCheckLine,
  RiDownload2Line,
  RiFileCodeLine,
  RiFileExcel2Line,
  RiLoader4Line,
} from "@remixicon/react";

import {
  downloadExport,
  type ExportFormat,
  type ExportModule,
} from "@/lib/api/exports";
import { resolveRange } from "@/lib/date-range";
import { daysAgo, toDateInput } from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import {
  rangePresetLabels,
  type RangePreset,
} from "@/components/dashboard/date-range-filter";
import { NoAccess } from "@/components/dashboard/no-access";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { cn } from "@/lib/utils";

const ALLOWED_ROLES = ["owner", "admin", "manager"];

type ModuleMeta = {
  id: ExportModule;
  title: string;
  description: string;
  sheets: string;
  usesDate: boolean;
};

const MODULES: ModuleMeta[] = [
  {
    id: "orders",
    title: "ออเดอร์และรายการสินค้า",
    description: "รวมออเดอร์ทั้งหมดที่ตรงตามช่วงวันที่ + รายการสินค้าย่อยในแต่ละออเดอร์ + ยอดรายเดือน",
    sheets: "สรุป · ออเดอร์ · รายการสินค้า · รายเดือน",
    usesDate: true,
  },
  {
    id: "customers",
    title: "รายชื่อลูกค้าและเกรด",
    description: "ฐานลูกค้าทั้งหมด พร้อมเกรดราคา เกรดคุย เกรดเร่งด่วน ยอดซื้อตลอดชีพ และสถานะยืนยันตัวตน",
    sheets: "สรุป · ลูกค้า",
    usesDate: false,
  },
  {
    id: "membership",
    title: "ประเมินสมาชิกลูกค้า",
    description: "ระดับสมาชิก VIP/Gold/Silver/Member ความถี่การซื้อ แบรนด์ยอดนิยม และคะแนนประเมิน 0–100",
    sheets: "สรุป · ระดับสมาชิก · ความถี่การซื้อ · แบรนด์ยอดนิยม · รายชื่อและคะแนน",
    usesDate: false,
  },
  {
    id: "products",
    title: "สินค้า ราคา ต้นทุน และสต็อก",
    description: "รายการสินค้าทั้งหมด พร้อมราคาตั้ง ต้นทุน (เฉพาะ Owner) กำไร% สต็อกคงเหลือ และยอดขาย",
    sheets: "สรุป · สินค้า",
    usesDate: false,
  },
  {
    id: "payments",
    title: "รับชำระและคืนเงิน",
    description: "สมุดรับชำระตามช่วงวันที่ พร้อมสรุปยอดสุทธิแยกตามวิธีชำระ",
    sheets: "สรุป · รับชำระ · สรุปตามวิธีชำระ",
    usesDate: true,
  },
  {
    id: "dispositions",
    title: "แชทที่ไม่ปิดการขาย",
    description: "รายการแชทที่คุยแล้วไม่จบยอด พร้อมประเภท สาเหตุ และยอดเงินที่เกี่ยวข้อง",
    sheets: "สรุป · แชทไม่ปิดการขาย",
    usesDate: true,
  },
  {
    id: "reports-overview",
    title: "รายงาน: ภาพรวม",
    description: "ตัวเลขสรุปภาพรวม ยอดรายเดือน ช่องทางส่ง เกรดลูกค้า และลูกค้าชั้นนำ",
    sheets: "สรุป · รายเดือน · ช่องทางส่ง · เกรดลูกค้า · ลูกค้าชั้นนำ",
    usesDate: true,
  },
  {
    id: "reports-sales",
    title: "รายงาน: ยอดขายและเวลา",
    description: "ยอดขายรายเดือนและยอดขายรายวันจาก Heatmap (พร้อมออเดอร์และรายได้)",
    sheets: "สรุป · รายเดือน · ยอดขายรายวัน",
    usesDate: true,
  },
  {
    id: "reports-products",
    title: "รายงาน: สินค้าและหมวดหมู่",
    description: "ยอดขายแยกตามหมวดหมู่และแบรนด์ (พร้อมต้นทุน/กำไรสำหรับ Owner)",
    sheets: "สรุป · ยอดขายตามหมวดและแบรนด์",
    usesDate: true,
  },
  {
    id: "reports-customers",
    title: "รายงาน: ลูกค้าและเกรด",
    description: "อันดับลูกค้าชั้นนำและสรุปจำนวนลูกค้า/รายได้ตามเกรดแต่ละมิติ",
    sheets: "สรุป · ลูกค้าชั้นนำ · เกรดลูกค้า",
    usesDate: true,
  },
  {
    id: "reports-channels",
    title: "รายงาน: ช่องทางและจัดส่ง",
    description: "จำนวนออเดอร์และรายได้แยกตามช่องทางการจัดส่ง",
    sheets: "สรุป · ช่องทางส่ง",
    usesDate: true,
  },
];

export default function ExportsPage() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && ALLOWED_ROLES.includes(role);

  const [format, setFormat] = useState<ExportFormat>("xlsx");
  const [preset, setPreset] = useState<RangePreset>("all");
  const [customFrom, setCustomFrom] = useState(toDateInput(daysAgo(29)));
  const [customTo, setCustomTo] = useState(toDateInput(new Date()));
  const [busyModule, setBusyModule] = useState<ExportModule | null>(null);
  const [lastDownloaded, setLastDownloaded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const range = useMemo(
    () =>
      preset === "all"
        ? { from: "", to: "" }
        : resolveRange(preset, customFrom, customTo),
    [preset, customFrom, customTo],
  );

  async function handleExport(module: ExportModule) {
    setBusyModule(module);
    setError(null);
    try {
      const meta = MODULES.find((m) => m.id === module);
      const params =
        module === "all" || meta?.usesDate
          ? { from: range.from || undefined, to: range.to || undefined }
          : undefined;
      const filename = await downloadExport(module, format, params);
      setLastDownloaded(filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ส่งออกไฟล์ไม่สำเร็จ");
    } finally {
      setBusyModule(null);
    }
  }

  if (!allowed) {
    return (
      <div className="space-y-4">
        <PageHeader title="ศูนย์ส่งออกข้อมูล" description="ดาวน์โหลดข้อมูลและรายงานในรูปแบบ Excel และ JSON" />
        <NoAccess
          title="ไม่มีสิทธิ์ส่งออกข้อมูล"
          description="หน้านี้เปิดให้เฉพาะ owner, admin และ manager เท่านั้น"
        />
      </div>
    );
  }

  return (
    <div id="exports-page" className="space-y-4">
      <PageHeader
        title="ศูนย์ส่งออกข้อมูล"
        description="เลือกช่วงวันที่ รูปแบบไฟล์ (Excel .xlsx หรือ JSON) และโมดูลที่ต้องการส่งออกข้อมูลครบทุกแถวไม่ติดหน้า"
      />

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-2">
              <span className="text-[13px] font-medium text-muted-foreground">ช่วงวันที่ข้อมูล</span>
              <div className="flex flex-wrap gap-1.5">
                {(["7d", "30d", "month", "year", "all"] as RangePreset[]).map((p) => {
                  const active = preset === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setPreset(p);
                        if (p === "all") {
                          setCustomFrom("");
                          setCustomTo("");
                        } else {
                          const r = resolveRange(p, "", "");
                          setCustomFrom(r.from);
                          setCustomTo(r.to);
                        }
                      }}
                      className={cn(
                        "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
                      )}
                    >
                      {rangePresetLabels[p]}
                    </button>
                  );
                })}
              </div>

              <div className="grid max-w-md grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                <DatePicker
                  id="exports-date-from"
                  aria-label="ตั้งแต่วันที่"
                  placeholder="เริ่มต้น"
                  clearable
                  className="h-9 text-xs"
                  value={customFrom}
                  onChange={(value) => {
                    setPreset("custom");
                    setCustomFrom(value);
                  }}
                />
                <DatePicker
                  id="exports-date-to"
                  aria-label="ถึงวันที่"
                  placeholder="สิ้นสุด"
                  clearable
                  className="h-9 text-xs"
                  value={customTo}
                  minDate={customFrom || undefined}
                  onChange={(value) => {
                    setPreset("custom");
                    setCustomTo(value);
                  }}
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-[13px] font-medium text-muted-foreground">รูปแบบไฟล์</span>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <button
                  type="button"
                  onClick={() => setFormat("xlsx")}
                  className={cn(
                    "inline-flex h-10 items-center justify-center gap-2 rounded-md border px-4 text-sm font-medium transition-colors",
                    format === "xlsx"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-foreground hover:bg-accent",
                  )}
                >
                  <RiFileExcel2Line className="h-4 w-4" aria-hidden />
                  Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => setFormat("json")}
                  className={cn(
                    "inline-flex h-10 items-center justify-center gap-2 rounded-md border px-4 text-sm font-medium transition-colors",
                    format === "json"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-foreground hover:bg-accent",
                  )}
                >
                  <RiFileCodeLine className="h-4 w-4" aria-hidden />
                  JSON (.json)
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/25 bg-primary/5 p-3.5">
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold text-foreground">
                ส่งออกรวมทั้งระบบ (Master Workbook)
              </p>
              <p className="text-xs text-muted-foreground">
                รวมออเดอร์, รายการสินค้า, รายเดือน, ลูกค้า, สินค้า, รับชำระ, แชทไม่ปิดการขาย และช่องทางส่งในไฟล์เดียว
              </p>
            </div>
            <Button
              type="button"
              disabled={busyModule !== null}
              onClick={() => handleExport("all")}
              className="h-10 gap-2 px-5"
            >
              {busyModule === "all" ? (
                <RiLoader4Line className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <RiDownload2Line className="h-4 w-4" aria-hidden />
              )}
              ดาวน์โหลดทั้งหมด ({format.toUpperCase()})
            </Button>
          </div>

          {lastDownloaded ? (
            <p className="flex items-center gap-1.5 text-xs text-[#284231] dark:text-[#8FB098]">
              <RiCheckLine className="h-4 w-4 shrink-0" aria-hidden />
              ดาวน์โหลดสำเร็จ: <span className="font-mono">{lastDownloaded}</span>
            </p>
          ) : null}
          {error ? (
            <p className="text-xs text-destructive">{error}</p>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MODULES.map((mod) => {
          const isBusy = busyModule === mod.id;
          return (
            <Card key={mod.id} className="flex h-full flex-col justify-between">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">{mod.title}</CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  {mod.description}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 pt-2">
                <p className="rounded-md bg-muted/50 px-2.5 py-1.5 text-[11px] text-muted-foreground">
                  ชีต: {mod.sheets}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busyModule !== null}
                  onClick={() => handleExport(mod.id)}
                  className="h-9 w-full gap-1.5"
                >
                  {isBusy ? (
                    <RiLoader4Line className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <RiDownload2Line className="h-4 w-4" aria-hidden />
                  )}
                  ส่งออก {format === "xlsx" ? "Excel (.xlsx)" : "JSON (.json)"}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
