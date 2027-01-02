"use client";

import { useMemo, useState } from "react";
import {
  RiCheckLine,
  RiShoppingBag3Line,
  RiGroupLine,
  RiBox3Line,
  RiBarChartBoxLine,
  RiArrowDownSLine,
  RiFileList3Line,
  RiCalendarLine,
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
import { resolveRange, isRangeInvalid } from "@/lib/date-range";
import { formatDate, daysAgo, toDateInput } from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import {
  rangePresetLabels,
  type RangePreset,
} from "@/components/dashboard/date-range-filter";
import { NoAccess } from "@/components/dashboard/no-access";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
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
    description: "รวมออเดอร์ตามช่วงวันที่ รายการสินค้า และยอดรายเดือน",
    sheets: "สรุป · ออเดอร์ · รายการสินค้า · รายเดือน",
    usesDate: true,
  },
  {
    id: "customers",
    group: "core",
    title: "รายชื่อลูกค้าและเกรด",
    description:
      "ฐานลูกค้าทั้งหมด พร้อมเกรดราคา เกรดคุย เกรดเร่งด่วน ยอดซื้อตลอดชีพ และสถานะยืนยันตัวตน",
    sheets: "สรุป · ลูกค้า",
    usesDate: false,
  },
  {
    id: "membership",
    group: "core",
    title: "ประเมินสมาชิกลูกค้า",
    description:
      "ระดับสมาชิก VIP/Gold/Silver/Member ความถี่การซื้อ แบรนด์ยอดนิยม และคะแนนประเมิน 0–100",
    sheets: "สรุป · ระดับสมาชิก · ความถี่การซื้อ · แบรนด์ยอดนิยม · รายชื่อและคะแนน",
    usesDate: false,
  },
  {
    id: "products",
    group: "core",
    title: "สินค้า ราคา ต้นทุน และสต็อก",
    description:
      "รายการสินค้าทั้งหมด พร้อมราคาตั้ง ต้นทุน (เฉพาะ Owner) กำไร% สต็อกคงเหลือ และยอดขาย",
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

const CUSTOM_SHEET_GROUPS: { id: CustomSheetOption["group"]; label: string }[] =
  [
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
    description:
      "เลขออเดอร์, วันที่ขาย, ลูกค้า, เกรด, ช่องทางส่ง, ยอดขาย, ชำระแล้ว, ต้นทุน/กำไร (Owner) และสถานะ",
    usesDate: true,
  },
  {
    id: "order_items",
    group: "orders",
    title: "รายการสินค้าในออเดอร์",
    description:
      "รายการสินค้าย่อยทุกบรรทัดในแต่ละออเดอร์ พร้อมจำนวน ราคาขาย และต้นทุน ณ วันขาย",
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
    description:
      "ข้อมูลลูกค้าทั้งหมด พร้อมเกรดราคา/คุย/เร่งด่วน ยอดซื้อตลอดชีพ และสถานะยืนยันตัวตน",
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
    description:
      "ข้อมูลสินค้า SKU แบรนด์ หมวดหมู่ ราคาตั้ง ต้นทุน/กำไร% (Owner) สต็อกคงเหลือ และยอดขาย",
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

const groupIcons = {
  orders: RiShoppingBag3Line,
  customers: RiGroupLine,
  products: RiBox3Line,
  reports: RiBarChartBoxLine,
};
const modes = [
  { id: "custom", label: "เลือกเอง" },
  { id: "category", label: "ตามหมวด" },
  { id: "all", label: "ไฟล์รวม" },
] as const;
const masterSheets = [
  "ออเดอร์",
  "รายการสินค้า",
  "ยอดรายเดือน",
  "ลูกค้า",
  "สินค้า",
  "รับชำระและคืนเงิน",
  "สรุปตามวิธีชำระ",
  "แชทที่ไม่ปิดการขาย",
  "ช่องทางส่ง",
];

export default function ExportsPage() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && ALLOWED_ROLES.includes(role);

  const [mode, setMode] = useState<(typeof modes)[number]["id"]>("custom");
  const [category, setCategory] = useState(MODULES[0]);
  const [format, setFormat] = useState<ExportFormat>("xlsx");
  const [preset, setPreset] = useState<RangePreset>("all");
  const [customFrom, setCustomFrom] = useState(toDateInput(daysAgo(29)));
  const [customTo, setCustomTo] = useState(toDateInput(new Date()));
  const [busyModule, setBusyModule] = useState<ExportModule | "custom" | null>(
    null,
  );
  const [customProgress, setCustomProgress] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([
    "orders_list",
    "order_items",
    "customers_list",
    "products_list",
  ]);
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
    setLastDownloaded(null);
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
    setLastDownloaded(null);
    setBusyModule("custom");
    setError(null);
    setCustomProgress(null);

    try {
      const ordered = CUSTOM_SHEETS.filter((s) => selected.includes(s.id));
      setCustomProgress(`กำลังเตรียม ${ordered.length} ชุดข้อมูล…`);
      const filename = await downloadExport("custom", format, {
        sheets: ordered.map((s) => s.id).join(","),
        from: range.from || undefined,
        to: range.to || undefined,
      });
      setLastDownloaded(filename);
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
        <PageHeader
          title="ศูนย์ส่งออกข้อมูล"
          description="ดาวน์โหลดข้อมูลและรายงานในรูปแบบ Excel และ JSON"
        />
        <NoAccess
          title="ไม่มีสิทธิ์ส่งออกข้อมูล"
          description="หน้านี้เปิดให้เฉพาะ owner, admin และ manager เท่านั้น"
        />
      </div>
    );
  }

  const chosen = CUSTOM_SHEETS.filter((item) => selected.includes(item.id));
  const usesDate =
    mode === "custom"
      ? chosen.some((item) => item.usesDate)
      : mode === "all" || category.usesDate;
  const invalid = usesDate && isRangeInvalid(preset, customFrom, customTo);
  const busy = busyModule !== null;
  const summary =
    mode === "custom"
      ? chosen.length + " ชุดข้อมูล"
      : mode === "all"
        ? "ไฟล์รวมของร้าน"
        : category.title;
  const dateLabel =
    !usesDate || preset === "all"
      ? "ทุกช่วงเวลา"
      : invalid
        ? "ตรวจสอบช่วงวันที่"
        : formatDate(range.from) + " – " + formatDate(range.to);
  const canDownload =
    !busy && !invalid && (mode !== "custom" || selected.length > 0);
  const download = (
    <Button
      data-testid="export-download"
      disabled={!canDownload}
      onClick={() => {
        if (!canDownload) return;
        if (mode === "custom") void handleCustomExport();
        else void handleExport(mode === "all" ? "all" : category.id);
      }}
      className="h-12 w-full gap-2 rounded-lg bg-[#1f3123] text-base text-[#f0e3c2] hover:bg-[#2b432f] dark:bg-[#344c34]"
    >
      {busy ? (
        <>
          <RiLoader4Line className="size-5 animate-spin" />
          {customProgress || "กำลังสร้างไฟล์…"}
        </>
      ) : (
        <>
          <RiDownload2Line className="size-5" />
          ดาวน์โหลด {format === "xlsx" ? "Excel" : "JSON"}
        </>
      )}
    </Button>
  );
  const feedback = error ? (
    <p
      role="alert"
      className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive [overflow-wrap:anywhere]"
    >
      {error}
    </p>
  ) : lastDownloaded ? (
    <p
      role="status"
      className="flex items-start gap-2 rounded-lg bg-muted p-3 text-xs [overflow-wrap:anywhere]"
    >
      <RiCheckLine className="size-4 shrink-0" />
      ดาวน์โหลดล่าสุด {lastDownloaded}
    </p>
  ) : null;
  return (
    <div id="exports-page" className="space-y-5">
      <PageHeader
        title="ส่งออกข้อมูล"
        description="เลือกข้อมูลเพื่อดาวน์โหลดเป็น Excel หรือ JSON"
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_21rem]">
        <section className="min-w-0 space-y-4">
          <div
            role="group"
            aria-label="วิธีส่งออก"
            className="grid grid-cols-3 rounded-xl border bg-card p-1"
          >
            {modes.map((item) => (
              <button
                type="button"
                key={item.id}
                aria-pressed={item.id === mode}
                disabled={busy}
                onClick={() => {
                  setMode(item.id);
                  setError(null);
                }}
                className="rounded-lg py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted aria-pressed:bg-[#1f3123] aria-pressed:text-[#f0e3c2] dark:aria-pressed:bg-[#344c34]"
              >
                {item.label}
              </button>
            ))}
          </div>
          <fieldset disabled={busy} className="min-w-0 space-y-3">
            {mode === "custom" ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <h2 className="font-semibold">
                    เลือกข้อมูล{" "}
                    <span className="ml-1 text-sm font-normal text-muted-foreground">
                      {selected.length}/{CUSTOM_SHEETS.length}
                    </span>
                  </h2>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="px-2 text-xs"
                      onClick={() =>
                        setSelected(CUSTOM_SHEETS.map((s) => s.id))
                      }
                    >
                      เลือกทั้งหมด
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="px-2 text-xs text-muted-foreground"
                      disabled={!selected.length}
                      onClick={() => setSelected([])}
                    >
                      ล้างทั้งหมด
                    </Button>
                  </div>
                </div>
                {CUSTOM_SHEET_GROUPS.map((group) => {
                  const Icon = groupIcons[group.id];
                  const items = CUSTOM_SHEETS.filter(
                    (s) => s.group === group.id,
                  );
                  const ids = items.map((s) => s.id);
                  const count = ids.filter((id) =>
                    selected.includes(id),
                  ).length;
                  return (
                    <details
                      key={group.id}
                      open={group.id === "orders"}
                      className="group rounded-xl border bg-card"
                    >
                      <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-xl p-3 sm:p-4 [&::-webkit-details-marker]:hidden">
                        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#e3ead9] text-[#30462d] dark:bg-[#2d392c] dark:text-[#dce6ce]">
                          <Icon className="size-5" />
                        </span>
                        <span className="flex-1 text-sm font-semibold sm:text-base">
                          {group.label}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-1 text-xs tabular-nums",
                            count
                              ? "bg-primary/10 text-primary"
                              : "text-muted-foreground",
                          )}
                        >
                          {count}/{items.length}
                        </span>
                        <RiArrowDownSLine className="size-5 text-muted-foreground group-open:rotate-180" />
                      </summary>
                      <div className="mx-4 flex items-center justify-between border-t py-1 text-xs text-muted-foreground">
                        <span>
                          {items[0].usesDate ? "ตามช่วงวันที่" : "ทุกช่วงเวลา"}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="px-2 text-xs text-primary"
                          onClick={() => toggleGroup(ids)}
                        >
                          {count === items.length ? "ยกเลิกหมวดนี้" : "เลือกทั้งหมวด"}
                        </Button>
                      </div>
                      <div className="divide-y px-4 pb-2">
                        {items.map((sheet) => (
                          <label
                            key={sheet.id}
                            className="flex cursor-pointer items-start gap-3 py-3"
                          >
                            <input
                              type="checkbox"
                              checked={selected.includes(sheet.id)}
                              onChange={() => toggleModule(sheet.id)}
                              className="mt-0.5 size-4 shrink-0 accent-[#36583c] dark:[color-scheme:dark]"
                            />
                            <span>
                              <span className="block text-sm font-medium">
                                {sheet.title}
                              </span>
                              <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                                {sheet.description}
                              </span>
                            </span>
                          </label>
                        ))}
                      </div>
                    </details>
                  );
                })}
              </>
            ) : mode === "category" ? (
              <>
                {(["core", "reports"] as const).map((g) => (
                  <Card key={g} className="divide-y px-4 shadow-none">
                    <h2 className="py-4 font-semibold">
                      {g === "core" ? "ข้อมูลร้าน" : "รายงาน"}
                    </h2>
                    {MODULES.filter((m) => m.group === g).map((m) => (
                      <label
                        key={m.id}
                        className="flex cursor-pointer items-start gap-3 py-3"
                      >
                        <input
                          type="radio"
                          name="export-category"
                          checked={category.id === m.id}
                          onChange={() => setCategory(m)}
                          className="mt-1 size-4 shrink-0 accent-[#36583c]"
                        />
                        <span>
                          <span className="block text-sm font-medium">
                            {m.title}
                          </span>
                          <span className="block text-xs leading-relaxed text-muted-foreground">
                            {m.description}
                          </span>
                          {category.id === m.id && (
                            <span className="mt-2 block rounded-md bg-muted p-2 text-xs">
                              {m.sheets}
                            </span>
                          )}
                        </span>
                      </label>
                    ))}
                  </Card>
                ))}
              </>
            ) : (
              <Card className="space-y-4 p-5 shadow-none">
                <h2 className="text-lg font-semibold">ไฟล์รวมของร้าน</h2>
                <p className="text-sm text-muted-foreground">
                  รวมหน้าสรุปและข้อมูลต่อไปนี้ในไฟล์เดียว
                </p>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {masterSheets.map((name) => (
                    <li key={name} className="flex items-center gap-2 text-sm">
                      <RiCheckLine className="size-4 text-primary" />
                      {name}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </fieldset>
        </section>
        <Card className="min-w-0 overflow-hidden shadow-none lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
          <header className="flex items-center gap-2.5 border-b px-4 py-4 sm:px-5">
            <RiFileList3Line className="size-5" />
            <h2 className="font-semibold">ตั้งค่าไฟล์</h2>
          </header>
          <fieldset disabled={busy} className="min-w-0 space-y-5 p-4 sm:p-5">
            <div className="space-y-2">
              <h3 className="text-sm font-medium">รูปแบบไฟล์</h3>
              <div className="grid grid-cols-2 gap-2">
                {(["xlsx", "json"] as const).map((f) => {
                  const Icon = f === "xlsx" ? RiFileExcel2Line : RiFileCodeLine;
                  return (
                    <button
                      type="button"
                      key={f}
                      aria-pressed={format === f}
                      onClick={() => setFormat(f)}
                      className="flex items-center justify-center gap-2 rounded-lg border px-2 py-3 text-sm hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/5 aria-pressed:font-semibold"
                    >
                      <Icon className="size-5 text-primary" />
                      {f === "xlsx" ? "Excel" : "JSON"}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-2">
              <label
                htmlFor="export-period"
                className="flex items-center gap-2 text-sm font-medium"
              >
                <RiCalendarLine className="size-4" />
                ช่วงวันที่
              </label>
              <select
                id="export-period"
                disabled={!usesDate}
                value={usesDate ? preset : "all"}
                onChange={(e) => setPreset(e.target.value as RangePreset)}
                className="h-11 w-full rounded-lg border bg-card px-3 text-sm disabled:opacity-60"
              >
                {(["7d", "30d", "month", "year", "all", "custom"] as const).map(
                  (p) => (
                    <option key={p} value={p}>
                      {p === "all" ? "ทุกช่วงเวลา" : rangePresetLabels[p]}
                    </option>
                  ),
                )}
              </select>
              {usesDate && preset === "custom" && (
                <div className="grid gap-2">
                  <DatePicker
                    id="exports-date-from"
                    aria-label="ตั้งแต่วันที่"
                    placeholder="เริ่มต้น"
                    clearable
                    value={customFrom}
                    onChange={setCustomFrom}
                    disabled={busy}
                  />
                  <DatePicker
                    id="exports-date-to"
                    aria-label="ถึงวันที่"
                    placeholder="สิ้นสุด"
                    clearable
                    value={customTo}
                    minDate={customFrom || undefined}
                    onChange={setCustomTo}
                    disabled={busy}
                  />
                  {invalid && (
                    <p role="alert" className="text-xs text-destructive">
                      เลือกวันที่ให้ครบ โดยวันเริ่มต้นต้องไม่เกินวันสิ้นสุด
                    </p>
                  )}
                </div>
              )}
              {(mode === "all" ||
                (mode === "custom" && chosen.some((s) => !s.usesDate)) ||
                !usesDate) && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  รายชื่อและข้อมูลสมาชิก รวมถึงรายการสินค้า ใช้ทุกช่วงเวลา
                </p>
              )}
            </div>
          </fieldset>
          <div className="space-y-3 border-t bg-muted/30 p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2 text-sm font-semibold">
              <span>{summary}</span>
              <span className="font-mono text-xs text-muted-foreground">
                .{format}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">{dateLabel}</p>
            {mode === "custom" && chosen.length > 0 && (
              <details className="text-xs">
                <summary className="cursor-pointer font-medium">
                  ดูรายการที่เลือก
                </summary>
                <ul className="mt-2 max-h-36 space-y-1 overflow-auto">
                  {chosen.map((s) => (
                    <li key={s.id}>{s.title}</li>
                  ))}
                </ul>
              </details>
            )}
            <p className="text-xs leading-relaxed text-muted-foreground">
              ออเดอร์ ลูกค้า สินค้า การชำระเงิน และแชท ส่งออกได้สูงสุดชุดละ 10,000 รายการ
            </p>
            <div className="hidden space-y-2 lg:block">
              {download}
              {feedback}
            </div>
          </div>
        </Card>
      </div>
      <div className="sticky bottom-0 z-10 -mx-4 space-y-2 border-t bg-card px-4 py-3 shadow-sm md:-mx-6 lg:hidden">
        {feedback}
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="truncate font-medium">
            {summary} · {dateLabel}
          </span>
          <button
            type="button"
            className="shrink-0 text-muted-foreground underline underline-offset-2"
            onClick={() =>
              document
                .getElementById("export-period")
                ?.scrollIntoView({ block: "center" })
            }
          >
            ตั้งค่าไฟล์
          </button>
        </div>
        {download}
      </div>
    </div>
  );
}
