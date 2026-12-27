"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  RiAddLine,
  RiArrowDownSLine,
  RiPencilLine,
  RiRefreshLine,
} from "@remixicon/react";

import {
  createDimensionItem,
  getDimensions,
  updateDimensionItem,
  type CreateDimensionPayload,
  type DimensionGroupKey,
} from "@/lib/api/dimensions";
import { formatTHB } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Dimensions } from "@/types/api";
import { LoadError } from "@/components/dashboard/load-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EntitySheet } from "@/components/ui/entity-sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const percentFormatter = new Intl.NumberFormat("th-TH", {
  maximumFractionDigits: 2,
});

const riskLabels: Record<string, string> = {
  none: "ปกติ",
  watch: "ต้องระวัง",
  block: "บล็อก / เสี่ยงสูง",
};

const paymentKindLabels: Record<string, string> = {
  bank: "บัญชีธนาคาร",
  cash: "เงินสด",
  wallet: "วอลเล็ต",
  deposit: "มัดจำ",
  admin: "กลางแอดมิน",
  other: "อื่น ๆ",
};

const GRADE_KEYS = new Set<DimensionGroupKey>([
  "price_grades",
  "urgency_grades",
  "talk_grades",
]);

type DimensionFormState = {
  code: string;
  label_th: string;
  min_margin_pct: string;
  rounds_min: string;
  rounds_max: string;
  typical_discount_baht: string;
  sla_hours: string;
  risk_level: string;
  requires_prepayment: boolean;
  is_reseller: boolean;
  is_repeat: boolean;
  needs_tracking: boolean;
  kind: string;
  is_negative: boolean;
};

const EMPTY_FORM: DimensionFormState = {
  code: "",
  label_th: "",
  min_margin_pct: "0",
  rounds_min: "",
  rounds_max: "",
  typical_discount_baht: "",
  sla_hours: "24",
  risk_level: "none",
  requires_prepayment: false,
  is_reseller: false,
  is_repeat: false,
  needs_tracking: false,
  kind: "bank",
  is_negative: true,
};

type DimensionRow = {
  id: number;
  code: string;
  label: string;
  values: ReactNode[];
  form: DimensionFormState;
};

type DimensionGroup = {
  key: DimensionGroupKey;
  title: string;
  description: string;
  headers: string[];
  rows: DimensionRow[];
};

function roundsLabel(min: number | null, max: number | null): string {
  if (min === null && max === null) {
    return "-";
  }
  if (min === 0 && max === 0) {
    return "ไม่ต่อรอง";
  }
  if (max !== null && max >= 99) {
    return `${min ?? 0}+ รอบ`;
  }
  if (min === null || max === null) {
    return `${min ?? "-"}–${max ?? "-"}`;
  }
  return min === max ? `${min} รอบ` : `${min}–${max} รอบ`;
}

function yesNo(value: boolean): string {
  return value ? "ใช่" : "ไม่ใช่";
}

