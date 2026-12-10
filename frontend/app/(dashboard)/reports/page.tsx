"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

import {
  getCustomersAnalytics,
  getConversion,
  getMatrixReport,
  getPaymentMethods,
  getProductScatter,
} from "@/lib/api/analytics";
import {
  getActivityReport,
  getChannelsReport,
  getGradesReport,
  getMonthlyReport,
  getProductsReport,
  getReportSummary,
  getTopCustomersReport,
  type ReportRange,
} from "@/lib/api/reports";
import { isRangeInvalid, resolveRange } from "@/lib/date-range";
import {
  daysAgo,
  formatDate,
  toDateInput,
} from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type {
  ChannelReportRow,
  GradeReportRow,
  MonthlyReportRow,
  ReportSummary,
} from "@/types/api";
import {
  DateRangeFilter,
  type RangePreset,
} from "@/components/dashboard/date-range-filter";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { PageHeader } from "@/components/layout/page-header";
import {
  ReportsPanel,
  type BaseReports,
  type DatasetStates,
  type ReportsExtras,
} from "@/components/reports/panels";
import {
  isReportsTabId,
  ReportsTabNav,
  ReportsTabPanel,
  type DatasetState,
  type ReportsDatasetKey,
  type ReportsTabId,
} from "@/components/reports/tab-shell";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const READ_ROLES = ["owner", "admin", "manager", "viewer"];

type BaseData = {
  summary: ReportSummary | null;
  monthly: MonthlyReportRow[];
  channels: ChannelReportRow[];
  grades: GradeReportRow[];
};

// Which extra endpoint feeds which tab. An empty list means the tab is answered
// entirely by the four base reports (summary, monthly, channels, grades).
const TAB_DATASETS: Record<ReportsTabId, ReportsDatasetKey[]> = {
  overview: ["payments"],
  sales: ["activity", "scatter", "conversion"],
  channels: ["matrixChannel", "payments"],
  conditions: ["matrixGrade"],
  customers: ["customers", "topCustomers"],
  products: ["products", "scatter"],
  time: ["activity"],
};

const EMPTY_EXTRAS: ReportsExtras = {
  payments: [],
  activity: null,
  scatter: [],
  conversion: null,
  matrixChannel: null,
  matrixGrade: null,
  customers: null,
  topCustomers: [],
  products: [],
};

const DATASET_KEYS = Object.keys(EMPTY_EXTRAS) as ReportsDatasetKey[];

async function fetchDataset(
  key: ReportsDatasetKey,
  scope: ReportRange,
  signal: AbortSignal,
): Promise<unknown> {
  switch (key) {
    case "payments":
      return (await getPaymentMethods(scope, signal)).items;
    case "activity":
      return getActivityReport(scope, signal);
    case "scatter":
      return (await getProductScatter(scope, signal)).items;
    case "conversion":
      return getConversion(scope, signal);
    case "matrixChannel":
      return getMatrixReport("channel", scope, signal);
    case "matrixGrade":
      return getMatrixReport("price_grade", scope, signal);
    case "customers":
      return getCustomersAnalytics(scope, signal);
    case "topCustomers":
      return (await getTopCustomersReport(scope, signal)).items;
    case "products":
      return (await getProductsReport(scope, signal)).items;
    default:
      return null;
  }
}

