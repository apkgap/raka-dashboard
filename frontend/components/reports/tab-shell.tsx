"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// One section of the report per sidebar entry (docs/analytics-plan.md §4), in
// the same order a reader of the plan meets them.
export type ReportsTabId =
  | "overview"
  | "sales"
  | "channels"
  | "conditions"
  | "customers"
  | "products"
  | "time";

export const REPORTS_SECTIONS: { id: ReportsTabId; label: string }[] = [
  { id: "overview", label: "ภาพรวม" },
  { id: "sales", label: "ยอดขาย" },
  { id: "channels", label: "ช่องทาง" },
  { id: "conditions", label: "เงื่อนไขลูกค้า" },
  { id: "customers", label: "ลูกค้า" },
  { id: "products", label: "สินค้า" },
  { id: "time", label: "เวลา" },
];

export function isReportsTabId(value: string | null): value is ReportsTabId {
  return REPORTS_SECTIONS.some((section) => section.id === value);
}

export function reportsSectionLabel(section: ReportsTabId): string {
  return (
    REPORTS_SECTIONS.find((entry) => entry.id === section)?.label ?? section
  );
}

/**
 * The sub-topics of one section. They are links (`?view=`), not client state,
 * so every sub-topic has a URL and the back button works. A section with a
 * single sub-topic shows no bar at all.
 */
export type ReportsSubTab = { id: string; label: string };

export const REPORTS_SUBTABS: Record<ReportsTabId, ReportsSubTab[]> = {
  overview: [
    { id: "chart", label: "กราฟ" },
    { id: "table", label: "ตาราง" },
  ],
  sales: [
    { id: "trend", label: "ยอดขาย" },
    { id: "products", label: "สินค้า" },
    { id: "table", label: "ตาราง" },
  ],
  channels: [
    { id: "chart", label: "กราฟ" },
    { id: "table", label: "ตาราง" },
  ],
  conditions: [
    { id: "chart", label: "กราฟ" },
    { id: "table", label: "ตาราง" },
  ],
  customers: [
    { id: "stat", label: "สถิติ" },
    { id: "list", label: "รายชื่อ" },
  ],
  products: [
    { id: "chart", label: "กราฟ" },
    { id: "ranking", label: "อันดับ" },
    { id: "table", label: "ตาราง" },
  ],
  time: [{ id: "chart", label: "กราฟ" }],
};

/** Unknown or missing `?view=` falls back to the first sub-topic. */
export function resolveSubTab(
  section: ReportsTabId,
  value: string | null | undefined,
): ReportsSubTab {
  const tabs = REPORTS_SUBTABS[section];
  return tabs.find((tab) => tab.id === value) ?? tabs[0];
}

/** `?view=` of the first sub-topic is left out so the canonical URL stays short. */
export function subTabHref(section: ReportsTabId, tabId: string): string {
  const first = REPORTS_SUBTABS[section][0]?.id;
  return tabId === first
    ? `/reports/${section}`
    : `/reports/${section}?view=${tabId}`;
}

export function ReportsSubNav({
  section,
  active,
}: {
  section: ReportsTabId;
  active: string;
}) {
  const tabs = REPORTS_SUBTABS[section];
  if (tabs.length < 2) {
    return null;
  }

  return (
    <nav id="reports-tab-shell-nav-1" data-testid="reports-tab-shell-nav-1"
      aria-label={`หัวข้อย่อยของ${reportsSectionLabel(section)}`}
      className="flex gap-1 overflow-x-auto rounded-lg border bg-muted/40 p-1"
    >
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <Link
            key={tab.id}
            href={subTabHref(section, tab.id)}
            aria-current={selected ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-md px-3 py-1.5 text-sm transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
              selected
                ? "bg-background font-medium text-foreground shadow-sm"
                : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

// Extra data that only some sections need. Kept separate from the four base
// reports so opening a section never re-fetches what is already on screen.
export type ReportsDatasetKey =
  | "payments"
  | "activity"
  | "scatter"
  | "conversion"
  | "matrixChannel"
  | "matrixGrade"
  | "matrixTalk"
  | "matrixCustomerType"
  | "matrixCategory"
  | "customers"
  | "topCustomers"
  | "products"
  | "histogram";

export type DatasetState = {
  status: "loading" | "ready" | "error";
  error?: string;
  /** The endpoint is not deployed yet (a 404), which is not a failure. */
  notReady?: boolean;
};

/**
 * `GET /reports/sales-heatmap?grain=…` — the same sales numbers at four time
 * grains. The backend owns the buckets so every screen sees the same ones.
 */
export type SalesHeatmapGrain = "day" | "weekday" | "month" | "year";

export type SalesHeatmapCell = {
  /** `day` grain: the ISO date of the cell. */
  day?: string;
  /** `weekday` grain: 0 = Monday … 6 = Sunday. */
  weekday?: number;
  /** `weekday` grain: the Thai weekday; `month` grain: "YYYY-MM". */
  label?: string;
  year?: number;
  month?: number;
  /** `weekday` grain: how many days the row aggregates. */
  days?: number;
  orders_count: number;
  revenue_satang: number;
};

export type SalesHeatmapReport = {
  grain: SalesHeatmapGrain;
  from?: string;
  to?: string;
  total: { orders_count: number; revenue_satang: number };
  cells: SalesHeatmapCell[];
};

// One lazy dataset went missing. Show it inside its own section so the rest of
// the page keeps working instead of blanking out.
export function DatasetBoundary({
  state,
  label,
  children,
}: {
  state: DatasetState;
  label: string;
  children: ReactNode;
}) {
  if (state.status === "error") {
    // A 404 (or a dimension the backend does not know yet) is not a failure:
    // the card stays where the chart will be and says it is not deployed.
    if (state.notReady) {
      return (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">ยังไม่มีข้อมูล{label}</CardTitle>
            <CardDescription>
              endpoint นี้ยังไม่พร้อมใน backend — การ์ดนี้จะแสดงกราฟทันทีเมื่อ
              endpoint พร้อม
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p data-testid="reports-tab-shell-p-1" className="text-xs text-muted-foreground">
              {state.error ?? "endpoint ยังไม่พร้อม"}
            </p>
          </CardContent>
        </Card>
      );
    }

    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertCircle className="h-4 w-4 text-destructive" />
            โหลด{label}ไม่สำเร็จ
          </CardTitle>
          <CardDescription>
            ส่วนอื่นยังใช้งานได้ปกติ กดปุ่มรีเฟรชด้านบนเพื่อลองอีกครั้ง
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p data-testid="reports-tab-shell-p-2" className="text-xs text-muted-foreground">
            {state.error ?? "ไม่ได้รับข้อมูลจากเซิร์ฟเวอร์"}
          </p>
        </CardContent>
      </Card>
    );
  }

  if (state.status === "loading") {
    return <Skeleton className="h-64 w-full" />;
  }

  return <>{children}</>;
}

// Short muted note for a data caveat that belongs to the section the reader is on.
export function CaveatNote({ children }: { children: ReactNode }) {
  return <p data-testid="reports-tab-shell-p-3" className="text-xs text-muted-foreground">{children}</p>;
}