function buildGroups(dimensions: Dimensions): DimensionGroup[] {
  return [
    {
      key: "price_grades",
      title: "เกรดราคา",
      description:
        "ตัวกรอง price_grade ใช้รหัสนี้ พร้อม margin ขั้นต่ำและส่วนลดที่พบปกติของแต่ละเกรด",
      headers: ["Margin ขั้นต่ำ", "ช่วงรอบต่อรอง", "ส่วนลดปกติ"],
      rows: dimensions.price_grades.map((grade) => ({
        id: grade.id,
        code: grade.code,
        label: grade.label_th,
        values: [
          grade.min_margin_pct === null
            ? "-"
            : `${percentFormatter.format(grade.min_margin_pct)}%`,
          roundsLabel(grade.rounds_min, grade.rounds_max),
          grade.typical_discount_satang === null
            ? "-"
            : formatTHB(grade.typical_discount_satang),
        ],
        form: {
          ...EMPTY_FORM,
          code: grade.code,
          label_th: grade.label_th,
          min_margin_pct:
            grade.min_margin_pct === null ? "0" : String(grade.min_margin_pct),
          rounds_min: grade.rounds_min === null ? "" : String(grade.rounds_min),
          rounds_max: grade.rounds_max === null ? "" : String(grade.rounds_max),
          typical_discount_baht:
            grade.typical_discount_satang === null
              ? ""
              : String(grade.typical_discount_satang / 100),
        },
      })),
    },
    {
      key: "urgency_grades",
      title: "เกรดความเร่งด่วน",
      description:
        "ตัวกรอง urgency_grade — SLA คือชั่วโมงที่ควรตอบหรือส่งตามระดับความเร่งด่วน",
      headers: ["SLA (ชั่วโมง)"],
      rows: dimensions.urgency_grades.map((grade) => ({
        id: grade.id,
        code: grade.code,
        label: grade.label_th,
        values: [grade.sla_hours],
        form: {
          ...EMPTY_FORM,
          code: grade.code,
          label_th: grade.label_th,
          sla_hours: String(grade.sla_hours),
        },
      })),
    },
    {
      key: "talk_grades",
      title: "เกรดการคุย",
      description:
        "ตัวกรอง talk_grade — ประเมินความเสี่ยงในการคุย และเงื่อนไขการเรียกเก็บเงินก่อน",
      headers: ["ความเสี่ยง", "ต้องโอนก่อน"],
      rows: dimensions.talk_grades.map((grade) => ({
        id: grade.id,
        code: grade.code,
        label: grade.label_th,
        values: [
          riskLabels[grade.risk_level] ?? grade.risk_level,
          yesNo(grade.requires_prepayment),
        ],
        form: {
          ...EMPTY_FORM,
          code: grade.code,
          label_th: grade.label_th,
          risk_level: grade.risk_level,
          requires_prepayment: grade.requires_prepayment,
        },
      })),
    },
    {
      key: "customer_types",
      title: "ประเภทลูกค้า",
      description: "ตัวกรอง type — บอกว่านับเป็นรีเซลหรือลูกค้าซื้อซ้ำ",
      headers: ["รีเซล", "ซื้อซ้ำ"],
      rows: dimensions.customer_types.map((type) => ({
        id: type.id,
        code: type.code,
        label: type.label_th,
        values: [yesNo(type.is_reseller), yesNo(type.is_repeat)],
        form: {
          ...EMPTY_FORM,
          code: type.code,
          label_th: type.label_th,
          is_reseller: type.is_reseller,
          is_repeat: type.is_repeat,
        },
      })),
    },
    {
      key: "relationship_types",
      title: "ความสัมพันธ์",
      description: "ความสัมพันธ์ระหว่างร้านกับลูกค้า (customers.relationship_code)",
      headers: [],
      rows: dimensions.relationship_types.map((type) => ({
        id: type.id,
        code: type.code,
        label: type.label_th,
        values: [],
        form: { ...EMPTY_FORM, code: type.code, label_th: type.label_th },
      })),
    },
    {
      key: "delivery_channels",
      title: "ช่องทางจัดส่ง",
      description: "ช่องทางจัดส่งที่บันทึกกับออเดอร์",
      headers: ["ต้องมีเลขพัสดุ"],
      rows: dimensions.delivery_channels.map((channel) => ({
        id: channel.id,
        code: channel.code,
        label: channel.label_th,
        values: [yesNo(channel.needs_tracking)],
        form: {
          ...EMPTY_FORM,
          code: channel.code,
          label_th: channel.label_th,
          needs_tracking: channel.needs_tracking,
        },
      })),
    },
    {
      key: "payment_methods",
      title: "วิธีชำระเงิน",
      description: "วิธีชำระเงินที่บันทึกกับการรับชำระ",
      headers: ["ประเภท"],
      rows: dimensions.payment_methods.map((method) => ({
        id: method.id,
        code: method.code,
        label: method.label_th,
        values: [paymentKindLabels[method.kind] ?? method.kind],
        form: {
          ...EMPTY_FORM,
          code: method.code,
          label_th: method.label_th,
          kind: method.kind,
        },
      })),
    },
    {
      key: "sales_sources",
      title: "แหล่งที่มาของออเดอร์",
      description: "ที่มาของออเดอร์ (orders.sales_source_id)",
      headers: [],
      rows: dimensions.sales_sources.map((source) => ({
        id: source.id,
        code: source.code,
        label: source.label_th,
        values: [],
        form: { ...EMPTY_FORM, code: source.code, label_th: source.label_th },
      })),
    },
    {
      key: "disposition_types",
      title: "ประเภทการไม่ปิดการขาย",
      description: "ใช้ในหน้า /dispositions — เชิงลบหมายถึงเสียโอกาสขาย",
      headers: ["เชิงลบ"],
      rows: dimensions.disposition_types.map((type) => ({
        id: type.id,
        code: type.code,
        label: type.label_th,
        values: [yesNo(type.is_negative)],
        form: {
          ...EMPTY_FORM,
          code: type.code,
          label_th: type.label_th,
          is_negative: type.is_negative,
        },
      })),
    },
    {
      key: "genders",
      title: "เพศ",
      description: "ใช้ในโปรไฟล์ลูกค้า (customers.gender_code)",
      headers: [],
      rows: dimensions.genders.map((gender) => ({
        id: gender.id,
        code: gender.code,
        label: gender.label_th,
        values: [],
        form: { ...EMPTY_FORM, code: gender.code, label_th: gender.label_th },
      })),
    },
  ];
}