function ReportsSkeleton() {
  return (
    <div data-testid="reports-div-1" className="space-y-4">
      <div data-testid="reports-div-2" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton key={index} className="h-24 w-full" />
        ))}
      </div>
      <Skeleton className="h-64 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export default function ReportsPage() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && READ_ROLES.includes(role);

  const [preset, setPreset] = useState<RangePreset>("year");
  const [customFrom, setCustomFrom] = useState(toDateInput(daysAgo(364)));
  const [customTo, setCustomTo] = useState(toDateInput(new Date()));

  const [activeTab, setActiveTab] = useState<ReportsTabId>("overview");

  const [reports, setReports] = useState<BaseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [partial, setPartial] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [extras, setExtras] = useState<Partial<ReportsExtras>>({});
  const [datasetStates, setDatasetStates] = useState<
    Partial<Record<ReportsDatasetKey, DatasetState>>
  >({});

  // One abort controller per lazily loaded dataset, plus the generation of the
  // current range. Both together keep an old response from landing in a new
  // range or after the page unmounted.
  const abortersRef = useRef(new Map<ReportsDatasetKey, AbortController>());
  const loadedRef = useRef(new Set<ReportsDatasetKey>());
  const scopeRef = useRef(0);

  const customInvalid = isRangeInvalid(preset, customFrom, customTo);

  const range = useMemo(() => {
    if (customInvalid) {
      return null;
    }
    return resolveRange(preset, customFrom, customTo);
  }, [customFrom, customInvalid, customTo, preset]);

  const rangeKey = range ? `${range.from}|${range.to}` : "";

  // Restore the tab from ?tab= after mount (window is not available during the
  // server render, so the first paint is always ภาพรวม).
  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (isReportsTabId(tab)) {
      setActiveTab(tab);
    }
  }, []);

  const selectTab = useCallback((tab: ReportsTabId) => {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, []);

  // Base reports: needed by every tab, so they load once per range.
  useEffect(() => {
    if (!allowed) {
      return;
    }

    if (!range) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const scope = { from: range.from, to: range.to };

    setLoading(true);
    setError(null);
    setPartial(false);

    Promise.all([
      getReportSummary(scope, controller.signal).catch(() => null),
      getMonthlyReport(scope, controller.signal).catch(() => null),
      getChannelsReport(scope, controller.signal).catch(() => null),
      getGradesReport(scope, controller.signal).catch(() => null),
    ]).then(([summary, monthly, channels, grades]) => {
      if (controller.signal.aborted) {
        return;
      }

      const results = [summary, monthly, channels, grades];
      const failed = results.filter((result) => result === null).length;

      if (failed === results.length) {
        setError(new Error("ไม่สามารถโหลดรายงานได้"));
      } else if (failed > 0) {
        setPartial(true);
      }

      setReports({
        summary,
        monthly: monthly?.items ?? [],
        channels: channels?.items ?? [],
        grades: grades?.items ?? [],
      });
      setLoading(false);
    });

    return () => controller.abort();
  }, [allowed, range, reloadKey]);

  const abortAll = useCallback(() => {
    for (const controller of abortersRef.current.values()) {
      controller.abort();
    }
    abortersRef.current.clear();
  }, []);

  // A new range (or a manual refresh) throws away every lazy dataset so the next
  // tab open fetches for the new dates.
  useEffect(() => {
    abortAll();
    loadedRef.current.clear();
    scopeRef.current += 1;
    setExtras({});
    setDatasetStates({});
    return abortAll;
  }, [abortAll, rangeKey, reloadKey]);

  const ensureDatasets = useCallback(
    (tab: ReportsTabId) => {
      if (!range) {
        return;
      }

      const scopeId = scopeRef.current;

      for (const key of TAB_DATASETS[tab]) {
        if (loadedRef.current.has(key) || abortersRef.current.has(key)) {
          continue;
        }

        const controller = new AbortController();
        abortersRef.current.set(key, controller);
        setDatasetStates((prev) => ({
          ...prev,
          [key]: { status: "loading" },
        }));

        fetchDataset(key, range, controller.signal)
          .then((value) => {
            if (controller.signal.aborted || scopeRef.current !== scopeId) {
              return;
            }
            setExtras((prev) => ({ ...prev, [key]: value } as Partial<ReportsExtras>));
            setDatasetStates((prev) => ({
              ...prev,
              [key]: { status: "ready" },
            }));
            loadedRef.current.add(key);
          })
          .catch((fetchError: unknown) => {
            if (controller.signal.aborted || scopeRef.current !== scopeId) {
              return;
            }
            setDatasetStates((prev) => ({
              ...prev,
              [key]: {
                status: "error",
                error:
                  fetchError instanceof Error
                    ? fetchError.message
                    : "โหลดข้อมูลไม่สำเร็จ",
              },
            }));
            // Mark as attempted so a failing endpoint does not loop; the refresh
            // button is the explicit retry.
            loadedRef.current.add(key);
          })
          .finally(() => {
            if (abortersRef.current.get(key) === controller) {
              abortersRef.current.delete(key);
            }
          });
      }
    },
    [range],
  );

  // Lazy per tab: only the active tab's extras are requested, and only once.
  useEffect(() => {
    if (!allowed || !range) {
      return;
    }
    ensureDatasets(activeTab);
  }, [activeTab, allowed, ensureDatasets, range]);

  const base = useMemo<BaseReports>(
    () => ({
      summary: reports?.summary ?? null,
      monthly: reports?.monthly ?? [],
      channels: reports?.channels ?? [],
      grades: reports?.grades ?? [],
    }),
    [reports],
  );

  const extrasForPanels = useMemo<ReportsExtras>(
    () => ({ ...EMPTY_EXTRAS, ...extras }),
    [extras],
  );

  const statesForPanels = useMemo<DatasetStates>(() => {
    const states = {} as DatasetStates;
    for (const key of DATASET_KEYS) {
      states[key] = datasetStates[key] ?? { status: "loading" };
    }
    return states;
  }, [datasetStates]);

  if (!allowed) {
    return (
      <div data-testid="reports-div-3" className="space-y-4">
        <PageHeader
          title="รายงาน"
          description="รายงานยอดขายสำหรับ owner, admin, manager และ viewer"
        />
        <NoAccess
          title="ไม่มีสิทธิ์ดูรายงาน"
          description="รายงานยอดขาย ต้นทุน และกำไรเปิดให้ owner, admin, manager และ viewer"
        />
      </div>
    );
  }

  return (
    <div data-testid="reports-div-4" className="space-y-4">
      <PageHeader
        title="รายงาน"
        description="พื้นที่วิเคราะห์แบบแยกแท็บ — ยอดขาย ช่องทาง เงื่อนไขลูกค้า ลูกค้า สินค้า และเวลา"
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => setReloadKey((value) => value + 1)}
            disabled={loading}
          >
            <RefreshCw
              className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"}
            />
            รีเฟรช
          </Button>
        }
      />

      <div data-testid="reports-div-5" className="flex flex-col gap-2 rounded-lg border bg-background p-3 sm:flex-row sm:items-center sm:justify-between">
        <DateRangeFilter
          preset={preset}
          onPresetChange={setPreset}
          customFrom={customFrom}
          customTo={customTo}
          onCustomFromChange={setCustomFrom}
          onCustomToChange={setCustomTo}
          invalid={customInvalid}
        />
        <p data-testid="reports-p-1" className="text-xs text-muted-foreground">
          {range && `${formatDate(range.from)} - ${formatDate(range.to)}`}
        </p>
      </div>

      {customInvalid && (
        <Alert variant="warning">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>ช่วงวันที่ไม่ถูกต้อง</AlertTitle>
          <AlertDescription>
            กรุณาเลือกวันที่เริ่มต้นและสิ้นสุดให้ถูกต้อง
          </AlertDescription>
        </Alert>
      )}

      {partial && (
        <Alert variant="warning">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>รายงานบางส่วนโหลดไม่สำเร็จ</AlertTitle>
          <AlertDescription>
            บาง endpoint ของรายงานยังไม่ตอบกลับ ตัวเลขที่แสดงอาจไม่ครบทุกส่วน
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <LoadError
          error={error}
          notReadyPath="/api/v1/reports/*"
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      )}

      <ReportsTabNav active={activeTab} onChange={selectTab} />

      <ReportsTabPanel tab={activeTab}>
        {loading && !reports ? (
          <ReportsSkeleton />
        ) : (
          <ReportsPanel
            tab={activeTab}
            base={base}
            extras={extrasForPanels}
            states={statesForPanels}
          />
        )}
      </ReportsTabPanel>
    </div>
  );
}