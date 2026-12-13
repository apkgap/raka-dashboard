"use client";

import { useEffect, useState, type ReactNode } from "react";
import { RiRefreshLine } from "@remixicon/react";

import { getDimensions } from "@/lib/api/dimensions";
import { formatTHB } from "@/lib/format";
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
  deposit: "มัดจำ",
  admin: "กลางแอดมิน",
  other: "อื่น ๆ",
};

type DimensionRow = {
  code: string;
  label: string;
  values: ReactNode[];
};

type DimensionChip = {
  code: string;
  label: string;
};

type DimensionGroup =
  | {
      kind: "table";
      key: keyof Dimensions;
      title: string;
      description: string;
      headers: string[];
      rows: DimensionRow[];
    }
  | {
      kind: "chips";
      key: keyof Dimensions;
      title: string;
      description: string;
      items: DimensionChip[];
    };

function roundsLabel(min: number | null, max: number | null): string {
  if (min === null && max === null) {
    return "-";
  }
  if (min === 0 && max === 0) {
    return "ไม่ต่อรอง";
  }
  // 99 is the seed's "5 or more" sentinel.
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
      kind: "table",
      key: "price_grades",
      title: "เกรดราคา",
      description:
        "ตัวกรอง price_grade ใช้รหัสนี้ พร้อม margin ขั้นต่ำและส่วนลดที่พบปกติของแต่ละเกรด",
      headers: ["Margin ขั้นต่ำ", "ช่วงรอบต่อรอง", "ส่วนลดปกติ"],
      rows: dimensions.price_grades.map((grade) => ({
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
      })),
    },
    {
      kind: "table",
      key: "urgency_grades",
      title: "เกรดความเร่งด่วน",
      description:
        "ตัวกรอง urgency_grade — SLA คือชั่วโมงที่ควรตอบหรือส่งตามระดับความเร่งด่วน",
      headers: ["SLA (ชั่วโมง)"],
      rows: dimensions.urgency_grades.map((grade) => ({
        code: grade.code,
        label: grade.label_th,
        values: [grade.sla_hours],
      })),
    },
    {
      kind: "table",
      key: "talk_grades",
      title: "เกรดการคุย",
      description:
        "ตัวกรอง talk_grade — ประเมินความเสี่ยงในการคุย และเงื่อนไขการเรียกเก็บเงินก่อน",
      headers: ["ความเสี่ยง", "ต้องโอนก่อน"],
      rows: dimensions.talk_grades.map((grade) => ({
        code: grade.code,
        label: grade.label_th,
        values: [
          riskLabels[grade.risk_level] ?? grade.risk_level,
          yesNo(grade.requires_prepayment),
        ],
      })),
    },
    {
      kind: "table",
      key: "customer_types",
      title: "ประเภทลูกค้า",
      description: "ตัวกรอง type — บอกว่านับเป็นรีเซลหรือลูกค้าซื้อซ้ำ",
      headers: ["รีเซล", "ซื้อซ้ำ"],
      rows: dimensions.customer_types.map((type) => ({
        code: type.code,
        label: type.label_th,
        values: [yesNo(type.is_reseller), yesNo(type.is_repeat)],
      })),
    },
    {
      kind: "chips",
      key: "relationship_types",
      title: "ความสัมพันธ์",
      description: "ความสัมพันธ์ระหว่างร้านกับลูกค้า (customers.relationship_code)",
      items: dimensions.relationship_types.map((type) => ({
        code: type.code,
        label: type.label_th,
      })),
    },
    {
      kind: "table",
      key: "delivery_channels",
      title: "ช่องทางจัดส่ง",
      description: "ช่องทางจัดส่งที่บันทึกกับออเดอร์",
      headers: ["ต้องมีเลขพัสดุ"],
      rows: dimensions.delivery_channels.map((channel) => ({
        code: channel.code,
        label: channel.label_th,
        values: [yesNo(channel.needs_tracking)],
      })),
    },
    {
      kind: "table",
      key: "payment_methods",
      title: "วิธีชำระเงิน",
      description: "วิธีชำระเงินที่บันทึกกับการรับชำระ",
      headers: ["ประเภท"],
      rows: dimensions.payment_methods.map((method) => ({
        code: method.code,
        label: method.label_th,
        values: [paymentKindLabels[method.kind] ?? method.kind],
      })),
    },
    {
      kind: "chips",
      key: "sales_sources",
      title: "แหล่งที่มาของออเดอร์",
      description: "ที่มาของออเดอร์ (orders.sales_source_id)",
      items: dimensions.sales_sources.map((source) => ({
        code: source.code,
        label: source.label_th,
      })),
    },
    {
      kind: "table",
      key: "disposition_types",
      title: "ประเภทการไม่ปิดการขาย",
      description: "ใช้ในหน้า /dispositions — เชิงลบหมายถึงเสียโอกาสขาย",
      headers: ["เชิงลบ"],
      rows: dimensions.disposition_types.map((type) => ({
        code: type.code,
        label: type.label_th,
        values: [yesNo(type.is_negative)],
      })),
    },
    {
      kind: "chips",
      key: "genders",
      title: "เพศ",
      description: "ใช้ในโปรไฟล์ลูกค้า (customers.gender_code)",
      items: dimensions.genders.map((gender) => ({
        code: gender.code,
        label: gender.label_th,
      })),
    },
  ];
}

