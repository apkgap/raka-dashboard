"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiCalendarLine,
  RiCloseLine,
  RiEqualizerLine,
  RiErrorWarningLine,
  RiLoader4Line,
  RiRefreshLine,
  RiSearchLine,
} from "@remixicon/react";

import { getDimensions } from "@/lib/api/dimensions";
import { getOrders, orderStatusValues } from "@/lib/api/orders";
import { isRangeInvalid, resolveRange } from "@/lib/date-range";
import { daysAgo, formatCount, formatShortDate, formatTHB, toDateInput } from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type {
  Dimensions,
  OrderListResponse,
  OrderStatus,
  OrderSummary,
} from "@/types/api";
import { type RangePreset, rangePresetLabels } from "@/components/dashboard/date-range-filter";
import { FilterSelect } from "@/components/dashboard/filter-select";
import { OverallGradeBadge } from "@/components/dashboard/grade-badges";
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { orderStatusLabels, OrderStatusBadge, PaymentStatusBadge } from "@/components/dashboard/order-status";
import { Pagination } from "@/components/dashboard/pagination";
import { SearchInput } from "@/components/dashboard/search-input";
import { PageHeader } from "@/components/layout/page-header";
import { OrderStatsPanel } from "@/components/stats/order-stats";
import { StatsPanel } from "@/components/stats/stats-panel";
import { DatePicker } from "@/components/ui/date-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EntitySheet } from "@/components/ui/entity-sheet";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  SortableHead,
  nextSortState,
  type SortDir,
} from "@/components/ui/sortable-head";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const READ_ROLES = ["owner", "admin", "manager", "viewer"];
const DEFAULT_LIMIT = 25;

function toError(error: unknown, fallback: string): Error {
  return error instanceof Error ? error : new Error(fallback);
}

