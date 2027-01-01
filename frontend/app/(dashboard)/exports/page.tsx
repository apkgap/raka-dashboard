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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

const ALLOWED_ROLES = ["owner", "admin", "manager"];

type ModuleMeta = {
  id: ExportModule;
  group: "core" | "reports";
  title: string;
  description: string;
  sheets: string;
  usesDate: boolean;
};

const MODULES: ModuleMeta[] = [
  {
    id: "orders",
    group: "core",
    title: "ออเดอร์และรายการสินค้า",
    description: "รวมออเดอร์ทั้งหมดที่ตรงตามช่วงวันที่ + รายการสินค้าย่อยในแต่ละออเดอร์ + ยอดรายเดือน",
    sheets: "สรุป · ออเดอร์ · รายการสินค้า · รายเดือน",
    usesDate: true,
  },
  {
    id: "customers",
    group: "core",
    title: "รายชื่อลูกค้าและเกรด",
    description: "ฐานลูกค้าทั้งหมด พร้อมเกรดราคา เกรดคุย เกรดเร่งด่วน ยอดซื้อตลอดชีพ และสถานะยืนยันตัวตน",
    sheets: "สรุป · ลูกค้า",
    usesDate: false,
  },
  {
    id: "membership",
    group: "core",
    title: "ประเมินสมาชิกลูกค้า",
    description: "ระดับสมาชิก VIP/Gold/Silver/Member ความถี่การซื้อ แบรนด์ยอดนิยม และคะแนนประเมิน 0–100",
    sheets: "สรุป · ระดับสมาชิก · ความถี่การซื้อ · แบรนด์ยอดนิยม · รายชื่อและคะแนน",
    usesDate: false,
  },
  {
    id: "products",
    group: "core",
    title: "สินค้า ราคา ต้นทุน และสต็อก",
    description: "รายการสินค้าทั้งหมด พร้อมราคาตั้ง ต้นทุน (เฉพาะ Owner) กำไร% สต็อกคงเหลือ และยอดขาย",
    sheets: "สรุป · สินค้า",
    usesDate: false,
  },
  {
    id: "payments",
    group: "core",
    title: "รับชำระและคืนเงิน",
    description: "สมุดรับชำระตามช่วงวันที่ พร้อมสรุปยอดสุทธิแยกตามวิธีชำระ",
    sheets: "สรุป · รับชำระ · สรุปตามวิธีชำระ",
    usesDate: true,
  },
  {
    id: "dispositions",
    group: "core",
    title: "แชทที่ไม่ปิดการขาย",
    description: "รายการแชทที่คุยแล้วไม่จบยอด พร้อมประเภท สาเหตุ และยอดเงินที่เกี่ยวข้อง",
    sheets: "สรุป · แชทไม่ปิดการขาย",
    usesDate: true,
  },
  {
    id: "reports-overview",
    group: "reports",
    title: "รายงาน: ภาพรวม",
    description: "ตัวเลขสรุปภาพรวม ยอดรายเดือน ช่องทางส่ง เกรดลูกค้า และลูกค้าชั้นนำ",
    sheets: "สรุป · รายเดือน · ช่องทางส่ง · เกรดลูกค้า · ลูกค้าชั้นนำ",
    usesDate: true,
  },
  {
    id: "reports-sales",
    group: "reports",
    title: "รายงาน: ยอดขายและเวลา",
    description: "ยอดขายรายเดือนและยอดขายรายวันจาก Heatmap (พร้อมออเดอร์และรายได้)",
    sheets: "สรุป · รายเดือน · ยอดขายรายวัน",
    usesDate: true,
  },
  {
    id: "reports-products",
    group: "reports",
    title: "รายงาน: สินค้าและหมวดหมู่",
    description: "ยอดขายแยกตามหมวดหมู่และแบรนด์ (พร้อมต้นทุน/กำไรสำหรับ Owner)",
    sheets: "สรุป · ยอดขายตามหมวดและแบรนด์",
    usesDate: true,
  },
  {
    id: "reports-customers",
    group: "reports",
    title: "รายงาน: ลูกค้าและเกรด",
    description: "อันดับลูกค้าชั้นนำและสรุปจำนวนลูกค้า/รายได้ตามเกรดแต่ละมิติ",
    sheets: "สรุป · ลูกค้าชั้นนำ · เกรดลูกค้า",
    usesDate: true,
  },
  {
    id: "reports-channels",
    group: "reports",
    title: "รายงาน: ช่องทางและจัดส่ง",
    description: "จำนวนออเดอร์และรายได้แยกตามช่องทางการจัดส่ง",
    sheets: "สรุป · ช่องทางส่ง",
    usesDate: true,
  },
];

