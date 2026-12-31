"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  REPORTS_SUBTABS,
  reportsSectionLabel,
  subTabHref,
  type ReportsTabId,
} from "./sections";
import { RiErrorWarningLine } from "@remixicon/react";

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
export {
  REPORTS_SECTIONS,
  REPORTS_SUBTABS,
  isReportsTabId,
  reportsSectionLabel,
  resolveSubTab,
  subTabHref,
} from "./sections";
export type { ReportsTabId, ReportsSubTab } from "./sections";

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
          <Link data-testid="reports-tab-shell-Link-1" id={`reports-tab-shell-Link-1-${tab.id}`}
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
  /** `day` grain: who bought that day, busiest first. */
  customers?: { name: string; orders_count: number; revenue_satang: number }[];
  orders_count: number;
  revenue_satang: number;
  profit_satang?: number;
};

export type SalesHeatmapReport = {
  grain: SalesHeatmapGrain;
  from?: string;
  to?: string;
  total: { orders_count: number; revenue_satang: number; profit_satang?: number };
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
        <Card data-testid="reports-tab-shell-Card-1" id="reports-tab-shell-Card-1" className="reports-tab-shell-Card-1">
          <CardHeader data-testid="reports-tab-shell-CardHeader-1" id="reports-tab-shell-CardHeader-1" className="reports-tab-shell-CardHeader-1">
            <CardTitle data-testid="reports-tab-shell-CardTitle-1" id="reports-tab-shell-CardTitle-1" className="text-base">ยังไม่มีข้อมูล{label}</CardTitle>
            <CardDescription data-testid="reports-tab-shell-CardDescription-1" id="reports-tab-shell-CardDescription-1" className="reports-tab-shell-CardDescription-1">
              endpoint นี้ยังไม่พร้อมใน backend — การ์ดนี้จะแสดงกราฟทันทีเมื่อ
              endpoint พร้อม
            </CardDescription>
          </CardHeader>
          <CardContent data-testid="reports-tab-shell-CardContent-1" id="reports-tab-shell-CardContent-1" className="reports-tab-shell-CardContent-1">
            <p id="reports-tab-shell-p-1" data-testid="reports-tab-shell-p-1" className="text-xs text-muted-foreground">
              {state.error ?? "endpoint ยังไม่พร้อม"}
            </p>
          </CardContent>
        </Card>
      );
    }

    return (
      <Card data-testid="reports-tab-shell-Card-2" id="reports-tab-shell-Card-2" className="reports-tab-shell-Card-2">
        <CardHeader data-testid="reports-tab-shell-CardHeader-2" id="reports-tab-shell-CardHeader-2" className="reports-tab-shell-CardHeader-2">
          <CardTitle data-testid="reports-tab-shell-CardTitle-2" id="reports-tab-shell-CardTitle-2" className="flex items-center gap-2 text-base">
            <RiErrorWarningLine data-testid="reports-tab-shell-RiErrorWarningLine-1" id="reports-tab-shell-RiErrorWarningLine-1" className="h-4 w-4 text-destructive" />
            โหลด{label}ไม่สำเร็จ
          </CardTitle>
          <CardDescription data-testid="reports-tab-shell-CardDescription-2" id="reports-tab-shell-CardDescription-2" className="reports-tab-shell-CardDescription-2">
            ส่วนอื่นยังใช้งานได้ปกติ กดปุ่มรีเฟรชด้านบนเพื่อลองอีกครั้ง
          </CardDescription>
        </CardHeader>
        <CardContent data-testid="reports-tab-shell-CardContent-2" id="reports-tab-shell-CardContent-2" className="reports-tab-shell-CardContent-2">
          <p id="reports-tab-shell-p-2" data-testid="reports-tab-shell-p-2" className="text-xs text-muted-foreground">
            {state.error ?? "ไม่ได้รับข้อมูลจากเซิร์ฟเวอร์"}
          </p>
        </CardContent>
      </Card>
    );
  }

  if (state.status === "loading") {
    return <Skeleton data-testid="reports-tab-shell-Skeleton-1" id="reports-tab-shell-Skeleton-1" className="h-64 w-full" />;
  }

  return <>{children}</>;
}

// Short muted note for a data caveat that belongs to the section the reader is on.
export function CaveatNote({ children }: { children: ReactNode }) {
  return <p id="reports-tab-shell-p-3" data-testid="reports-tab-shell-p-3" className="text-xs text-muted-foreground">{children}</p>;
}