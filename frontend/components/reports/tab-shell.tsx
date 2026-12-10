"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { AlertCircle } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

// Tab order mirrors docs/analytics-plan.md section 4 so a reader of the plan can
// find the same questions in the same order on screen.
export type ReportsTabId =
  | "overview"
  | "sales"
  | "channels"
  | "conditions"
  | "customers"
  | "products"
  | "time";

export const REPORTS_TABS: { id: ReportsTabId; label: string }[] = [
  { id: "overview", label: "ภาพรวม" },
  { id: "sales", label: "ยอดขาย" },
  { id: "channels", label: "ช่องทาง" },
  { id: "conditions", label: "เงื่อนไขลูกค้า" },
  { id: "customers", label: "ลูกค้า" },
  { id: "products", label: "สินค้า" },
  { id: "time", label: "เวลา" },
];

export function isReportsTabId(value: string | null): value is ReportsTabId {
  return REPORTS_TABS.some((tab) => tab.id === value);
}

// Extra data that only some tabs need. Kept separate from the four base reports
// so switching tabs never re-fetches what is already on screen.
export type ReportsDatasetKey =
  | "payments"
  | "activity"
  | "scatter"
  | "conversion"
  | "matrixChannel"
  | "matrixGrade"
  | "customers"
  | "topCustomers"
  | "products";

export type DatasetState = {
  status: "loading" | "ready" | "error";
  error?: string;
};

export function ReportsTabNav({
  active,
  onChange,
}: {
  active: ReportsTabId;
  onChange: (tab: ReportsTabId) => void;
}) {
  const refs = useRef<Partial<Record<ReportsTabId, HTMLButtonElement | null>>>(
    {},
  );

  function focusTab(index: number) {
    const bounded = (index + REPORTS_TABS.length) % REPORTS_TABS.length;
    const next = REPORTS_TABS[bounded];
    refs.current[next.id]?.focus();
    onChange(next.id);
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    switch (event.key) {
      case "ArrowRight":
        event.preventDefault();
        focusTab(index + 1);
        break;
      case "ArrowLeft":
        event.preventDefault();
        focusTab(index - 1);
        break;
      case "Home":
        event.preventDefault();
        focusTab(0);
        break;
      case "End":
        event.preventDefault();
        focusTab(REPORTS_TABS.length - 1);
        break;
      default:
        break;
    }
  }

  return (
    <div data-testid="reports-tab-shell-div-1"
      role="tablist"
      aria-label="แท็บรายงาน"
      className="flex gap-1 overflow-x-auto rounded-lg border bg-muted/40 p-1"
    >
      {REPORTS_TABS.map((tab, index) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            ref={(element) => {
              refs.current[tab.id] = element;
            }}
            data-testid="reports-tab-shell-button-1"
            type="button"
            role="tab"
            id={`reports-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={selected ? `reports-panel-${tab.id}` : undefined}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={
              selected
                ? "shrink-0 rounded-md bg-background px-3 py-1.5 text-sm font-medium shadow-sm"
                : "shrink-0 rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-background/60 hover:text-foreground"
            }
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export function ReportsTabPanel({
  tab,
  children,
}: {
  tab: ReportsTabId;
  children: ReactNode;
}) {
  return (
    <div data-testid="reports-tab-shell-div-2"
      role="tabpanel"
      id={`reports-panel-${tab}`}
      aria-labelledby={`reports-tab-${tab}`}
      tabIndex={0}
      className="space-y-4 focus:outline-none"
    >
      {children}
    </div>
  );
}

// One lazy dataset went missing. Show it inside its own tab so the rest of the
// page keeps working instead of blanking out.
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
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertCircle className="h-4 w-4 text-destructive" />
            โหลด{label}ไม่สำเร็จ
          </CardTitle>
          <CardDescription>
            แท็บอื่นยังใช้งานได้ปกติ กดปุ่มรีเฟรชด้านบนเพื่อลองอีกครั้ง
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p data-testid="reports-tab-shell-p-1" className="text-xs text-muted-foreground">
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

// Short muted note for a data caveat that belongs to the tab the reader is on.
export function CaveatNote({ children }: { children: ReactNode }) {
  return (
    <p data-testid="reports-tab-shell-p-2" className="text-xs text-muted-foreground">
      {children}
    </p>
  );
}