export function OrdersScreen({ scope }: { scope: "range" | "all" }) {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && READ_ROLES.includes(role);
  const canSeeMargin = useCanSeeMargin();

  const [dimensions, setDimensions] = useState<Dimensions | null>(null);

  const [query, setQuery] = useState("");
  const [priceGrade, setPriceGrade] = useState("");
  const [talkGrade, setTalkGrade] = useState("");
  const [urgencyGrade, setUrgencyGrade] = useState("");
  const [channel, setChannel] = useState("");
  const [source, setSource] = useState("");
  const [status, setStatus] = useState<OrderStatus | "">("");
  const [datePopoverOpen, setDatePopoverOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const openMoreFilters = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileFiltersOpen(true);
    } else {
      setFiltersOpen((prev) => !prev);
    }
  };

  // "ออเดอร์รวม" is the whole ledger: the same table, no date window, so a
  // search can reach an order older than the last 30 days.
  const [preset, setPreset] = useState<RangePreset>(scope === "all" ? "all" : "30d");
  const [customFrom, setCustomFrom] = useState(scope === "all" ? "" : toDateInput(daysAgo(29)));
  const [customTo, setCustomTo] = useState(scope === "all" ? "" : toDateInput(new Date()));

  const [applied, setApplied] = useState(() => ({
    query: "",
    priceGrade: "",
    talkGrade: "",
    urgencyGrade: "",
    channel: "",
    source: "",
    status: "" as OrderStatus | "",
    preset: (scope === "all" ? "all" : "30d") as RangePreset,
    customFrom: scope === "all" ? "" : toDateInput(daysAgo(29)),
    customTo: scope === "all" ? "" : toDateInput(new Date()),
  }));

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromParam = params.get("from");
    const toParam = params.get("to");
    const channelParam = params.get("channel");
    const priceGradeParam = params.get("price_grade");
    const talkGradeParam = params.get("talk_grade");
    const queryParam = params.get("query");
    const isoRe = /^\d{4}-\d{2}-\d{2}$/;
    let changed = false;

    if (
      scope === "range" &&
      fromParam &&
      toParam &&
      isoRe.test(fromParam) &&
      isoRe.test(toParam)
    ) {
      setPreset("custom");
      setCustomFrom(fromParam);
      setCustomTo(toParam);
      changed = true;
    }
    if (channelParam) {
      setChannel(channelParam);
      changed = true;
    }
    if (priceGradeParam) {
      setPriceGrade(priceGradeParam);
      changed = true;
    }
    if (talkGradeParam) {
      setTalkGrade(talkGradeParam);
      changed = true;
    }
    if (queryParam) {
      setQuery(queryParam);
      changed = true;
    }
    if (changed) {
      setApplied((prev) => ({
        ...prev,
        ...(scope === "range" &&
        fromParam &&
        toParam &&
        isoRe.test(fromParam) &&
        isoRe.test(toParam)
          ? { preset: "custom" as RangePreset, customFrom: fromParam, customTo: toParam }
          : {}),
        ...(channelParam ? { channel: channelParam } : {}),
        ...(priceGradeParam ? { priceGrade: priceGradeParam } : {}),
        ...(talkGradeParam ? { talkGrade: talkGradeParam } : {}),
        ...(queryParam ? { query: queryParam } : {}),
      }));
      setPage(1);
    }
  }, [scope]);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [sort, setSort] = useState<
    | "order_no"
    | "date"
    | "customer"
    | "overall_grade"
    | "price_grade"
    | "talk_grade"
    | "urgency_grade"
    | "qty"
    | "revenue"
    | "profit"
    | "status"
  >("date");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  function handleSort(column: typeof sort, defaultDir: SortDir) {
    const next = nextSortState(sort, sortDir, column, defaultDir);
    setSort(next.sort);
    setSortDir(next.dir);
    setPage(1);
  }
  const [data, setData] = useState<OrderListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedOrder, setSelectedOrder] = useState<OrderSummary | null>(null);

  const allDateInvalid =
    scope === "all" && Boolean(customFrom && customTo && customFrom > customTo);
  const customInvalid =
    scope === "all"
      ? allDateInvalid
      : isRangeInvalid(preset, customFrom, customTo);
  const appliedCustomInvalid =
    scope === "all"
      ? Boolean(applied.customFrom && applied.customTo && applied.customFrom > applied.customTo)
      : isRangeInvalid(applied.preset, applied.customFrom, applied.customTo);

  const range = useMemo(() => {
    if (appliedCustomInvalid) {
      return null;
    }
    if (scope === "all") {
      return { from: applied.customFrom, to: applied.customTo };
    }
    return resolveRange(applied.preset, applied.customFrom, applied.customTo);
  }, [applied.customFrom, applied.customTo, applied.preset, appliedCustomInvalid, scope]);

  const filterDirty =
    query.trim() !== applied.query.trim() ||
    priceGrade !== applied.priceGrade ||
    talkGrade !== applied.talkGrade ||
    urgencyGrade !== applied.urgencyGrade ||
    channel !== applied.channel ||
    source !== applied.source ||
    status !== applied.status ||
    (scope === "all"
      ? customFrom !== applied.customFrom || customTo !== applied.customTo
      : preset !== applied.preset ||
        (preset === "custom" &&
          (customFrom !== applied.customFrom || customTo !== applied.customTo)));

  function applyFilters() {
    if (customInvalid) return;
    setApplied({
      query,
      priceGrade,
      talkGrade,
      urgencyGrade,
      channel,
      source,
      status,
      preset,
      customFrom,
      customTo,
    });
    setPage(1);
  }

  useEffect(() => {
    if (!allowed) {
      return;
    }

    const controller = new AbortController();

    getDimensions(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setDimensions(result);
        }
      })
      .catch(() => undefined);

    return () => controller.abort();
  }, [allowed, reloadKey]);

  useEffect(() => {
    if (!allowed) {
      return;
    }

    if (!range) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getOrders(
      {
        query: applied.query,
        from: !range.from ? undefined : range.from,
        to: !range.to ? undefined : range.to,
        price_grade: applied.priceGrade,
        talk_grade: applied.talkGrade,
        urgency_grade: applied.urgencyGrade,
        channel: applied.channel,
        source: applied.source,
        status: applied.status,
        sort,
        dir: sortDir,
        page,
        limit,
      },
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) {
          return;
        }

        const lastPage = Math.max(1, Math.ceil(result.total / result.limit));
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }

        setData(result);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setData(null);
        setError(toError(err, "ไม่สามารถโหลดรายการออเดอร์ได้"));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    allowed,
    applied,
    scope,
    limit,
    page,
    range,
    reloadKey,
    sort,
    sortDir,
  ]);

  if (!allowed) {
    return (
      <div id="orders-div-1" data-testid="orders-div-1" className="space-y-4">
        <PageHeader
          title="ออเดอร์"
          description="รายการออเดอร์ทั้งหมดสำหรับ owner, admin, manager และ viewer"
        />
        <NoAccess
          title="ไม่มีสิทธิ์ดูรายการออเดอร์"
          description="รายการออเดอร์พร้อมต้นทุนและกำไรเปิดให้ owner, admin, manager และ viewer"
        />
      </div>
    );
  }

  const items = data?.items ?? [];
  const columnCount = canSeeMargin ? 9 : 8;
  const total = data?.total ?? 0;

  function resetPage() {
    setPage(1);
  }

  const activeFilterCount = [
    applied.query.trim(),
    applied.status,
    applied.priceGrade,
    applied.talkGrade,
    applied.urgencyGrade,
    applied.channel,
    applied.source,
    ...(scope === "all"
      ? [applied.customFrom, applied.customTo]
      : []),
  ].filter(Boolean).length;

  function resetAllFilters() {
    setQuery("");
    setStatus("");
    setPriceGrade("");
    setTalkGrade("");
    setUrgencyGrade("");
    setChannel("");
    setSource("");
    if (scope === "all") {
      setPreset("all");
      setCustomFrom("");
      setCustomTo("");
      setApplied({
        query: "",
        status: "",
        priceGrade: "",
        talkGrade: "",
        urgencyGrade: "",
        channel: "",
        source: "",
        preset: "all",
        customFrom: "",
        customTo: "",
      });
    } else {
      setPreset("30d");
      const f = toDateInput(daysAgo(29));
      const t = toDateInput(new Date());
      setCustomFrom(f);
      setCustomTo(t);
      setApplied({
        query: "",
        status: "",
        priceGrade: "",
        talkGrade: "",
        urgencyGrade: "",
        channel: "",
        source: "",
        preset: "30d",
        customFrom: f,
        customTo: t,
      });
    }
    resetPage();
  }

  return (
    <div id="orders-div-2" data-testid="orders-div-2" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {scope === "all" ? "ออเดอร์รวม" : "ออเดอร์"}
          </h1>
          {data ? (
            <span className="inline-flex items-center rounded-md border border-border bg-card px-2.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {formatCount(total)} ออเดอร์
            </span>
          ) : null}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setReloadKey((value) => value + 1)}
          disabled={loading}
          className="h-9 gap-1.5"
        >
          <RiRefreshLine
            className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"}
          />
          รีเฟรช
        </Button>
      </div>

      <form
        id="orders-compact-filter"
        data-testid="orders-compact-filter"
        onSubmit={(event) => {
          event.preventDefault();
          applyFilters();
        }}
        className="space-y-3 rounded-xl border border-border bg-card p-3 sm:p-4"
      >
        <div
          id="orders-div-4"
          data-testid="orders-div-4"
          className="flex flex-col gap-2 lg:flex-row lg:items-center"
        >
          <div className="min-w-0 flex-1">
            <SearchInput
              value={query}
              onChange={(value) => {
                setQuery(value);
                resetPage();
              }}
              placeholder="ค้นหาเลขออเดอร์ ชื่อแชท หรือชื่อลูกค้า"
            />
          </div>

          <Popover open={datePopoverOpen} onOpenChange={setDatePopoverOpen}>
            <PopoverTrigger asChild>
              <button
                id="orders-date-range-trigger"
                data-testid="orders-date-range-trigger"
                type="button"
                className="flex h-11 w-full shrink-0 items-center justify-between gap-3 rounded-md border border-border bg-background px-3.5 text-sm text-foreground transition-colors hover:border-ring/60 hover:bg-accent/50 lg:w-[270px]"
              >
                <span className="flex min-w-0 items-center gap-2 truncate tabular-nums">
                  <RiCalendarLine className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="truncate">
                    {(() => {
                      const f =
                        scope === "all"
                          ? customFrom
                          : preset === "custom"
                            ? customFrom
                            : (resolveRange(preset, customFrom, customTo).from || "");
                      const t =
                        scope === "all"
                          ? customTo
                          : preset === "custom"
                            ? customTo
                            : (resolveRange(preset, customFrom, customTo).to || "");
                      const fmt = (iso: string) => {
                        const d = new Date(`${iso}T00:00:00`);
                        if (Number.isNaN(d.getTime())) return iso;
                        return `${d.getDate()} ${d.toLocaleString("th-TH", { month: "short" })} ${d.getFullYear() + 543}`;
                      };
                      if (f && t) return `${fmt(f)} – ${fmt(t)}`;
                      if (f) return `ตั้งแต่ ${fmt(f)}`;
                      if (t) return `ถึง ${fmt(t)}`;
                      return "ตลอดกาล (ทั้งหมด)";
                    })()}
                  </span>
                </span>
                <RiArrowDownSLine className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[320px] space-y-3 p-3.5 sm:w-[340px]">
              <div className="flex flex-wrap gap-1.5">
                {(["7d", "30d", "month", "year", "all"] as RangePreset[]).map((p) => {
                  const active = scope === "all"
                    ? p === "all" && !customFrom && !customTo
                    : preset === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        if (scope === "all") {
                          if (p === "all") {
                            setCustomFrom("");
                            setCustomTo("");
                          } else {
                            const r = resolveRange(p, "", "");
                            setCustomFrom(r.from);
                            setCustomTo(r.to);
                          }
                        } else {
                          setPreset(p);
                          if (p !== "all") {
                            const r = resolveRange(p, "", "");
                            setCustomFrom(r.from);
                            setCustomTo(r.to);
                          }
                        }
                        resetPage();
                      }}
                      className={
                        active
                          ? "rounded-md border border-primary bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
                          : "rounded-md border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                      }
                    >
                      {rangePresetLabels[p]}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-2 border-t border-border/60 pt-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <span className="text-[11px] text-muted-foreground">ตั้งแต่วันที่</span>
                  <DatePicker
                    id="orders-all-date-from"
                    data-testid="orders-all-date-from"
                    aria-label="ตั้งแต่วันที่"
                    placeholder="เริ่มต้น"
                    clearable
                    className="h-9 border-border bg-background text-xs"
                    value={customFrom}
                    maxDate={
                      customTo && customTo < toDateInput(new Date())
                        ? customTo
                        : toDateInput(new Date())
                    }
                    onChange={(value) => {
                      if (scope !== "all") setPreset("custom");
                      setCustomFrom(value);
                      resetPage();
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] text-muted-foreground">ถึงวันที่</span>
                  <DatePicker
                    id="orders-all-date-to"
                    data-testid="orders-all-date-to"
                    aria-label="ถึงวันที่"
                    placeholder="สิ้นสุด"
                    clearable
                    className="h-9 border-border bg-background text-xs"
                    value={customTo}
                    minDate={customFrom || undefined}
                    maxDate={toDateInput(new Date())}
                    onChange={(value) => {
                      if (scope !== "all") setPreset("custom");
                      setCustomTo(value);
                      resetPage();
                    }}
                  />
                </div>
              </div>

              <div className="flex justify-end border-t border-border/60 pt-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setDatePopoverOpen(false)}
                  className="h-8 px-4 text-xs"
                >
                  ตกลง
                </Button>
              </div>
            </PopoverContent>
          </Popover>

          <div className="hidden lg:block">
          <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
            <PopoverTrigger asChild>
              <button
                id="orders-filters-toggle"
                data-testid="orders-filters-toggle"
                type="button"
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-md border border-border bg-background px-3.5 text-sm font-medium text-foreground transition-colors hover:border-ring/60 hover:bg-accent/50"
              >
                <RiEqualizerLine className="h-4 w-4 text-muted-foreground" aria-hidden />
                <span>ตัวกรองเพิ่มเติม</span>
                {activeFilterCount > 0 ? (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold tabular-nums text-primary-foreground">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[330px] space-y-4 p-4 sm:w-[440px]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">ตัวกรองเพิ่มเติม</h3>
                <button
                  type="button"
                  aria-label="ปิดตัวกรอง"
                  onClick={() => setFiltersOpen(false)}
                  className="rounded-md p-1 text-muted-foreground transition hover:bg-accent hover:text-foreground"
                >
                  <RiCloseLine className="h-4 w-4" aria-hidden />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-1">
                  <span className="text-xs text-muted-foreground">สถานะ</span>
                  <FilterSelect
                    className="h-9 w-full sm:w-full sm:min-w-0"
                    value={status}
                    onChange={(value) => {
                      setStatus(value as OrderStatus | "");
                      resetPage();
                    }}
                    placeholder="ทั้งหมด"
                    options={orderStatusValues.map((value) => ({
                      value,
                      label: orderStatusLabels[value] ?? value,
                    }))}
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="text-xs text-muted-foreground">ช่องทางส่ง</span>
                  <FilterSelect
                    className="h-9 w-full sm:w-full sm:min-w-0"
                    value={channel}
                    onChange={(value) => {
                      setChannel(value);
                      resetPage();
                    }}
                    placeholder="ทั้งหมด"
                    disabled={!dimensions}
                    options={(dimensions?.delivery_channels ?? []).map((option) => ({
                      value: option.code,
                      label: option.label_th,
                    }))}
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="text-xs text-muted-foreground">เกรดราคา</span>
                  <FilterSelect
                    className="h-9 w-full sm:w-full sm:min-w-0"
                    value={priceGrade}
                    onChange={(value) => {
                      setPriceGrade(value);
                      resetPage();
                    }}
                    placeholder="ทั้งหมด"
                    disabled={!dimensions}
                    options={(dimensions?.price_grades ?? []).map((grade) => ({
                      value: grade.code,
                      label: `${grade.code} - ${grade.label_th}`,
                    }))}
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="text-xs text-muted-foreground">เกรดการคุย</span>
                  <FilterSelect
                    className="h-9 w-full sm:w-full sm:min-w-0"
                    value={talkGrade}
                    onChange={(value) => {
                      setTalkGrade(value);
                      resetPage();
                    }}
                    placeholder="ทั้งหมด"
                    disabled={!dimensions}
                    options={(dimensions?.talk_grades ?? []).map((grade) => ({
                      value: grade.code,
                      label: `${grade.code} - ${grade.label_th}`,
                    }))}
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="text-xs text-muted-foreground">เกรดความเร่งด่วน</span>
                  <FilterSelect
                    className="h-9 w-full sm:w-full sm:min-w-0"
                    value={urgencyGrade}
                    onChange={(value) => {
                      setUrgencyGrade(value);
                      resetPage();
                    }}
                    placeholder="ทั้งหมด"
                    disabled={!dimensions}
                    options={(dimensions?.urgency_grades ?? []).map((grade) => ({
                      value: grade.code,
                      label: `${grade.code} - ${grade.label_th}`,
                    }))}
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="text-xs text-muted-foreground">แหล่งที่มา</span>
                  <FilterSelect
                    className="h-9 w-full sm:w-full sm:min-w-0"
                    value={source}
                    onChange={(value) => {
                      setSource(value);
                      resetPage();
                    }}
                    placeholder="ทั้งหมด"
                    disabled={!dimensions}
                    options={(dimensions?.sales_sources ?? []).map((option) => ({
                      value: option.code,
                      label: option.label_th,
                    }))}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                <button
                  id="orders-reset-filters"
                  type="button"
                  onClick={() => {
                    resetAllFilters();
                    setFiltersOpen(false);
                  }}
                  className="text-xs font-medium text-[#8B3A35] transition hover:underline dark:text-[#EED1D1]"
                >
                  ล้างค่า
                </button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    applyFilters();
                    setFiltersOpen(false);
                  }}
                  className="h-9 px-5 text-xs font-medium"
                >
                  ใช้ตัวกรอง
                </Button>
              </div>
            </PopoverContent>
          </Popover>
          </div>

          <button
            id="orders-filters-toggle-mobile"
            data-testid="orders-filters-toggle-mobile"
            type="button"
            onClick={openMoreFilters}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-md border border-border bg-background px-3.5 text-sm font-medium text-foreground transition-colors hover:border-ring/60 hover:bg-accent/50 lg:hidden"
          >
            <RiEqualizerLine className="h-4 w-4 text-muted-foreground" aria-hidden />
            <span>ตัวกรองเพิ่มเติม</span>
            {activeFilterCount > 0 ? (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold tabular-nums text-primary-foreground">
                {activeFilterCount}
              </span>
            ) : null}
          </button>

          {mobileFiltersOpen ? (
            <div
              id="orders-mobile-filters-overlay"
              data-testid="orders-mobile-filters-overlay"
              role="dialog"
              aria-modal="true"
              aria-label="ตัวกรองเพิ่มเติม"
              onClick={() => setMobileFiltersOpen(false)}
              className="fixed inset-0 z-[75] flex items-end justify-center bg-[#121A14]/45 p-0 backdrop-blur-sm sm:items-center sm:p-4 dark:bg-black/65 lg:hidden"
            >
              <div
                onClick={(event) => event.stopPropagation()}
                className="w-full max-w-md space-y-4 rounded-t-2xl border border-border bg-popover p-4 text-popover-foreground shadow-xl sm:rounded-2xl sm:p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-foreground">ตัวกรองเพิ่มเติม</h3>
                  <button
                    type="button"
                    aria-label="ปิดตัวกรอง"
                    onClick={() => setMobileFiltersOpen(false)}
                    className="rounded-md p-1.5 text-muted-foreground transition hover:bg-accent hover:text-foreground"
                  >
                    <RiCloseLine className="h-4 w-4" aria-hidden />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="min-w-0 space-y-1">
                    <span className="text-xs text-muted-foreground">สถานะ</span>
                    <FilterSelect
                      className="h-10 w-full sm:w-full sm:min-w-0"
                      value={status}
                      onChange={(value) => {
                        setStatus(value as OrderStatus | "");
                        resetPage();
                      }}
                      placeholder="ทั้งหมด"
                      options={orderStatusValues.map((value) => ({
                        value,
                        label: orderStatusLabels[value] ?? value,
                      }))}
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <span className="text-xs text-muted-foreground">ช่องทางส่ง</span>
                    <FilterSelect
                      className="h-10 w-full sm:w-full sm:min-w-0"
                      value={channel}
                      onChange={(value) => {
                        setChannel(value);
                        resetPage();
                      }}
                      placeholder="ทั้งหมด"
                      disabled={!dimensions}
                      options={(dimensions?.delivery_channels ?? []).map((option) => ({
                        value: option.code,
                        label: option.label_th,
                      }))}
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <span className="text-xs text-muted-foreground">เกรดราคา</span>
                    <FilterSelect
                      className="h-10 w-full sm:w-full sm:min-w-0"
                      value={priceGrade}
                      onChange={(value) => {
                        setPriceGrade(value);
                        resetPage();
                      }}
                      placeholder="ทั้งหมด"
                      disabled={!dimensions}
                      options={(dimensions?.price_grades ?? []).map((grade) => ({
                        value: grade.code,
                        label: `${grade.code} - ${grade.label_th}`,
                      }))}
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <span className="text-xs text-muted-foreground">เกรดการคุย</span>
                    <FilterSelect
                      className="h-10 w-full sm:w-full sm:min-w-0"
                      value={talkGrade}
                      onChange={(value) => {
                        setTalkGrade(value);
                        resetPage();
                      }}
                      placeholder="ทั้งหมด"
                      disabled={!dimensions}
                      options={(dimensions?.talk_grades ?? []).map((grade) => ({
                        value: grade.code,
                        label: `${grade.code} - ${grade.label_th}`,
                      }))}
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <span className="text-xs text-muted-foreground">เกรดความเร่งด่วน</span>
                    <FilterSelect
                      className="h-10 w-full sm:w-full sm:min-w-0"
                      value={urgencyGrade}
                      onChange={(value) => {
                        setUrgencyGrade(value);
                        resetPage();
                      }}
                      placeholder="ทั้งหมด"
                      disabled={!dimensions}
                      options={(dimensions?.urgency_grades ?? []).map((grade) => ({
                        value: grade.code,
                        label: `${grade.code} - ${grade.label_th}`,
                      }))}
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <span className="text-xs text-muted-foreground">แหล่งที่มา</span>
                    <FilterSelect
                      className="h-10 w-full sm:w-full sm:min-w-0"
                      value={source}
                      onChange={(value) => {
                        setSource(value);
                        resetPage();
                      }}
                      placeholder="ทั้งหมด"
                      disabled={!dimensions}
                      options={(dimensions?.sales_sources ?? []).map((option) => ({
                        value: option.code,
                        label: option.label_th,
                      }))}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      resetAllFilters();
                      setMobileFiltersOpen(false);
                    }}
                    className="inline-flex h-9 items-center rounded-md border border-[#8B3A35]/40 bg-[#FBF2F1] px-3 text-xs font-medium text-[#8B3A35] transition hover:bg-[#F3DDD9] dark:border-[#783B3B] dark:bg-[#341C1C] dark:text-[#EED1D1]"
                  >
                    ล้างค่า
                  </button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      applyFilters();
                      setMobileFiltersOpen(false);
                    }}
                    className="h-10 px-6 text-sm font-medium"
                  >
                    ใช้ตัวกรอง
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          <Button
            id="dashboard-filter-card-apply"
            data-testid="dashboard-filter-card-apply"
            type="submit"
            disabled={loading}
            className="h-11 shrink-0 gap-2 rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            {loading ? (
              <RiLoader4Line className="h-4 w-4 animate-spin" />
            ) : (
              <RiSearchLine className="h-4 w-4" />
            )}
            {loading ? "กำลังค้นหา..." : "ค้นหา"}
          </Button>
        </div>

        {/* Active filter chips bar directly under search */}
        {(() => {
          const chips: { key: string; label: string; onClear: () => void }[] = [];
          if (status) {
            chips.push({
              key: "status",
              label: `สถานะ: ${orderStatusLabels[status] ?? status}`,
              onClear: () => {
                setStatus("");
                setApplied((prev) => ({ ...prev, status: "" }));
                resetPage();
              },
            });
          }
          if (priceGrade) {
            chips.push({
              key: "price",
              label: `เกรดราคา: ${priceGrade}`,
              onClear: () => {
                setPriceGrade("");
                setApplied((prev) => ({ ...prev, priceGrade: "" }));
                resetPage();
              },
            });
          }
          if (talkGrade) {
            chips.push({
              key: "talk",
              label: `เกรดการคุย: ${talkGrade}`,
              onClear: () => {
                setTalkGrade("");
                setApplied((prev) => ({ ...prev, talkGrade: "" }));
                resetPage();
              },
            });
          }
          if (urgencyGrade) {
            chips.push({
              key: "urgency",
              label: `เกรดความเร่งด่วน: ${urgencyGrade}`,
              onClear: () => {
                setUrgencyGrade("");
                setApplied((prev) => ({ ...prev, urgencyGrade: "" }));
                resetPage();
              },
            });
          }
          if (channel) {
            const label =
              dimensions?.delivery_channels.find((c) => c.code === channel)?.label_th ?? channel;
            chips.push({
              key: "channel",
              label: `ช่องทางส่ง: ${label}`,
              onClear: () => {
                setChannel("");
                setApplied((prev) => ({ ...prev, channel: "" }));
                resetPage();
              },
            });
          }
          if (source) {
            const label =
              dimensions?.sales_sources.find((s) => s.code === source)?.label_th ?? source;
            chips.push({
              key: "source",
              label: `แหล่งที่มา: ${label}`,
              onClear: () => {
                setSource("");
                setApplied((prev) => ({ ...prev, source: "" }));
                resetPage();
              },
            });
          }
          if (chips.length === 0 && !(filterDirty && !loading)) return null;
          return (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {chips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onClear}
                  className="inline-flex items-center gap-1 rounded-md border border-[#1F3123]/20 bg-[#DCE8DF] px-2.5 py-1 text-xs font-medium text-[#1F3123] transition hover:bg-[#CEE0D2] dark:border-[#3A5243] dark:bg-[#223027] dark:text-[#DCE8DF] dark:hover:bg-[#2B3D31]"
                >
                  <span>{chip.label}</span>
                  <RiCloseLine className="h-3.5 w-3.5" aria-hidden />
                </button>
              ))}
              {filterDirty && !loading ? (
                <span className="text-xs text-[#8C6D37] dark:text-[#C9A461]">
                  กด &ldquo;ค้นหา&rdquo; เพื่ออัปเดตผลลัพธ์
                </span>
              ) : null}
              {chips.length > 0 ? (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="ml-auto inline-flex h-7 items-center rounded-md border border-[#8B3A35]/40 bg-[#FBF2F1] px-2.5 text-xs font-medium text-[#8B3A35] transition hover:bg-[#F3DDD9] dark:border-[#783B3B] dark:bg-[#341C1C] dark:text-[#EED1D1] dark:hover:bg-[#422323]"
                >
                  ล้างทั้งหมด
                </button>
              ) : null}
            </div>
          );
        })()}
      </form>

      {customInvalid && (
        <Alert data-testid="orders-orders-screen-Alert-1" id="orders-orders-screen-Alert-1" className="orders-orders-screen-Alert-1" variant="warning">
          <RiErrorWarningLine data-testid="orders-orders-screen-RiErrorWarningLine-1" id="orders-orders-screen-RiErrorWarningLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="orders-orders-screen-AlertTitle-1" id="orders-orders-screen-AlertTitle-1" className="orders-orders-screen-AlertTitle-1">ช่วงวันที่ไม่ถูกต้อง</AlertTitle>
          <AlertDescription data-testid="orders-orders-screen-AlertDescription-1" id="orders-orders-screen-AlertDescription-1" className="orders-orders-screen-AlertDescription-1">
            กรุณาเลือกวันที่เริ่มต้นและสิ้นสุดให้ถูกต้อง
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <LoadError
          error={error}
          notReadyPath="/api/v1/orders"
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      )}

      <StatsPanel
        title="สถิติออเดอร์"
        description="ออเดอร์และรายได้รายเดือน ช่วงเวลาที่ขายดี และเส้นทางจากรายได้ถึงกำไร — โหลดเมื่อกดแสดงสถิติ"
      >
        <OrderStatsPanel
          range={{
            from: range?.from || undefined,
            to: range?.to || undefined,
          }}
          showFinancialBars={scope !== "all" || Boolean(range?.from && range?.to)}
        />
      </StatsPanel>

      <Card data-testid="orders-orders-screen-Card-2" id="orders-orders-screen-Card-2" className="orders-orders-screen-Card-2">
        <CardHeader data-testid="orders-orders-screen-CardHeader-2" id="orders-orders-screen-CardHeader-2" className="orders-orders-screen-CardHeader-2">
          <CardTitle data-testid="orders-orders-screen-CardTitle-2" id="orders-orders-screen-CardTitle-2" className="orders-orders-screen-CardTitle-2">รายการออเดอร์</CardTitle>
          <CardDescription data-testid="orders-orders-screen-CardDescription-2" id="orders-orders-screen-CardDescription-2" className="orders-orders-screen-CardDescription-2">
            แสดงชื่อลูกค้าและชื่อแชทแยกกัน เพื่อให้ตรงกับสมุดงานเดิม
          </CardDescription>
        </CardHeader>
        <CardContent data-testid="orders-orders-screen-CardContent-2" id="orders-orders-screen-CardContent-2" className="space-y-4">
          {/* Mobile & Tablet cards (tap to open popup) */}
          <div id="orders-mobile-list" data-testid="orders-mobile-list" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:hidden">
            {loading &&
              Array.from({ length: 6 }).map((_, index) => (
                <Skeleton
                  id={`orders-mobile-skel-${index}`}
                  data-testid="orders-mobile-skel"
                  key={`m-skel-${index}`}
                  className="h-16 w-full rounded-xl"
                />
              ))}

            {!loading && !error && items.length === 0 && (
              <p id="orders-mobile-empty" data-testid="orders-mobile-empty" className="py-10 text-center text-sm text-muted-foreground sm:col-span-2">
                ไม่พบออเดอร์ที่ตรงกับเงื่อนไข
              </p>
            )}

            {!loading && items.map((order) => (
              <button
                id={`orders-card-toggle-${order.id}`}
                data-testid="orders-card-toggle"
                key={order.id}
                type="button"
                onClick={() => setSelectedOrder(order)}
                className="flex w-full min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl border border-border bg-muted/40 p-3 text-left shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-border dark:bg-card"
              >
                <div id={`orders-card-main-${order.id}`} data-testid="orders-card-main" className="min-w-0 flex-1 space-y-1">
                  <div id={`orders-card-top-${order.id}`} data-testid="orders-card-top" className="flex items-center justify-between gap-2">
                    <span id={`orders-card-no-${order.id}`} data-testid="orders-card-no" className="truncate text-sm font-medium text-foreground">
                      {order.order_no}
                    </span>
                    <span id={`orders-card-rev-${order.id}`} data-testid="orders-card-rev" className="shrink-0 whitespace-nowrap text-xs font-semibold tabular-nums text-foreground">
                      {formatTHB(order.revenue_satang)}
                    </span>
                  </div>
                  <p id={`orders-card-meta-${order.id}`} data-testid="orders-card-meta" className="truncate text-xs text-muted-foreground">
                    {formatShortDate(order.sale_day)} · {order.customer_name}
                  </p>
                </div>
                <RiArrowRightSLine
                  id={`orders-card-chevron-${order.id}`}
                  data-testid="orders-card-chevron"
                  className="h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>

          <EntitySheet
            open={selectedOrder !== null}
            onOpenChange={(open) => {
              if (!open) setSelectedOrder(null);
            }}
            title={selectedOrder?.order_no ?? "รายละเอียดออเดอร์"}
            description={
              selectedOrder
                ? `${formatShortDate(selectedOrder.sale_day)} · ${selectedOrder.customer_name}`
                : undefined
            }
            size="md"
            desktopCentered
            footer={{
              cancelLabel: "ปิด",
              secondary: selectedOrder ? (
                <Button
                  id="orders-sheet-open-btn"
                  data-testid="orders-sheet-open-btn"
                  asChild
                  className="w-full sm:w-auto"
                >
                  <Link
                    id="orders-sheet-open-link"
                    data-testid="orders-sheet-open-link"
                    href={`/orders/${selectedOrder.order_no}`}
                  >
                    เปิดดูออเดอร์
                  </Link>
                </Button>
              ) : undefined,
            }}
          >
            {selectedOrder && (
              <div id="orders-sheet-body" data-testid="orders-sheet-body" className="space-y-4">
                <div id="orders-sheet-badges" data-testid="orders-sheet-badges" className="flex flex-wrap items-center gap-2">
                  <OrderStatusBadge status={selectedOrder.status} />
                  <PaymentStatusBadge status={selectedOrder.payment_status} />
                  <OverallGradeBadge
                    id="orders-sheet-overall-grade"
                    grade={selectedOrder.overall_grade}
                    score={selectedOrder.overall_score}
                    note={selectedOrder.overall_note}
                    priceCode={selectedOrder.price_grade_code}
                    talkCode={selectedOrder.talk_grade_code}
                    urgencyCode={selectedOrder.urgency_grade_code}
                  />
                </div>

                <div id="orders-sheet-grid" data-testid="orders-sheet-grid" className="grid grid-cols-2 gap-3 rounded-xl border border-border/80 bg-muted/30 p-3 text-xs dark:border-border dark:bg-card">
                  <div id="orders-sheet-cust" data-testid="orders-sheet-cust" className="col-span-2 min-w-0 break-words">
                    <span id="orders-sheet-cust-lbl" data-testid="orders-sheet-cust-lbl" className="block text-muted-foreground">ลูกค้า / แชท</span>
                    <Link
                      id="orders-sheet-cust-link"
                      data-testid="orders-sheet-cust-link"
                      href={`/customers/${selectedOrder.customer_slug}`}
                      className="break-words font-medium text-foreground underline-offset-4 hover:underline"
                    >
                      {selectedOrder.customer_name}
                    </Link>
                    {selectedOrder.chat_name ? (
                      <span id="orders-sheet-chat" data-testid="orders-sheet-chat" className="ml-1.5 inline-block max-w-full break-words text-muted-foreground">
                        ({selectedOrder.chat_name})
                      </span>
                    ) : null}
                  </div>
                  <div className="orders-sheet-channel" id="orders-sheet-channel" data-testid="orders-sheet-channel">
                    <span id="orders-sheet-channel-lbl" data-testid="orders-sheet-channel-lbl" className="block text-muted-foreground">ช่องทางส่ง</span>
                    <span id="orders-sheet-channel-val" data-testid="orders-sheet-channel-val" className="font-medium text-foreground">
                      {selectedOrder.delivery_channel_label ?? "-"}
                    </span>
                  </div>
                  <div className="orders-sheet-qty" id="orders-sheet-qty" data-testid="orders-sheet-qty">
                    <span id="orders-sheet-qty-lbl" data-testid="orders-sheet-qty-lbl" className="block text-muted-foreground">จำนวน</span>
                    <span id="orders-sheet-qty-val" data-testid="orders-sheet-qty-val" className="font-medium tabular-nums text-foreground">
                      {formatCount(selectedOrder.qty_total)} ชิ้น
                    </span>
                  </div>
                  <div className="orders-sheet-rev" id="orders-sheet-rev" data-testid="orders-sheet-rev">
                    <span id="orders-sheet-rev-lbl" data-testid="orders-sheet-rev-lbl" className="block text-muted-foreground">รายได้</span>
                    <span id="orders-sheet-rev-val" data-testid="orders-sheet-rev-val" className="text-sm font-semibold tabular-nums text-foreground">
                      {formatTHB(selectedOrder.revenue_satang)}
                    </span>
                  </div>
                  {canSeeMargin ? (
                    <div className="orders-sheet-profit" id="orders-sheet-profit" data-testid="orders-sheet-profit">
                      <span id="orders-sheet-profit-lbl" data-testid="orders-sheet-profit-lbl" className="block text-muted-foreground">กำไร</span>
                      <span id="orders-sheet-profit-val" data-testid="orders-sheet-profit-val" className="text-sm font-semibold tabular-nums text-foreground">
                        {formatTHB(selectedOrder.profit_satang)}
                      </span>
                    </div>
                  ) : null}
                  <div className="orders-sheet-pay" id="orders-sheet-pay" data-testid="orders-sheet-pay">
                    <span id="orders-sheet-pay-lbl" data-testid="orders-sheet-pay-lbl" className="block text-muted-foreground">วิธีชำระ</span>
                    <span id="orders-sheet-pay-val" data-testid="orders-sheet-pay-val" className="font-medium text-foreground">
                      {selectedOrder.payment_method_label ?? "-"}
                    </span>
                  </div>
                  <div className="orders-sheet-src" id="orders-sheet-src" data-testid="orders-sheet-src">
                    <span id="orders-sheet-src-lbl" data-testid="orders-sheet-src-lbl" className="block text-muted-foreground">แหล่งที่มา</span>
                    <span id="orders-sheet-src-val" data-testid="orders-sheet-src-val" className="font-medium text-foreground">
                      {selectedOrder.source_label ?? "-"}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </EntitySheet>

          {/* Desktop table */}
          <div id="orders-desktop-table" data-testid="orders-desktop-table" className="hidden overflow-x-auto lg:block">
          <Table data-testid="orders-orders-screen-Table-1" id="orders-orders-screen-Table-1" className="w-full">
            <TableHeader data-testid="orders-orders-screen-TableHeader-1" id="orders-orders-screen-TableHeader-1" className="orders-orders-screen-TableHeader-1">
              <TableRow data-testid="orders-orders-screen-TableRow-1" id="orders-orders-screen-TableRow-1" className="orders-orders-screen-TableRow-1">
                <SortableHead loading={loading} id="orders-orders-screen-TableHead-1" label="เลขออเดอร์" active={sort === "order_no"} dir={sortDir} onSort={() => handleSort("order_no", "desc")} />
                <SortableHead loading={loading} id="orders-orders-screen-TableHead-2" label="วันที่ขาย" active={sort === "date"} dir={sortDir} onSort={() => handleSort("date", "desc")} className="hidden md:table-cell" />
                <SortableHead loading={loading} id="orders-orders-screen-TableHead-3" label="ลูกค้า / แชท" active={sort === "customer"} dir={sortDir} onSort={() => handleSort("customer", "asc")} />
                <SortableHead loading={loading} id="orders-orders-screen-TableHead-4" label="เกรดรวม" active={sort === "overall_grade"} dir={sortDir} onSort={() => handleSort("overall_grade", "desc")} className="whitespace-nowrap" />
                <TableHead data-testid="orders-orders-screen-TableHead-7" id="orders-orders-screen-TableHead-7" className="hidden whitespace-nowrap 2xl:table-cell">ช่องทางส่ง</TableHead>
                <SortableHead loading={loading} id="orders-orders-screen-TableHead-8" label="จำนวน" align="right" active={sort === "qty"} dir={sortDir} onSort={() => handleSort("qty", "desc")} className="whitespace-nowrap" />
                <SortableHead loading={loading} id="orders-orders-screen-TableHead-9" label="รายได้" align="right" active={sort === "revenue"} dir={sortDir} onSort={() => handleSort("revenue", "desc")} className="whitespace-nowrap" />
                {canSeeMargin ? (
                  <SortableHead loading={loading} id="orders-orders-screen-TableHead-10" label="กำไร" align="right" active={sort === "profit"} dir={sortDir} onSort={() => handleSort("profit", "desc")} className="whitespace-nowrap" />
                ) : null}
                <SortableHead loading={loading} id="orders-orders-screen-TableHead-11" label="สถานะ" active={sort === "status"} dir={sortDir} onSort={() => handleSort("status", "asc")} className="whitespace-nowrap" />
              </TableRow>
            </TableHeader>
            <TableBody data-testid="orders-orders-screen-TableBody-1" id="orders-orders-screen-TableBody-1" className="orders-orders-screen-TableBody-1">
              {loading &&
                Array.from({ length: 6 }).map((_, index) => (
                  <TableRow data-testid="orders-orders-screen-TableRow-2" id={`orders-orders-screen-TableRow-2-${`skeleton-${index}`}`} className="orders-orders-screen-TableRow-2" key={`skeleton-${index}`}>
                    <TableCell data-testid="orders-orders-screen-TableCell-1" id={`orders-orders-screen-TableCell-1-${`skeleton-${index}`}`} className="orders-orders-screen-TableCell-1" colSpan={columnCount}>
                      <Skeleton data-testid="orders-orders-screen-Skeleton-1" id={`orders-orders-screen-Skeleton-1-${`skeleton-${index}`}`} className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))}

              {!loading && !error && items.length === 0 && (
                <TableRow data-testid="orders-orders-screen-TableRow-3" id="orders-orders-screen-TableRow-3" className="orders-orders-screen-TableRow-3">
                  <TableCell data-testid="orders-orders-screen-TableCell-2" id="orders-orders-screen-TableCell-2"
                    colSpan={columnCount}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    ไม่พบออเดอร์ที่ตรงกับเงื่อนไข
                  </TableCell>
                </TableRow>
              )}

              {!loading && items.map((order) => (
                <TableRow data-testid="orders-orders-screen-TableRow-4" id={`orders-orders-screen-TableRow-4-${order.id}`} className="orders-orders-screen-TableRow-4" key={order.id}>
                  <TableCell data-testid="orders-orders-screen-TableCell-3" id={`orders-orders-screen-TableCell-3-${order.id}`} className="whitespace-nowrap font-medium">
                    <Link data-testid="orders-orders-screen-Link-1" id={`orders-orders-screen-Link-1-${order.id}`}
                      href={`/orders/${order.order_no}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {order.order_no}
                    </Link>
                  </TableCell>
                  <TableCell data-testid="orders-orders-screen-TableCell-4" id={`orders-orders-screen-TableCell-4-${order.id}`} className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
                    {formatShortDate(order.sale_day)}
                  </TableCell>
                  <TableCell data-testid="orders-orders-screen-TableCell-5" id={`orders-orders-screen-TableCell-5-${order.id}`} className="max-w-[170px]">
                    <Link data-testid="orders-orders-screen-Link-2" id={`orders-orders-screen-Link-2-${order.id}`}
                      href={`/customers/${order.customer_slug}`}
                      className="block max-w-[160px] truncate font-medium underline-offset-4 hover:underline"
                    >
                      {order.customer_name}
                    </Link>
                    <span id={`orders-span-1-${order.id}`} data-testid="orders-span-1" className="block max-w-[160px] truncate text-xs text-muted-foreground">
                      {order.chat_name ?? "-"}
                    </span>
                  </TableCell>
                  <TableCell data-testid="orders-orders-screen-TableCell-6" id={`orders-orders-screen-TableCell-6-${order.id}`} className="orders-orders-screen-TableCell-6">
                    <OverallGradeBadge
                      id={`orders-grade-overall-${order.id}`}
                      grade={order.overall_grade}
                      score={order.overall_score}
                      note={order.overall_note}
                      priceCode={order.price_grade_code}
                      talkCode={order.talk_grade_code}
                      urgencyCode={order.urgency_grade_code}
                    />
                  </TableCell>
                  <TableCell data-testid="orders-orders-screen-TableCell-9" id={`orders-orders-screen-TableCell-9-${order.id}`} className="hidden whitespace-nowrap text-muted-foreground 2xl:table-cell">
                    {order.delivery_channel_label ?? "-"}
                  </TableCell>
                  <TableCell data-testid="orders-orders-screen-TableCell-10" id={`orders-orders-screen-TableCell-10-${order.id}`} className="text-right tabular-nums">
                    {formatCount(order.qty_total)}
                  </TableCell>
                  <TableCell data-testid="orders-orders-screen-TableCell-11" id={`orders-orders-screen-TableCell-11-${order.id}`} className="whitespace-nowrap text-right tabular-nums">
                    {formatTHB(order.revenue_satang)}
                  </TableCell>
                  {canSeeMargin ? (
                    <TableCell data-testid="orders-orders-screen-TableCell-12" id={`orders-orders-screen-TableCell-12-${order.id}`} className="whitespace-nowrap text-right tabular-nums">
                      {formatTHB(order.profit_satang)}
                    </TableCell>
                  ) : null}
                  <TableCell data-testid="orders-orders-screen-TableCell-13" id={`orders-orders-screen-TableCell-13-${order.id}`} className="whitespace-nowrap">
                    <OrderStatusBadge status={order.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>

          <Pagination
            page={page}
            limit={limit}
            total={total}
            onPageChange={setPage}
            onLimitChange={(value) => {
              setLimit(value);
              resetPage();
            }}
            unit="ออเดอร์"
          />
        </CardContent>
      </Card>
    </div>
  );
}