type CustomSheetOption = {
  id: string;
  group: "orders" | "customers" | "products" | "reports";
  title: string;
  description: string;
  usesDate: boolean;
};

const CUSTOM_SHEET_GROUPS: { id: CustomSheetOption["group"]; label: string }[] = [
  { id: "orders", label: "ออเดอร์และรับชำระ" },
  { id: "customers", label: "ลูกค้าและสมาชิก" },
  { id: "products", label: "สินค้า" },
  { id: "reports", label: "รายงานและยอดสรุป" },
];

const CUSTOM_SHEETS: CustomSheetOption[] = [
  // ออเดอร์และรับชำระ
  {
    id: "orders_list",
    group: "orders",
    title: "ออเดอร์",
    description: "เลขออเดอร์, วันที่ขาย, ลูกค้า, เกรด, ช่องทางส่ง, ยอดขาย, ชำระแล้ว, ต้นทุน/กำไร (Owner) และสถานะ",
    usesDate: true,
  },
  {
    id: "order_items",
    group: "orders",
    title: "รายการสินค้าในออเดอร์",
    description: "รายการสินค้าย่อยทุกบรรทัดในแต่ละออเดอร์ พร้อมจำนวน ราคาขาย และต้นทุน ณ วันขาย",
    usesDate: true,
  },
  {
    id: "payments_list",
    group: "orders",
    title: "รับชำระและคืนเงิน",
    description: "สมุดบันทึกรับชำระและคืนเงินแต่ละรายการตามช่วงวันที่",
    usesDate: true,
  },
  {
    id: "payments_summary",
    group: "orders",
    title: "สรุปตามวิธีชำระ",
    description: "ยอดรับชำระสุทธิและจำนวนรายการแยกตามวิธีชำระเงิน",
    usesDate: true,
  },
  {
    id: "dispositions_list",
    group: "orders",
    title: "แชทที่ไม่ปิดการขาย",
    description: "รายการแชทที่คุยแล้วไม่จบยอด พร้อมประเภท สาเหตุ และยอดเงินที่เกี่ยวข้อง",
    usesDate: true,
  },
  // ลูกค้าและสมาชิก
  {
    id: "customers_list",
    group: "customers",
    title: "รายชื่อลูกค้า",
    description: "ข้อมูลลูกค้าทั้งหมด พร้อมเกรดราคา/คุย/เร่งด่วน ยอดซื้อตลอดชีพ และสถานะยืนยันตัวตน",
    usesDate: false,
  },
  {
    id: "membership_tiers",
    group: "customers",
    title: "ระดับสมาชิก",
    description: "สรุปจำนวนลูกค้าและรายได้แยกตามระดับ VIP / Gold / Silver / Member",
    usesDate: false,
  },
  {
    id: "membership_frequency",
    group: "customers",
    title: "ความถี่การซื้อ",
    description: "จำนวนลูกค้าแยกตามจำนวนครั้งที่กลับมาซื้อซ้ำ",
    usesDate: false,
  },
  {
    id: "membership_brands",
    group: "customers",
    title: "แบรนด์ยอดนิยม",
    description: "สรุปแบรนด์ที่ลูกค้าซื้อบ่อยที่สุดและยอดขายรวม",
    usesDate: false,
  },
  {
    id: "membership_scores",
    group: "customers",
    title: "รายชื่อและคะแนนสมาชิก",
    description: "คะแนนประเมินสมาชิกรายคน (0–100) พร้อมระดับสมาชิกและยอดสะสม",
    usesDate: false,
  },
  // สินค้า
  {
    id: "products_list",
    group: "products",
    title: "รายการสินค้า",
    description: "ข้อมูลสินค้า SKU แบรนด์ หมวดหมู่ ราคาตั้ง ต้นทุน/กำไร% (Owner) สต็อกคงเหลือ และยอดขาย",
    usesDate: false,
  },
  // รายงานและยอดสรุป
  {
    id: "report_monthly",
    group: "reports",
    title: "สรุปรายเดือน",
    description: "จำนวนออเดอร์ ยอดขาย ต้นทุน และกำไรสุทธิรายเดือน",
    usesDate: true,
  },
  {
    id: "report_daily",
    group: "reports",
    title: "ยอดขายรายวัน",
    description: "จำนวนออเดอร์และยอดขายรายวันจาก Heatmap",
    usesDate: true,
  },
  {
    id: "report_categories",
    group: "reports",
    title: "ยอดขายตามหมวดและแบรนด์",
    description: "สรุปจำนวนชิ้น รายได้ ต้นทุน และกำไรแยกตามหมวดหมู่และแบรนด์",
    usesDate: true,
  },
  {
    id: "report_channels",
    group: "reports",
    title: "ช่องทางส่ง",
    description: "จำนวนออเดอร์และรายได้แยกตามช่องทางการจัดส่ง",
    usesDate: true,
  },
  {
    id: "report_grades",
    group: "reports",
    title: "เกรดลูกค้า",
    description: "สรุปจำนวนลูกค้าและรายได้ตามเกรดแต่ละมิติ",
    usesDate: true,
  },
  {
    id: "report_top_customers",
    group: "reports",
    title: "ลูกค้าชั้นนำ",
    description: "อันดับลูกค้าที่มียอดซื้อสูงสุดในช่วงวันที่ที่เลือก",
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
  const [busyModule, setBusyModule] = useState<ExportModule | "custom" | null>(null);
  const [customProgress, setCustomProgress] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>(["orders_list", "order_items", "customers_list", "products_list"]);
  const [lastDownloaded, setLastDownloaded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const range = useMemo(
    () =>
      preset === "all"
        ? { from: "", to: "" }
        : resolveRange(preset, customFrom, customTo),
    [preset, customFrom, customTo],
  );

  function toggleModule(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleGroup(ids: string[]) {
    const allSelected = ids.every((id) => selected.includes(id));
    if (allSelected) {
      setSelected((prev) => prev.filter((id) => !ids.includes(id)));
      return;
    }
    setSelected((prev) => Array.from(new Set([...prev, ...ids])));
  }

  async function handleExport(module: ExportModule) {
    setBusyModule(module);
    setError(null);
    setCustomProgress(null);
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

  async function handleCustomExport() {
    if (selected.length === 0) {
      setError("กรุณาเลือกอย่างน้อย 1 ส่วนที่ต้องการส่งออก");
      return;
    }
    setBusyModule("custom");
    setError(null);
    setCustomProgress(null);

    try {
      const ordered = CUSTOM_SHEETS.filter((s) => selected.includes(s.id));
      setCustomProgress(`กำลังสร้างไฟล์รวม (${ordered.length} ชีต)...`);
      const filename = await downloadExport("custom", format, {
        sheets: ordered.map((s) => s.id).join(","),
        from: range.from || undefined,
        to: range.to || undefined,
      });
      setLastDownloaded(`${filename} (${ordered.length} ชีต)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ส่งออกไฟล์ที่เลือกไม่สำเร็จ");
    } finally {
      setBusyModule(null);
      setCustomProgress(null);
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

          {customProgress ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <RiLoader4Line className="h-4 w-4 animate-spin shrink-0" aria-hidden />
              {customProgress}
            </p>
          ) : null}
          {lastDownloaded ? (
            <p className="flex items-center gap-1.5 text-xs text-[#284231] dark:text-[#8FB098]">
              <RiCheckLine className="h-4 w-4 shrink-0" aria-hidden />
              ดาวน์โหลดสำเร็จ: <span className="font-mono break-all">{lastDownloaded}</span>
            </p>
          ) : null}
          {error ? (
            <p className="text-xs text-destructive">{error}</p>
          ) : null}
        </CardContent>
      </Card>

      <Tabs defaultValue="custom" className="space-y-4">
        <TabsList id="exports-tabs-list" className="inline-flex h-auto w-full flex-wrap justify-start gap-1 sm:w-auto">
          <TabsTrigger
            id="exports-tab-custom"
            value="custom"
            className="flex-1 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:flex-none sm:text-sm"
          >
            เลือกส่งออกเอง (Checkbox)
          </TabsTrigger>
          <TabsTrigger
            id="exports-tab-summary"
            value="summary"
            className="flex-1 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:flex-none sm:text-sm"
          >
            สรุปตามหมวด (แบบเดิม)
          </TabsTrigger>
        </TabsList>

        <TabsContent value="custom" className="space-y-4">
          <Card id="exports-custom-card">
            <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                  เลือกรายการที่ต้องการส่งออก (1 ชีต = 1 ช่อง)
                  <Badge variant="secondary" className="tabular-nums">
                    เลือกแล้ว {selected.length}/{CUSTOM_SHEETS.length}
                  </Badge>
                </CardTitle>
                <CardDescription className="text-xs">
                  {format === "json"
                    ? "ส่งออกเป็น JSON จะรวมเฉพาะรายการที่ติ๊กไว้ในไฟล์เดียว"
                    : "ส่งออกเป็น Excel (.xlsx) จะรวมเฉพาะชีตที่ติ๊กไว้ในไฟล์เดียว พร้อมหน้าสรุปรวม"}
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="font-normal"
                  onClick={() => setSelected(CUSTOM_SHEETS.map((s) => s.id))}
                >
                  เลือกทั้งหมด
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="font-normal"
                  onClick={() => setSelected([])}
                >
                  ล้างทั้งหมด
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              {CUSTOM_SHEET_GROUPS.map((group) => {
                const items = CUSTOM_SHEETS.filter((s) => s.group === group.id);
                const groupIds = items.map((s) => s.id);
                const allChecked = groupIds.every((id) => selected.includes(id));
                return (
                  <div key={group.id} className="space-y-2.5">
                    <div className="flex items-center justify-between border-b pb-1.5">
                      <h3 className="text-sm font-semibold text-foreground">
                        {group.label}{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          ({groupIds.filter((id) => selected.includes(id)).length}/{items.length})
                        </span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => toggleGroup(groupIds)}
                        className="text-xs font-normal text-primary hover:underline"
                      >
                        {allChecked ? "ยกเลิกหมวดนี้" : "เลือกทั้งหมวด"}
                      </button>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {items.map((sheet) => {
                        const checked = selected.includes(sheet.id);
                        return (
                          <label
                            key={sheet.id}
                            htmlFor={`export-check-${sheet.id}`}
                            className={cn(
                              "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                              checked
                                ? "border-primary bg-primary/5"
                                : "border-border bg-card hover:bg-muted/40",
                            )}
                          >
                            <input
                              id={`export-check-${sheet.id}`}
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleModule(sheet.id)}
                              className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                            />
                            <div className="min-w-0 space-y-1">
                              <p className="text-sm font-medium leading-snug text-foreground">
                                {sheet.title}
                              </p>
                              <p className="text-[11px] leading-relaxed text-muted-foreground">
                                {sheet.description}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground">
                  ช่วงวันที่:{" "}
                  <span className="font-medium text-foreground">
                    {range.from || range.to
                      ? `${range.from || "เริ่มต้น"} ถึง ${range.to || "ปัจจุบัน"}`
                      : "ตลอดกาล"}
                  </span>
                </p>
                <Button
                  id="exports-custom-submit"
                  type="button"
                  disabled={busyModule !== null || selected.length === 0}
                  onClick={() => void handleCustomExport()}
                  className="h-10 gap-2 px-5"
                >
                  {busyModule === "custom" ? (
                    <RiLoader4Line className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <RiDownload2Line className="h-4 w-4" aria-hidden />
                  )}
                  ส่งออกที่เลือก ({selected.length} ส่วน · {format.toUpperCase()})
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="summary" className="space-y-4">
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
        </TabsContent>
      </Tabs>
    </div>
  );
}
