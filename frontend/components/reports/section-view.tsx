"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RiErrorWarningLine, RiRefreshLine } from "@remixicon/react";

import {
  getCustomersAnalytics,
  getConversion,
  getMatrixReport,
  getOrderHistogram,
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
import { ExportMenu } from "@/components/exports/export-menu";
import type { ExportModule } from "@/lib/api/exports";
import { ApiError, apiFetch } from "@/lib/api/client";
import { toQuery } from "@/lib/api/query";
import { isRangeInvalid, resolveRange } from "@/lib/date-range";
import { daysAgo, formatDate, toDateInput } from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type {
  ChannelReportRow,
  GradeReportRow,
  MonthlyReportRow,
  ReportSummary,
} from "@/types/api";
import type { MatrixDimension } from "@/types/analytics";
import {
  DateRangeFilter,
  type RangePreset,
} from "@/components/dashboard/date-range-filter";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { PageHeader } from "@/components/layout/page-header";
import { RangeSummaryBanner } from "@/components/reports/range-summary";
import {
  ReportsPanel,
  type BaseReports,
  type DatasetStates,
  type ReportsExtras,
} from "@/components/reports/panels";
import {
  reportsSectionLabel,
  ReportsSubNav,
  type DatasetState,
  type ReportsDatasetKey,
  type ReportsTabId,
  type SalesHeatmapGrain,
  type SalesHeatmapReport,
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

// Which extra endpoint feeds which section. An empty list means the section is
// answered entirely by the four base reports (summary, monthly, channels,
// grades).
const SECTION_DATASETS: Record<ReportsTabId, ReportsDatasetKey[]> = {
  overview: ["matrixChannel"],
  sales: ["activity", "scatter", "histogram"],
  products: ["products", "scatter", "matrixCategory"],
  customers: [
    "customers",
    "topCustomers",
    "matrixCustomerType",
    "matrixGrade",
    "matrixTalk",
  ],
  channels: ["matrixChannel", "payments"],
};

const EMPTY_EXTRAS: ReportsExtras = {
  payments: [],
  activity: null,
  scatter: [],
  conversion: null,
  matrixChannel: null,
  matrixGrade: null,
  matrixTalk: null,
  matrixCustomerType: null,
  matrixCategory: null,
  customers: null,
  topCustomers: [],
  products: [],
  histogram: null,
};

const DATASET_KEYS = Object.keys(EMPTY_EXTRAS) as ReportsDatasetKey[];

/** `GET /reports/sales-heatmap` — the same sales numbers at one time grain. */
async function getSalesHeatmap(
  scope: ReportRange,
  grain: SalesHeatmapGrain,
  signal: AbortSignal,
): Promise<SalesHeatmapReport> {
  return apiFetch<SalesHeatmapReport>(
    `/reports/sales-heatmap?${toQuery({ ...scope, grain })}`,
    { signal },
  );
}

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
    case "matrixTalk":
      return getMatrixReport("talk_grade", scope, signal);
    case "matrixCustomerType":
      return getMatrixReport("customer_type", scope, signal);
    case "matrixCategory":
      // The backend adds rows=product_category; until it does, the route answers
      // 400 instead of 404 and the card says "endpoint ยังไม่พร้อม".
      return getMatrixReport(
        "product_category" as MatrixDimension,
        scope,
        signal,
      );
    case "customers":
      return getCustomersAnalytics(scope, signal);
    case "topCustomers":
      return (await getTopCustomersReport(scope, signal)).items;
    case "products":
      return (await getProductsReport(scope, signal)).items;
    case "histogram":
      return getOrderHistogram(scope, "order_total", 12, signal);
    default:
      return null;
  }
}

function SectionSkeleton() {
  return (
    <div id="reports-section-view-div-1" data-testid="reports-section-view-div-1" className="space-y-4">
      <div id="reports-section-view-div-2" data-testid="reports-section-view-div-2" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton data-testid="reports-section-view-Skeleton-1" id={`reports-section-view-Skeleton-1-${index}`} key={index} className="h-24 w-full" />
        ))}
      </div>
      <Skeleton data-testid="reports-section-view-Skeleton-2" id="reports-section-view-Skeleton-2" className="h-64 w-full" />
      <Skeleton data-testid="reports-section-view-Skeleton-3" id="reports-section-view-Skeleton-3" className="h-64 w-full" />
    </div>
  );
}

/**
 * One report section (`/reports/<section>`). The section comes from the route
 * and the sub-topic from `?view=` — both are real URLs, so the back button and
 * sharing a link work.
 */