function DimensionTable({
  groupKey,
  headers,
  rows,
  onEdit,
}: {
  groupKey: DimensionGroupKey;
  headers: string[];
  rows: DimensionRow[];
  onEdit: (row: DimensionRow) => void;
}) {
  if (rows.length === 0) {
    return (
      <p data-testid="settings-condition-dimensions-card-p-1" id={`settings-dim-empty-${groupKey}`} className="py-4 text-center text-xs text-muted-foreground">
        ยังไม่มีรายการ
      </p>
    );
  }

  return (
    <div data-testid="settings-condition-dimensions-card-div-1" id={`settings-dim-wrap-${groupKey}`} className="space-y-2">
      {/* Desktop table */}
      <div data-testid="settings-condition-dimensions-card-div-2" id={`settings-dim-desktop-${groupKey}`} className="hidden overflow-x-auto rounded-md border md:block">
        <Table data-testid="settings-condition-dimensions-card-Table-1" id="settings-condition-dimensions-card-Table-1" className="settings-condition-dimensions-card-Table-1">
          <TableHeader data-testid="settings-condition-dimensions-card-TableHeader-1" id="settings-condition-dimensions-card-TableHeader-1" className="settings-condition-dimensions-card-TableHeader-1">
            <TableRow data-testid="settings-condition-dimensions-card-TableRow-1" id="settings-condition-dimensions-card-TableRow-1" className="settings-condition-dimensions-card-TableRow-1">
              <TableHead data-testid="settings-condition-dimensions-card-TableHead-1" id="settings-condition-dimensions-card-TableHead-1" className="settings-condition-dimensions-card-TableHead-1">ป้ายชื่อ</TableHead>
              <TableHead data-testid="settings-condition-dimensions-card-TableHead-2" id="settings-condition-dimensions-card-TableHead-2" className="settings-condition-dimensions-card-TableHead-2">รหัส</TableHead>
              {headers.map((header) => (
                <TableHead data-testid="settings-condition-dimensions-card-TableHead-3" id={`settings-condition-dimensions-card-TableHead-3-${header}`} className="settings-condition-dimensions-card-TableHead-3" key={header}>{header}</TableHead>
              ))}
              <TableHead data-testid="settings-condition-dimensions-card-TableHead-4" id="settings-condition-dimensions-card-TableHead-4" className="w-12 text-right">แก้</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody data-testid="settings-condition-dimensions-card-TableBody-1" id="settings-condition-dimensions-card-TableBody-1" className="settings-condition-dimensions-card-TableBody-1">
            {rows.map((row) => (
              <TableRow data-testid="settings-condition-dimensions-card-TableRow-2" id={`settings-condition-dimensions-card-TableRow-2-${row.code}`} className="settings-condition-dimensions-card-TableRow-2" key={row.code}>
                <TableCell data-testid="settings-condition-dimensions-card-TableCell-1" id={`settings-condition-dimensions-card-TableCell-1-${row.code}`} className="font-medium">{row.label}</TableCell>
                <TableCell data-testid="settings-condition-dimensions-card-TableCell-2" id={`settings-condition-dimensions-card-TableCell-2-${row.code}`} className="whitespace-nowrap font-mono text-xs">
                  {row.code}
                </TableCell>
                {row.values.map((value, index) => (
                  <TableCell data-testid="settings-condition-dimensions-card-TableCell-3" id={`settings-condition-dimensions-card-TableCell-3-${`${row.code}-${headers[index] ?? index}`}`}
                    key={`${row.code}-${headers[index] ?? index}`}
                    className="text-muted-foreground"
                  >
                    {value}
                  </TableCell>
                ))}
                <TableCell data-testid="settings-condition-dimensions-card-TableCell-4" id={`settings-condition-dimensions-card-TableCell-4-${row.code}`} className="text-right">
                  <Button data-testid="settings-condition-dimensions-card-Button-1"
                    id={`settings-dim-edit-${groupKey}-${row.code}`}
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    aria-label={`แก้ไข ${row.label}`}
                    title={`แก้ไข ${row.label}`}
                    onClick={() => onEdit(row)}
                  >
                    <RiPencilLine data-testid="settings-condition-dimensions-card-RiPencilLine-1" id={`settings-condition-dimensions-card-RiPencilLine-1-${row.code}`} className="h-3.5 w-3.5" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile & tablet responsive cards */}
      <div data-testid="settings-condition-dimensions-card-div-3"
        id={`settings-dim-mobile-${groupKey}`}
        className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:hidden"
      >
        {rows.map((row) => (
          <div data-testid="settings-condition-dimensions-card-div-4"
            id={`settings-dim-card-${groupKey}-${row.code}`}
            key={row.code}
            className="rounded-md border bg-muted/20 p-3 text-xs"
          >
            <div data-testid="settings-condition-dimensions-card-div-5" id={`settings-condition-dimensions-card-div-5-${row.code}`} className="flex items-start justify-between gap-2">
              <span data-testid="settings-condition-dimensions-card-span-1" id={`settings-condition-dimensions-card-span-1-${row.code}`} className="min-w-0 flex-1 font-medium text-foreground">
                {row.label}
              </span>
              <div data-testid="settings-condition-dimensions-card-div-6" id={`settings-condition-dimensions-card-div-6-${row.code}`} className="flex shrink-0 items-center gap-1">
                <Badge data-testid="settings-condition-dimensions-card-Badge-1" id={`settings-condition-dimensions-card-Badge-1-${row.code}`} variant="outline" className="font-mono text-[11px]">
                  {row.code}
                </Badge>
                <Button data-testid="settings-condition-dimensions-card-Button-2"
                  id={`settings-dim-edit-m-${groupKey}-${row.code}`}
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  aria-label={`แก้ไข ${row.label}`}
                  onClick={() => onEdit(row)}
                >
                  <RiPencilLine data-testid="settings-condition-dimensions-card-RiPencilLine-2" id={`settings-condition-dimensions-card-RiPencilLine-2-${row.code}`} className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            {headers.length > 0 && (
              <dl data-testid="settings-condition-dimensions-card-dl-1" id={`settings-condition-dimensions-card-dl-1-${row.code}`} className="mt-2 space-y-1 border-t pt-2">
                {headers.map((header, index) => (
                  <div data-testid="settings-condition-dimensions-card-div-7" id={`settings-condition-dimensions-card-div-7-${`${row.code}-m-${header}`}`}
                    key={`${row.code}-m-${header}`}
                    className="flex items-center justify-between gap-2"
                  >
                    <dt data-testid="settings-condition-dimensions-card-dt-1" id={`settings-condition-dimensions-card-dt-1-${`${row.code}-m-${header}`}`} className="text-muted-foreground">{header}</dt>
                    <dd data-testid="settings-condition-dimensions-card-dd-1" id={`settings-condition-dimensions-card-dd-1-${`${row.code}-m-${header}`}`} className="text-right font-medium text-foreground">
                      {row.values[index]}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function toError(error: unknown): Error {
  return error instanceof Error
    ? error
    : new Error("ไม่สามารถโหลดเงื่อนไขลูกค้าได้");
}

export function ConditionDimensionsCard() {
  const [data, setData] = useState<Dimensions | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    price_grades: true,
  });

  const [listPickerGroup, setListPickerGroup] = useState<DimensionGroup | null>(null);
  const [activeGroup, setActiveGroup] = useState<DimensionGroup | null>(null);
  const [editingRow, setEditingRow] = useState<DimensionRow | null>(null);
  const [form, setForm] = useState<DimensionFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getDimensions(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setData(null);
        setError(toError(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [reloadKey]);

  const groups = data ? buildGroups(data) : [];

  function toggleGroup(key: DimensionGroupKey) {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function openAddSheet(group: DimensionGroup) {
    setActiveGroup(group);
    setEditingRow(null);
    setForm(EMPTY_FORM);
    setSaveError(null);
  }

  function openEditSheet(group: DimensionGroup, row: DimensionRow) {
    setListPickerGroup(null);
    setActiveGroup(group);
    setEditingRow(row);
    setForm(row.form);
    setSaveError(null);
  }

  function closeFormSheet() {
    setActiveGroup(null);
    setEditingRow(null);
    setSaveError(null);
  }

  async function handleSave() {
    if (!activeGroup) return;
    const code = form.code.trim();
    const label = form.label_th.trim();
    if (!editingRow && !code) {
      setSaveError("กรุณากรอกรหัส");
      return;
    }
    if (!label) {
      setSaveError("กรุณากรอกป้ายชื่อ");
      return;
    }

    const payload: CreateDimensionPayload = {
      code: GRADE_KEYS.has(activeGroup.key) ? code.toUpperCase() : code,
      label_th: label,
    };

    if (activeGroup.key === "price_grades") {
      if (form.min_margin_pct.trim() !== "") {
        const margin = Number(form.min_margin_pct);
        if (Number.isNaN(margin) || margin < 0 || margin > 100) {
          setSaveError("Margin ขั้นต่ำต้องอยู่ระหว่าง 0–100");
          return;
        }
        payload.min_margin_pct = margin;
      }
      if (form.rounds_min.trim() !== "") {
        payload.rounds_min = Number(form.rounds_min);
      }
      if (form.rounds_max.trim() !== "") {
        payload.rounds_max = Number(form.rounds_max);
      }
      if (form.typical_discount_baht.trim() !== "") {
        const baht = Number(form.typical_discount_baht);
        if (Number.isNaN(baht) || baht < 0) {
          setSaveError("ส่วนลดปกติต้องเป็นตัวเลขที่ไม่ติดลบ");
          return;
        }
        payload.typical_discount_satang = Math.round(baht * 100);
      }
    } else if (activeGroup.key === "urgency_grades") {
      const sla = Number(form.sla_hours);
      if (Number.isNaN(sla) || sla <= 0) {
        setSaveError("SLA (ชั่วโมง) ต้องมากกว่า 0");
        return;
      }
      payload.sla_hours = Math.round(sla);
    } else if (activeGroup.key === "talk_grades") {
      payload.risk_level = form.risk_level;
      payload.requires_prepayment = form.requires_prepayment;
    } else if (activeGroup.key === "customer_types") {
      if (form.is_reseller && form.is_repeat) {
        setSaveError("เลือกได้เพียงอย่างใดอย่างหนึ่งระหว่าง รีเซล และ ซื้อซ้ำ");
        return;
      }
      payload.is_reseller = form.is_reseller;
      payload.is_repeat = form.is_repeat;
    } else if (activeGroup.key === "delivery_channels") {
      payload.needs_tracking = form.needs_tracking;
    } else if (activeGroup.key === "payment_methods") {
      payload.kind = form.kind;
    } else if (activeGroup.key === "disposition_types") {
      payload.is_negative = form.is_negative;
    }

    setSaving(true);
    setSaveError(null);
    try {
      const targetKey = activeGroup.key;
      if (editingRow) {
        const { code: _ignored, ...updatePayload } = payload;
        void _ignored;
        await updateDimensionItem(targetKey, editingRow.id, updatePayload);
      } else {
        await createDimensionItem(targetKey, payload);
      }
      closeFormSheet();
      setOpenGroups((prev) => ({ ...prev, [targetKey]: true }));
      setReloadKey((value) => value + 1);
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : "บันทึกข้อมูลไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card data-testid="settings-condition-dimensions-card-Card-1" className="settings-condition-dimensions-card-Card-1" id="settings-condition-dimensions-card-Card-1">
      <CardHeader data-testid="settings-condition-dimensions-card-CardHeader-1" className="settings-condition-dimensions-card-CardHeader-1" id="settings-condition-dimensions-card-CardHeader-1">
        <div data-testid="settings-condition-dimensions-card-div-8"
          id="settings-condition-dimensions-card-div-2"
          className="flex flex-wrap items-start justify-between gap-2"
        >
          <div data-testid="settings-condition-dimensions-card-div-9" id="settings-condition-dimensions-card-div-3" className="space-y-1">
            <CardTitle data-testid="settings-condition-dimensions-card-CardTitle-1" className="settings-condition-dimensions-card-CardTitle-1" id="settings-condition-dimensions-card-CardTitle-1">
              เงื่อนไขลูกค้า (dimensions)
            </CardTitle>
            <CardDescription data-testid="settings-condition-dimensions-card-CardDescription-1" className="settings-condition-dimensions-card-CardDescription-1" id="settings-condition-dimensions-card-CardDescription-1">
              กดหัวข้อเพื่อเปิด/ปิดตาราง · กดปุ่มไอคอนดินสอหรือ &ldquo;แก้ไขลิสต์&rdquo; เพื่อแก้ไข · กด &ldquo;เพิ่ม&rdquo; เพื่อเพิ่มรหัสใหม่
            </CardDescription>
          </div>
          <Button data-testid="settings-condition-dimensions-card-Button-3" className="settings-condition-dimensions-card-Button-3"
            id="settings-condition-dimensions-card-Button-1"
            variant="outline"
            size="sm"
            onClick={() => setReloadKey((value) => value + 1)}
            disabled={loading}
          >
            <RiRefreshLine data-testid="settings-condition-dimensions-card-RiRefreshLine-1" id="settings-condition-dimensions-card-RiRefreshLine-1" className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            รีเฟรช
          </Button>
        </div>
      </CardHeader>

      <CardContent data-testid="settings-condition-dimensions-card-CardContent-1" id="settings-condition-dimensions-card-CardContent-1" className="space-y-2">
        {error && (
          <LoadError
            error={error}
            notReadyPath="/api/v1/dimensions"
            onRetry={() => setReloadKey((value) => value + 1)}
          />
        )}

        {loading && !data && (
          <div data-testid="settings-condition-dimensions-card-div-10" id="settings-condition-dimensions-card-div-4" className="space-y-2">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton data-testid="settings-condition-dimensions-card-Skeleton-1" id={`settings-condition-dimensions-card-Skeleton-1-${index}`} key={index} className="h-14 w-full" />
            ))}
          </div>
        )}

        {groups.map((group) => {
          const isOpen = !!openGroups[group.key];
          return (
            <section data-testid="settings-condition-dimensions-card-section-1"
              id={`settings-dim-accordion-${group.key}`}
              key={group.key}
              className="overflow-hidden rounded-lg border bg-card"
            >
              <div data-testid="settings-condition-dimensions-card-div-11"
                id={`settings-dim-header-${group.key}`}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4"
              >
                <button data-testid="settings-condition-dimensions-card-button-1"
                  id={`settings-dim-toggle-${group.key}`}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`settings-dim-panel-${group.key}`}
                  onClick={() => toggleGroup(group.key)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <RiArrowDownSLine data-testid="settings-condition-dimensions-card-RiArrowDownSLine-1" id={`settings-condition-dimensions-card-RiArrowDownSLine-1-${group.key}`}
                    className={cn(
                      "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200",
                      isOpen && "rotate-180",
                    )}
                  />
                  <span data-testid="settings-condition-dimensions-card-span-2" id={`settings-condition-dimensions-card-span-2-${group.key}`} className="truncate text-sm font-medium">{group.title}</span>
                  <Badge data-testid="settings-condition-dimensions-card-Badge-2" id={`settings-condition-dimensions-card-Badge-2-${group.key}`} variant="secondary" className="shrink-0 text-[11px]">
                    {group.rows.length} รหัส
                  </Badge>
                  <Badge data-testid="settings-condition-dimensions-card-Badge-3" id={`settings-condition-dimensions-card-Badge-3-${group.key}`}
                    variant="outline"
                    className="hidden shrink-0 font-mono text-[11px] sm:inline-flex"
                  >
                    {group.key}
                  </Badge>
                </button>

                <div data-testid="settings-condition-dimensions-card-div-12" id={`settings-condition-dimensions-card-div-12-${group.key}`} className="flex shrink-0 items-center gap-1.5">
                  <Button data-testid="settings-condition-dimensions-card-Button-4"
                    id={`settings-dim-edit-list-${group.key}`}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1 px-2.5 text-xs"
                    disabled={group.rows.length === 0}
                    onClick={() => setListPickerGroup(group)}
                  >
                    <RiPencilLine data-testid="settings-condition-dimensions-card-RiPencilLine-3" id={`settings-condition-dimensions-card-RiPencilLine-3-${group.key}`} className="h-3.5 w-3.5" />
                    แก้ไขลิสต์
                  </Button>
                  <Button data-testid="settings-condition-dimensions-card-Button-5"
                    id={`settings-dim-add-${group.key}`}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1 px-2.5 text-xs"
                    onClick={() => openAddSheet(group)}
                  >
                    <RiAddLine data-testid="settings-condition-dimensions-card-RiAddLine-1" id={`settings-condition-dimensions-card-RiAddLine-1-${group.key}`} className="h-3.5 w-3.5" />
                    เพิ่ม
                  </Button>
                </div>
              </div>

              {isOpen && (
                <div data-testid="settings-condition-dimensions-card-div-13"
                  id={`settings-dim-panel-${group.key}`}
                  className="space-y-3 border-t px-3 py-3 sm:px-4"
                >
                  <p data-testid="settings-condition-dimensions-card-p-2" id={`settings-condition-dimensions-card-p-2-${group.key}`} className="text-xs text-muted-foreground">{group.description}</p>
                  <DimensionTable
                    groupKey={group.key}
                    headers={group.headers}
                    rows={group.rows}
                    onEdit={(row) => openEditSheet(group, row)}
                  />
                </div>
              )}
            </section>
          );
        })}
      </CardContent>

      {/* List picker popup */}
      <EntitySheet
        open={listPickerGroup !== null}
        onOpenChange={(open) => {
          if (!open) setListPickerGroup(null);
        }}
        title={listPickerGroup ? `แก้ไขลิสต์: ${listPickerGroup.title}` : "แก้ไขลิสต์"}
        description="เลือกรายการที่ต้องการแก้ไข"
        desktopCentered
        footer={{ cancelLabel: "ปิด" }}
      >
        <div data-testid="settings-condition-dimensions-card-div-14" id="settings-dim-list-picker" className="divide-y rounded-md border">
          {listPickerGroup?.rows.map((row) => (
            <button data-testid="settings-condition-dimensions-card-button-2"
              id={`settings-dim-pick-${listPickerGroup.key}-${row.code}`}
              key={row.code}
              type="button"
              onClick={() => openEditSheet(listPickerGroup, row)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted/50"
            >
              <div data-testid="settings-condition-dimensions-card-div-15" id={`settings-condition-dimensions-card-div-15-${row.code}`} className="flex min-w-0 items-center gap-2">
                <Badge data-testid="settings-condition-dimensions-card-Badge-4" id={`settings-condition-dimensions-card-Badge-4-${row.code}`} variant="outline" className="shrink-0 font-mono text-[11px]">
                  {row.code}
                </Badge>
                <span data-testid="settings-condition-dimensions-card-span-3" id={`settings-condition-dimensions-card-span-3-${row.code}`} className="truncate font-medium">{row.label}</span>
              </div>
              <RiPencilLine data-testid="settings-condition-dimensions-card-RiPencilLine-4" id={`settings-condition-dimensions-card-RiPencilLine-4-${row.code}`} className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </div>
      </EntitySheet>

      {/* Create / Edit form popup */}
      <EntitySheet
        open={activeGroup !== null}
        onOpenChange={(open) => {
          if (!open) closeFormSheet();
        }}
        title={
          activeGroup
            ? editingRow
              ? `แก้ไข${activeGroup.title}: ${editingRow.code}`
              : `เพิ่ม${activeGroup.title}`
            : "เงื่อนไข"
        }
        description={
          activeGroup
            ? editingRow
              ? `แก้ไขข้อมูลรหัส ${editingRow.code} ในกลุ่ม ${activeGroup.key}`
              : `เพิ่มรหัสใหม่ในกลุ่ม ${activeGroup.key}`
            : undefined
        }
        desktopCentered
        busy={saving}
        footer={{
          cancelLabel: "ยกเลิก",
          primary: {
            label: "บันทึก",
            busyLabel: "กำลังบันทึก...",
            onClick: handleSave,
          },
        }}
      >
        <div data-testid="settings-condition-dimensions-card-div-16" id="settings-dim-form-body" className="space-y-4">
          {saveError && (
            <p data-testid="settings-condition-dimensions-card-p-3"
              id="settings-dim-form-error"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {saveError}
            </p>
          )}

          <div data-testid="settings-condition-dimensions-card-div-17" id="settings-dim-field-code" className="space-y-1.5">
            <Label data-testid="settings-condition-dimensions-card-Label-1" id="settings-condition-dimensions-card-Label-1" className="settings-condition-dimensions-card-Label-1" htmlFor="dim-input-code">รหัส (code)</Label>
            <Input data-testid="settings-condition-dimensions-card-Input-1" className="settings-condition-dimensions-card-Input-1"
              id="dim-input-code"
              value={form.code}
              disabled={editingRow !== null}
              maxLength={activeGroup && GRADE_KEYS.has(activeGroup.key) ? 1 : 40}
              placeholder={
                activeGroup && GRADE_KEYS.has(activeGroup.key)
                  ? "เช่น S, G, 1 (1 ตัวอักษร)"
                  : "เช่น tiktok, line_oa"
              }
              onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value }))}
            />
          </div>

          <div data-testid="settings-condition-dimensions-card-div-18" id="settings-dim-field-label" className="space-y-1.5">
            <Label data-testid="settings-condition-dimensions-card-Label-2" id="settings-condition-dimensions-card-Label-2" className="settings-condition-dimensions-card-Label-2" htmlFor="dim-input-label">ป้ายชื่อ (label_th)</Label>
            <Input data-testid="settings-condition-dimensions-card-Input-2" className="settings-condition-dimensions-card-Input-2"
              id="dim-input-label"
              value={form.label_th}
              placeholder="เช่น เกรดพิเศษ ไม่ต่อรองเลย"
              onChange={(e) =>
                setForm((prev) => ({ ...prev, label_th: e.target.value }))
              }
            />
          </div>

          {activeGroup?.key === "price_grades" && (
            <div data-testid="settings-condition-dimensions-card-div-19" id="settings-dim-price-fields" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div data-testid="settings-condition-dimensions-card-div-20" id="settings-condition-dimensions-card-div-20" className="space-y-1.5">
                <Label data-testid="settings-condition-dimensions-card-Label-3" id="settings-condition-dimensions-card-Label-3" className="settings-condition-dimensions-card-Label-3" htmlFor="dim-input-margin">Margin ขั้นต่ำ (%)</Label>
                <Input data-testid="settings-condition-dimensions-card-Input-3" className="settings-condition-dimensions-card-Input-3"
                  id="dim-input-margin"
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={form.min_margin_pct}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, min_margin_pct: e.target.value }))
                  }
                />
              </div>
              <div data-testid="settings-condition-dimensions-card-div-21" id="settings-condition-dimensions-card-div-21" className="space-y-1.5">
                <Label data-testid="settings-condition-dimensions-card-Label-4" id="settings-condition-dimensions-card-Label-4" className="settings-condition-dimensions-card-Label-4" htmlFor="dim-input-discount">ส่วนลดปกติ (บาท)</Label>
                <Input data-testid="settings-condition-dimensions-card-Input-4" className="settings-condition-dimensions-card-Input-4"
                  id="dim-input-discount"
                  type="number"
                  min={0}
                  step="1"
                  placeholder="เว้นว่างได้"
                  value={form.typical_discount_baht}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      typical_discount_baht: e.target.value,
                    }))
                  }
                />
              </div>
              <div data-testid="settings-condition-dimensions-card-div-22" id="settings-condition-dimensions-card-div-22" className="space-y-1.5">
                <Label data-testid="settings-condition-dimensions-card-Label-5" id="settings-condition-dimensions-card-Label-5" className="settings-condition-dimensions-card-Label-5" htmlFor="dim-input-rounds-min">รอบต่อรองต่ำสุด</Label>
                <Input data-testid="settings-condition-dimensions-card-Input-5" className="settings-condition-dimensions-card-Input-5"
                  id="dim-input-rounds-min"
                  type="number"
                  min={0}
                  placeholder="เว้นว่างได้"
                  value={form.rounds_min}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, rounds_min: e.target.value }))
                  }
                />
              </div>
              <div data-testid="settings-condition-dimensions-card-div-23" id="settings-condition-dimensions-card-div-23" className="space-y-1.5">
                <Label data-testid="settings-condition-dimensions-card-Label-6" id="settings-condition-dimensions-card-Label-6" className="settings-condition-dimensions-card-Label-6" htmlFor="dim-input-rounds-max">รอบต่อรองสูงสุด</Label>
                <Input data-testid="settings-condition-dimensions-card-Input-6" className="settings-condition-dimensions-card-Input-6"
                  id="dim-input-rounds-max"
                  type="number"
                  min={0}
                  placeholder="เว้นว่างได้"
                  value={form.rounds_max}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, rounds_max: e.target.value }))
                  }
                />
              </div>
            </div>
          )}

          {activeGroup?.key === "urgency_grades" && (
            <div data-testid="settings-condition-dimensions-card-div-24" id="settings-dim-urgency-fields" className="space-y-1.5">
              <Label data-testid="settings-condition-dimensions-card-Label-7" id="settings-condition-dimensions-card-Label-7" className="settings-condition-dimensions-card-Label-7" htmlFor="dim-input-sla">SLA (ชั่วโมง)</Label>
              <Input data-testid="settings-condition-dimensions-card-Input-7" className="settings-condition-dimensions-card-Input-7"
                id="dim-input-sla"
                type="number"
                min={1}
                value={form.sla_hours}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, sla_hours: e.target.value }))
                }
              />
            </div>
          )}

          {activeGroup?.key === "talk_grades" && (
            <div data-testid="settings-condition-dimensions-card-div-25" id="settings-dim-talk-fields" className="space-y-3">
              <div data-testid="settings-condition-dimensions-card-div-26" id="settings-condition-dimensions-card-div-26" className="space-y-1.5">
                <Label data-testid="settings-condition-dimensions-card-Label-8" id="settings-condition-dimensions-card-Label-8" className="settings-condition-dimensions-card-Label-8" htmlFor="dim-select-risk">ระดับความเสี่ยง</Label>
                <Select
                  value={form.risk_level}
                  onValueChange={(value) =>
                    setForm((prev) => ({ ...prev, risk_level: value }))
                  }
                >
                  <SelectTrigger data-testid="settings-condition-dimensions-card-SelectTrigger-1" className="settings-condition-dimensions-card-SelectTrigger-1" id="dim-select-risk">
                    <SelectValue data-testid="settings-condition-dimensions-card-SelectValue-1" id="settings-condition-dimensions-card-SelectValue-1" className="settings-condition-dimensions-card-SelectValue-1" />
                  </SelectTrigger>
                  <SelectContent data-testid="settings-condition-dimensions-card-SelectContent-1" id="settings-condition-dimensions-card-SelectContent-1" className="settings-condition-dimensions-card-SelectContent-1">
                    <SelectItem data-testid="settings-condition-dimensions-card-SelectItem-1" id="settings-condition-dimensions-card-SelectItem-1" className="settings-condition-dimensions-card-SelectItem-1" value="none">ปกติ</SelectItem>
                    <SelectItem data-testid="settings-condition-dimensions-card-SelectItem-2" id="settings-condition-dimensions-card-SelectItem-2" className="settings-condition-dimensions-card-SelectItem-2" value="watch">ต้องระวัง</SelectItem>
                    <SelectItem data-testid="settings-condition-dimensions-card-SelectItem-3" id="settings-condition-dimensions-card-SelectItem-3" className="settings-condition-dimensions-card-SelectItem-3" value="block">บล็อก / เสี่ยงสูง</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <label data-testid="settings-condition-dimensions-card-label-1" id="settings-condition-dimensions-card-label-1" className="flex items-center gap-2 text-xs">
                <input data-testid="settings-condition-dimensions-card-input-1" className="settings-condition-dimensions-card-input-1"
                  id="dim-check-prepay"
                  type="checkbox"
                  checked={form.requires_prepayment}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      requires_prepayment: e.target.checked,
                    }))
                  }
                />
                ต้องโอนก่อน
              </label>
            </div>
          )}

          {activeGroup?.key === "customer_types" && (
            <div data-testid="settings-condition-dimensions-card-div-27" id="settings-dim-customer-type-fields" className="space-y-2">
              <label data-testid="settings-condition-dimensions-card-label-2" id="settings-condition-dimensions-card-label-2" className="flex items-center gap-2 text-xs">
                <input data-testid="settings-condition-dimensions-card-input-2" className="settings-condition-dimensions-card-input-2"
                  id="dim-check-reseller"
                  type="checkbox"
                  checked={form.is_reseller}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      is_reseller: e.target.checked,
                      is_repeat: e.target.checked ? false : prev.is_repeat,
                    }))
                  }
                />
                เป็นรีเซล
              </label>
              <label data-testid="settings-condition-dimensions-card-label-3" id="settings-condition-dimensions-card-label-3" className="flex items-center gap-2 text-xs">
                <input data-testid="settings-condition-dimensions-card-input-3" className="settings-condition-dimensions-card-input-3"
                  id="dim-check-repeat"
                  type="checkbox"
                  checked={form.is_repeat}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      is_repeat: e.target.checked,
                      is_reseller: e.target.checked ? false : prev.is_reseller,
                    }))
                  }
                />
                เป็นลูกค้าซื้อซ้ำ
              </label>
            </div>
          )}

          {activeGroup?.key === "delivery_channels" && (
            <label data-testid="settings-condition-dimensions-card-label-4" id="settings-condition-dimensions-card-label-4" className="flex items-center gap-2 text-xs">
              <input data-testid="settings-condition-dimensions-card-input-4" className="settings-condition-dimensions-card-input-4"
                id="dim-check-tracking"
                type="checkbox"
                checked={form.needs_tracking}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    needs_tracking: e.target.checked,
                  }))
                }
              />
              ต้องมีเลขพัสดุ
            </label>
          )}

          {activeGroup?.key === "payment_methods" && (
            <div data-testid="settings-condition-dimensions-card-div-28" id="settings-dim-payment-fields" className="space-y-1.5">
              <Label data-testid="settings-condition-dimensions-card-Label-9" id="settings-condition-dimensions-card-Label-9" className="settings-condition-dimensions-card-Label-9" htmlFor="dim-select-kind">ประเภทวิธีชำระเงิน</Label>
              <Select
                value={form.kind}
                onValueChange={(value) => setForm((prev) => ({ ...prev, kind: value }))}
              >
                <SelectTrigger data-testid="settings-condition-dimensions-card-SelectTrigger-2" className="settings-condition-dimensions-card-SelectTrigger-2" id="dim-select-kind">
                  <SelectValue data-testid="settings-condition-dimensions-card-SelectValue-2" id="settings-condition-dimensions-card-SelectValue-2" className="settings-condition-dimensions-card-SelectValue-2" />
                </SelectTrigger>
                <SelectContent data-testid="settings-condition-dimensions-card-SelectContent-2" id="settings-condition-dimensions-card-SelectContent-2" className="settings-condition-dimensions-card-SelectContent-2">
                  <SelectItem data-testid="settings-condition-dimensions-card-SelectItem-4" id="settings-condition-dimensions-card-SelectItem-4" className="settings-condition-dimensions-card-SelectItem-4" value="bank">บัญชีธนาคาร</SelectItem>
                  <SelectItem data-testid="settings-condition-dimensions-card-SelectItem-5" id="settings-condition-dimensions-card-SelectItem-5" className="settings-condition-dimensions-card-SelectItem-5" value="cash">เงินสด</SelectItem>
                  <SelectItem data-testid="settings-condition-dimensions-card-SelectItem-6" id="settings-condition-dimensions-card-SelectItem-6" className="settings-condition-dimensions-card-SelectItem-6" value="wallet">วอลเล็ต</SelectItem>
                  <SelectItem data-testid="settings-condition-dimensions-card-SelectItem-7" id="settings-condition-dimensions-card-SelectItem-7" className="settings-condition-dimensions-card-SelectItem-7" value="deposit">มัดจำ</SelectItem>
                  <SelectItem data-testid="settings-condition-dimensions-card-SelectItem-8" id="settings-condition-dimensions-card-SelectItem-8" className="settings-condition-dimensions-card-SelectItem-8" value="admin">กลางแอดมิน</SelectItem>
                  <SelectItem data-testid="settings-condition-dimensions-card-SelectItem-9" id="settings-condition-dimensions-card-SelectItem-9" className="settings-condition-dimensions-card-SelectItem-9" value="other">อื่น ๆ</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {activeGroup?.key === "disposition_types" && (
            <label data-testid="settings-condition-dimensions-card-label-5" id="settings-condition-dimensions-card-label-5" className="flex items-center gap-2 text-xs">
              <input data-testid="settings-condition-dimensions-card-input-5" className="settings-condition-dimensions-card-input-5"
                id="dim-check-negative"
                type="checkbox"
                checked={form.is_negative}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    is_negative: e.target.checked,
                  }))
                }
              />
              นับเป็นเชิงลบ (เสียโอกาสขาย)
            </label>
          )}
        </div>
      </EntitySheet>
    </Card>
  );
}