function DimensionTable({
  headers,
  rows,
}: {
  headers: string[];
  rows: DimensionRow[];
}) {
  return (
    <Table data-testid="settings-condition-dimensions-card-Table-1" id="settings-condition-dimensions-card-Table-1" className="settings-condition-dimensions-card-Table-1">
      <TableHeader data-testid="settings-condition-dimensions-card-TableHeader-1" id="settings-condition-dimensions-card-TableHeader-1" className="settings-condition-dimensions-card-TableHeader-1">
        <TableRow data-testid="settings-condition-dimensions-card-TableRow-1" id="settings-condition-dimensions-card-TableRow-1" className="settings-condition-dimensions-card-TableRow-1">
          <TableHead data-testid="settings-condition-dimensions-card-TableHead-1" id="settings-condition-dimensions-card-TableHead-1" className="settings-condition-dimensions-card-TableHead-1">ป้ายชื่อ</TableHead>
          <TableHead data-testid="settings-condition-dimensions-card-TableHead-2" id="settings-condition-dimensions-card-TableHead-2" className="settings-condition-dimensions-card-TableHead-2">รหัส</TableHead>
          {headers.map((header) => (
            <TableHead data-testid="settings-condition-dimensions-card-TableHead-3" id={`settings-condition-dimensions-card-TableHead-3-${header}`} className="settings-condition-dimensions-card-TableHead-3" key={header}>{header}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody data-testid="settings-condition-dimensions-card-TableBody-1" id="settings-condition-dimensions-card-TableBody-1" className="settings-condition-dimensions-card-TableBody-1">
        {rows.map((row) => (
          <TableRow data-testid="settings-condition-dimensions-card-TableRow-2" id={`settings-condition-dimensions-card-TableRow-2-${row.code}`} className="settings-condition-dimensions-card-TableRow-2" key={row.code}>
            <TableCell data-testid="settings-condition-dimensions-card-TableCell-1" id={`settings-condition-dimensions-card-TableCell-1-${row.code}`} className="settings-condition-dimensions-card-TableCell-1">{row.label}</TableCell>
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
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function DimensionChips({ items }: { items: DimensionChip[] }) {
  return (
    <div id="settings-condition-dimensions-card-div-1" data-testid="settings-condition-dimensions-card-div-1" className="flex flex-wrap gap-2">
      {items.map((item) => (
        <span id={`settings-condition-dimensions-card-span-1-${item.code}`} data-testid="settings-condition-dimensions-card-span-1"
          key={item.code}
          className="inline-flex items-center gap-2 rounded-full border bg-muted/40 px-3 py-1 text-xs"
        >
          <span id={`settings-condition-dimensions-card-span-2-${item.code}`} className="settings-condition-dimensions-card-span-2" data-testid="settings-condition-dimensions-card-span-2">{item.label}</span>
          <span id={`settings-condition-dimensions-card-span-3-${item.code}`} data-testid="settings-condition-dimensions-card-span-3" className="rounded bg-background px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
            {item.code}
          </span>
        </span>
      ))}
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

  return (
    <Card data-testid="settings-condition-dimensions-card-Card-1" id="settings-condition-dimensions-card-Card-1" className="settings-condition-dimensions-card-Card-1">
      <CardHeader data-testid="settings-condition-dimensions-card-CardHeader-1" id="settings-condition-dimensions-card-CardHeader-1" className="settings-condition-dimensions-card-CardHeader-1">
        <div id="settings-condition-dimensions-card-div-2" data-testid="settings-condition-dimensions-card-div-2" className="flex flex-wrap items-start justify-between gap-2">
          <div id="settings-condition-dimensions-card-div-3" data-testid="settings-condition-dimensions-card-div-3" className="space-y-1">
            <CardTitle data-testid="settings-condition-dimensions-card-CardTitle-1" id="settings-condition-dimensions-card-CardTitle-1" className="settings-condition-dimensions-card-CardTitle-1">เงื่อนไขลูกค้า (dimensions)</CardTitle>
            <CardDescription data-testid="settings-condition-dimensions-card-CardDescription-1" id="settings-condition-dimensions-card-CardDescription-1" className="settings-condition-dimensions-card-CardDescription-1">
              รหัสและป้ายชื่อที่ทุกฟิลเตอร์และป้ายเกรดใช้ (GET
              /api/v1/dimensions) — ค่าชุดนี้มาจากฐานข้อมูล ไม่ใช่รายการที่ hardcode
              ในหน้าจอ
            </CardDescription>
          </div>
          <Button data-testid="settings-condition-dimensions-card-Button-1" id="settings-condition-dimensions-card-Button-1" className="settings-condition-dimensions-card-Button-1"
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
      <CardContent data-testid="settings-condition-dimensions-card-CardContent-1" id="settings-condition-dimensions-card-CardContent-1" className="space-y-6">
        {error && (
          <LoadError
            error={error}
            notReadyPath="/api/v1/dimensions"
            onRetry={() => setReloadKey((value) => value + 1)}
          />
        )}

        {loading && !data && (
          <div id="settings-condition-dimensions-card-div-4" data-testid="settings-condition-dimensions-card-div-4" className="space-y-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton data-testid="settings-condition-dimensions-card-Skeleton-1" id={`settings-condition-dimensions-card-Skeleton-1-${index}`} key={index} className="h-28 w-full" />
            ))}
          </div>
        )}

        {groups.map((group) => (
          <section id={`settings-condition-dimensions-card-section-1-${group.key}`} data-testid="settings-condition-dimensions-card-section-1" key={group.key} className="space-y-2">
            <div id={`settings-condition-dimensions-card-div-5-${group.key}`} data-testid="settings-condition-dimensions-card-div-5" className="flex flex-wrap items-center gap-2">
              <h3 id={`settings-condition-dimensions-card-h3-1-${group.key}`} data-testid="settings-condition-dimensions-card-h3-1" className="text-sm font-medium">{group.title}</h3>
              <Badge data-testid="settings-condition-dimensions-card-Badge-1" id={`settings-condition-dimensions-card-Badge-1-${group.key}`} className="settings-condition-dimensions-card-Badge-1" variant="outline">
                {group.kind === "table" ? group.rows.length : group.items.length}{" "}
                รหัส
              </Badge>
              <Badge data-testid="settings-condition-dimensions-card-Badge-2" id={`settings-condition-dimensions-card-Badge-2-${group.key}`} variant="outline" className="max-w-full truncate font-mono text-xs">
                {group.key}
              </Badge>
            </div>
            <p id={`settings-condition-dimensions-card-p-1-${group.key}`} data-testid="settings-condition-dimensions-card-p-1" className="text-xs text-muted-foreground">{group.description}</p>
            {group.kind === "table" ? (
              <DimensionTable headers={group.headers} rows={group.rows} />
            ) : (
              <DimensionChips items={group.items} />
            )}
          </section>
        ))}

        {data && (
          <p id="settings-condition-dimensions-card-p-2" data-testid="settings-condition-dimensions-card-p-2" className="text-xs text-muted-foreground">
            API ยังไม่มี endpoint แก้ไขเงื่อนไข — เพิ่มหรือแก้รหัสทำได้ที่
            migration/seed ของฐานข้อมูลเท่านั้น หน้าจอนี้จึงไม่มีฟอร์ม
          </p>
        )}
      </CardContent>
    </Card>
  );
}