export function ReportsSectionView({
  section,
  view,
}: {
  section: ReportsTabId;
  view: string;
}) {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && READ_ROLES.includes(role);

  const [preset, setPreset] = useState<RangePreset>("year");
  const [customFrom, setCustomFrom] = useState(toDateInput(daysAgo(364)));
  const [customTo, setCustomTo] = useState(toDateInput(new Date()));

  const [reports, setReports] = useState<BaseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [partial, setPartial] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [extras, setExtras] = useState<Partial<ReportsExtras>>({});
  const [datasetStates, setDatasetStates] = useState<
    Partial<Record<ReportsDatasetKey, DatasetState>>
  >({});

  // The sales heatmap is asked for one grain at a time. Every grain is cached
  // per range, so flipping back and forth never refetches.
  const [salesGrain, setSalesGrain] = useState<SalesHeatmapGrain>("day");
  const [salesHeatmap, setSalesHeatmap] = useState<SalesHeatmapReport | null>(
    null,
  );
  const [salesHeatmapState, setSalesHeatmapState] = useState<DatasetState>({
    status: "loading",
  });
  const salesHeatmapCacheRef = useRef(new Map<string, SalesHeatmapReport>());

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
  const apiScope = useMemo<ReportRange>(
    () => (range && range.from && range.to ? { from: range.from, to: range.to } : {}),
    [range],
  );

  // Base reports: needed by every section, so they load once per range.
  useEffect(() => {
    if (!allowed) {
      return;
    }

    if (!range) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const scope = apiScope;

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
  // section open fetches for the new dates.
  useEffect(() => {
    abortAll();
    loadedRef.current.clear();
    salesHeatmapCacheRef.current.clear();
    scopeRef.current += 1;
    setExtras({});
    setDatasetStates({});
    return abortAll;
  }, [abortAll, rangeKey, reloadKey]);

  const ensureDatasets = useCallback(
    (target: ReportsTabId) => {
      if (!range) {
        return;
      }

      const scopeId = scopeRef.current;

      for (const key of SECTION_DATASETS[target]) {
        if (loadedRef.current.has(key) || abortersRef.current.has(key)) {
          continue;
        }

        const controller = new AbortController();
        abortersRef.current.set(key, controller);
        setDatasetStates((prev) => ({
          ...prev,
          [key]: { status: "loading" },
        }));

        fetchDataset(key, apiScope, controller.signal)
          .then((value) => {
            if (controller.signal.aborted || scopeRef.current !== scopeId) {
              return;
            }
            setExtras(
              (prev) => ({ ...prev, [key]: value } as Partial<ReportsExtras>),
            );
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
                // A 404 means the endpoint is not deployed yet, not a failure.
                // A 400 on the product-category matrix means the same: the
                // backend does not know that dimension yet.
                notReady:
                  fetchError instanceof ApiError &&
                  (fetchError.status === 404 ||
                    (key === "matrixCategory" && fetchError.status === 400)),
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
    [apiScope],
  );

  // Lazy per section: only the open section's extras are requested, and once.
  useEffect(() => {
    if (!allowed || !range) {
      return;
    }
    ensureDatasets(section);
  }, [allowed, ensureDatasets, range, section]);

  // The sales heatmap at the chosen grain: loaded only while the sales section
  // is open, and only for a grain that is not already in the cache.
  useEffect(() => {
    if (!allowed || !range || section !== "sales") {
      return;
    }

    const key = `${salesGrain}|${rangeKey}`;
    const cached = salesHeatmapCacheRef.current.get(key);
    if (cached) {
      setSalesHeatmap(cached);
      setSalesHeatmapState({ status: "ready" });
      return;
    }

    const controller = new AbortController();
    const scopeId = scopeRef.current;
    setSalesHeatmapState({ status: "loading" });

    getSalesHeatmap(apiScope, salesGrain, controller.signal)
      .then((report) => {
        if (controller.signal.aborted || scopeRef.current !== scopeId) {
          return;
        }
        salesHeatmapCacheRef.current.set(key, report);
        setSalesHeatmap(report);
        setSalesHeatmapState({ status: "ready" });
      })
      .catch((fetchError: unknown) => {
        if (controller.signal.aborted || scopeRef.current !== scopeId) {
          return;
        }
        setSalesHeatmap(null);
        setSalesHeatmapState({
          status: "error",
          error:
            fetchError instanceof Error
              ? fetchError.message
              : "โหลดข้อมูลไม่สำเร็จ",
          // 404 = the endpoint is not deployed yet, not a failure.
          notReady: fetchError instanceof ApiError && fetchError.status === 404,
        });
      });

    return () => controller.abort();
  }, [allowed, apiScope, range, rangeKey, reloadKey, salesGrain, section]);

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

  const salesHeatmapForPanels = useMemo(
    () => ({
      grain: salesGrain,
      state: salesHeatmapState,
      report: salesHeatmap,
      onGrainChange: setSalesGrain,
      range:
        apiScope.from && apiScope.to
          ? apiScope
          : salesHeatmap?.from && salesHeatmap?.to
            ? { from: salesHeatmap.from, to: salesHeatmap.to }
            : undefined,
    }),
    [apiScope, salesGrain, salesHeatmap, salesHeatmapState],
  );

  const sectionLabel = reportsSectionLabel(section);

  if (!allowed) {
    return (
      <div id="reports-section-view-div-3" data-testid="reports-section-view-div-3" className="space-y-4">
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
    <div id="reports-section-view-div-4" data-testid="reports-section-view-div-4" className="space-y-4">
      <PageHeader
        title={`รายงาน · ${sectionLabel}`}
        description="พื้นที่วิเคราะห์ของแต่ละหัวข้อ — เลือกหัวข้ออื่นได้จากเมนูด้านข้าง"
        actions={
          <div className="flex items-center gap-2">
            <ExportMenu
              module={`reports-${section}` as ExportModule}
              params={{
                from: apiScope.from || undefined,
                to: apiScope.to || undefined,
              }}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => setReloadKey((value) => value + 1)}
              disabled={loading}
            >
              <RiRefreshLine
                className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"}
              />
              รีเฟรช
            </Button>
          </div>
        }
      />

      <div id="reports-section-view-div-5" data-testid="reports-section-view-div-5" className="flex flex-col gap-2 rounded-lg border bg-background p-3 sm:flex-row sm:items-center sm:justify-between">
        <DateRangeFilter
          preset={preset}
          onPresetChange={setPreset}
          customFrom={customFrom}
          customTo={customTo}
          onCustomFromChange={setCustomFrom}
          onCustomToChange={setCustomTo}
          invalid={customInvalid}
        />
        <p id="reports-section-view-p-1" data-testid="reports-section-view-p-1" className="text-xs text-muted-foreground">
          {preset === "all"
            ? "ตลอดกาล (รวมทุกปี)"
            : range && range.from && range.to
              ? `${formatDate(range.from)} - ${formatDate(range.to)}`
              : ""}
        </p>
      </div>

      {customInvalid && (
        <Alert data-testid="reports-section-view-Alert-1" id="reports-section-view-Alert-1" className="reports-section-view-Alert-1" variant="warning">
          <RiErrorWarningLine data-testid="reports-section-view-RiErrorWarningLine-1" id="reports-section-view-RiErrorWarningLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="reports-section-view-AlertTitle-1" id="reports-section-view-AlertTitle-1" className="reports-section-view-AlertTitle-1">ช่วงวันที่ไม่ถูกต้อง</AlertTitle>
          <AlertDescription data-testid="reports-section-view-AlertDescription-1" id="reports-section-view-AlertDescription-1" className="reports-section-view-AlertDescription-1">
            กรุณาเลือกวันที่เริ่มต้นและสิ้นสุดให้ถูกต้อง
          </AlertDescription>
        </Alert>
      )}

      {partial && (
        <Alert data-testid="reports-section-view-Alert-2" id="reports-section-view-Alert-2" className="reports-section-view-Alert-2" variant="warning">
          <RiErrorWarningLine data-testid="reports-section-view-RiErrorWarningLine-2" id="reports-section-view-RiErrorWarningLine-2" className="h-4 w-4" />
          <AlertTitle data-testid="reports-section-view-AlertTitle-2" id="reports-section-view-AlertTitle-2" className="reports-section-view-AlertTitle-2">รายงานบางส่วนโหลดไม่สำเร็จ</AlertTitle>
          <AlertDescription data-testid="reports-section-view-AlertDescription-2" id="reports-section-view-AlertDescription-2" className="reports-section-view-AlertDescription-2">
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

      <ReportsSubNav section={section} active={view} />

      {!loading && base.summary ? (
        <RangeSummaryBanner
          summary={base.summary}
          range={apiScope}
          id={`reports-${section}-summary-banner`}
        />
      ) : null}

      {loading && !reports ? (
        <SectionSkeleton />
      ) : (
        <ReportsPanel
          tab={section}
          view={view}
          base={base}
          extras={extrasForPanels}
          states={statesForPanels}
          salesHeatmap={salesHeatmapForPanels}
        />
      )}
    </div>
  );
}