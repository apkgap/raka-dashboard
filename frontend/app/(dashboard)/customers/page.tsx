"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RiArrowRightSLine, RiRefreshLine } from "@remixicon/react";

import { ApiError } from "@/lib/api/client";
import { getCustomers } from "@/lib/api/customers";
import { getDimensions } from "@/lib/api/dimensions";
import {
  formatCount,
  formatShortDate,
  formatTHB,
} from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type {
  CustomerListItem,
  CustomerListResponse,
  CustomerSort,
  Dimensions,
} from "@/types/api";
import { CustomerCreateSheet } from "@/components/customers/customer-create-sheet";
import { CustomerFlagBadge } from "@/components/customers/customer-flag";
import {
  CompactFilterBar,
  type ActiveFilterChip,
} from "@/components/dashboard/compact-filter-bar";
import { ExportMenu } from "@/components/exports/export-menu";
import { FilterSelect } from "@/components/dashboard/filter-select";
import {
  GradeBadge,
  OverallGradeBadge,
} from "@/components/dashboard/grade-badges";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { Pagination } from "@/components/dashboard/pagination";
import { SearchInput } from "@/components/dashboard/search-input";
import { PageHeader } from "@/components/layout/page-header";
import { CustomerStatsPanel } from "@/components/stats/customer-stats";
import { StatsPanel } from "@/components/stats/stats-panel";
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

const READ_ROLES = ["owner", "admin", "manager"];
const WRITE_ROLES = ["owner", "admin", "manager"];
const DEFAULT_LIMIT = 25;

const sortOptions: { value: CustomerSort; label: string }[] = [
  { value: "revenue", label: "รายได้รวม (มากไปน้อย)" },
  { value: "recent", label: "ซื้อล่าสุด" },
  { value: "name", label: "ชื่อ (ก-ฮ)" },
];

function toError(error: unknown, fallback: string): Error {
  return error instanceof Error ? error : new Error(fallback);
}

export default function CustomersPage() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && READ_ROLES.includes(role);
  const canWrite = !!role && WRITE_ROLES.includes(role);

  const [dimensions, setDimensions] = useState<Dimensions | null>(null);
  const [dimensionsError, setDimensionsError] = useState<Error | null>(null);

  const [query, setQuery] = useState("");
  const [priceGrade, setPriceGrade] = useState("");
  const [talkGrade, setTalkGrade] = useState("");
  const [urgencyGrade, setUrgencyGrade] = useState("");
  const [customerType, setCustomerType] = useState("");
  const [channel, setChannel] = useState("");
  const [sort, setSort] = useState<CustomerSort>("revenue");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  function handleSort(column: CustomerSort, defaultDir: SortDir) {
    const next = nextSortState(sort, sortDir, column, defaultDir);
    setSort(next.sort);
    setSortDir(next.dir);
    setPage(1);
  }

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [data, setData] = useState<CustomerListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerListItem | null>(null);

  const [applied, setApplied] = useState({
    query: "",
    priceGrade: "",
    talkGrade: "",
    urgencyGrade: "",
    customerType: "",
    channel: "",
  });

  const filterDirty =
    query.trim() !== applied.query.trim() ||
    priceGrade !== applied.priceGrade ||
    talkGrade !== applied.talkGrade ||
    urgencyGrade !== applied.urgencyGrade ||
    customerType !== applied.customerType ||
    channel !== applied.channel;

  function applyFilters() {
    setApplied({
      query,
      priceGrade,
      talkGrade,
      urgencyGrade,
      customerType,
      channel,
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
          setDimensionsError(null);
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setDimensionsError(
            toError(err, "ไม่สามารถโหลดตัวเลือกเงื่อนไขลูกค้าได้"),
          );
        }
      });

    return () => controller.abort();
  }, [allowed, reloadKey]);

  useEffect(() => {
    if (!allowed) {
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getCustomers(
      {
        query: applied.query,
        price_grade: applied.priceGrade,
        talk_grade: applied.talkGrade,
        urgency_grade: applied.urgencyGrade,
        type: applied.customerType,
        channel: applied.channel,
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
        setError(toError(err, "ไม่สามารถโหลดรายชื่อลูกค้าได้"));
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
    limit,
    page,
    reloadKey,
    sort,
    sortDir,
  ]);

  const notReady =
    error instanceof ApiError && (error.status === 404 || error.status === 501);

  if (!allowed) {
    return (
      <div id="customers-div-1" data-testid="customers-div-1" className="space-y-4">
        <PageHeader
          title="ลูกค้า"
          description="ฐานลูกค้าและประวัติการซื้อสำหรับ owner, admin, manager และ viewer"
        />
        <NoAccess
          title="ไม่มีสิทธิ์ดูลูกค้า"
          description="ข้อมูลลูกค้าเปิดให้ owner, admin, manager และ viewer เท่านั้น"
        />
      </div>
    );
  }

  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  function resetPage() {
    setPage(1);
  }

  function resetAllFilters() {
    setQuery("");
    setPriceGrade("");
    setTalkGrade("");
    setUrgencyGrade("");
    setCustomerType("");
    setChannel("");
    setApplied({
      query: "",
      priceGrade: "",
      talkGrade: "",
      urgencyGrade: "",
      customerType: "",
      channel: "",
    });
    resetPage();
  }

  const activeChips: ActiveFilterChip[] = [];
  if (applied.priceGrade) {
    const match = (dimensions?.price_grades ?? []).find(
      (g) => g.code === applied.priceGrade,
    );
    activeChips.push({
      key: "priceGrade",
      label: `เกรดราคา: ${match ? `${match.code} - ${match.label_th}` : applied.priceGrade}`,
      onClear: () => {
        setPriceGrade("");
        setApplied((prev) => ({ ...prev, priceGrade: "" }));
        resetPage();
      },
    });
  }
  if (applied.talkGrade) {
    const match = (dimensions?.talk_grades ?? []).find(
      (g) => g.code === applied.talkGrade,
    );
    activeChips.push({
      key: "talkGrade",
      label: `เกรดการคุย: ${match ? `${match.code} - ${match.label_th}` : applied.talkGrade}`,
      onClear: () => {
        setTalkGrade("");
        setApplied((prev) => ({ ...prev, talkGrade: "" }));
        resetPage();
      },
    });
  }
  if (applied.urgencyGrade) {
    const match = (dimensions?.urgency_grades ?? []).find(
      (g) => g.code === applied.urgencyGrade,
    );
    activeChips.push({
      key: "urgencyGrade",
      label: `เกรดความเร่งด่วน: ${match ? `${match.code} - ${match.label_th}` : applied.urgencyGrade}`,
      onClear: () => {
        setUrgencyGrade("");
        setApplied((prev) => ({ ...prev, urgencyGrade: "" }));
        resetPage();
      },
    });
  }
  if (applied.customerType) {
    const match = (dimensions?.customer_types ?? []).find(
      (o) => o.code === applied.customerType,
    );
    activeChips.push({
      key: "customerType",
      label: `ประเภทลูกค้า: ${match ? match.label_th : applied.customerType}`,
      onClear: () => {
        setCustomerType("");
        setApplied((prev) => ({ ...prev, customerType: "" }));
        resetPage();
      },
    });
  }
  if (applied.channel) {
    const match = (dimensions?.delivery_channels ?? []).find(
      (o) => o.code === applied.channel,
    );
    activeChips.push({
      key: "channel",
      label: `ช่องทางที่ชอบ: ${match ? match.label_th : applied.channel}`,
      onClear: () => {
        setChannel("");
        setApplied((prev) => ({ ...prev, channel: "" }));
        resetPage();
      },
    });
  }

  const activeFilterCount = [
    priceGrade,
    talkGrade,
    urgencyGrade,
    customerType,
    channel,
  ].filter(Boolean).length;

  return (
    <div id="customers-div-2" data-testid="customers-div-2" className="space-y-4">
      <PageHeader
        title="ลูกค้า"
        description="ค้นหา กรองตามเกรด และดูรายได้ตลอดชีพของลูกค้าแต่ละราย"
        actions={
          <div
            id="customers-header-actions"
            className="grid w-full grid-cols-2 gap-2 lg:flex lg:w-auto lg:items-center lg:gap-2"
          >
            <CustomerCreateSheet
              disabled={!canWrite}
              triggerClassName="col-span-2 w-full justify-center lg:col-auto lg:w-auto"
              onCreated={() => setReloadKey((value) => value + 1)}
            />
            <div id="customers-header-export" className="w-full lg:w-auto [&>button]:h-9 [&>button]:w-full lg:[&>button]:w-auto">
              <ExportMenu
                module="customers"
                params={{
                  query: applied.query || undefined,
                  price_grade: applied.priceGrade || undefined,
                  talk_grade: applied.talkGrade || undefined,
                  urgency_grade: applied.urgencyGrade || undefined,
                  type: applied.customerType || undefined,
                  channel: applied.channel || undefined,
                }}
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-9 w-full justify-center lg:w-auto"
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

      <CompactFilterBar
        id="customers-filter-bar"
        loading={loading}
        dirty={filterDirty}
        onApply={applyFilters}
        onReset={resetAllFilters}
        activeCount={activeFilterCount}
        chips={activeChips}
        searchSlot={
          <SearchInput
            value={query}
            onChange={(value) => {
              setQuery(value);
              resetPage();
            }}
            placeholder="ค้นหาชื่อหรือเบอร์โทรลูกค้า"
          />
        }
        filterFields={
          <>
            <div className="min-w-0 space-y-1">
              <span className="text-[13px] font-medium text-muted-foreground">เกรดราคา</span>
              <FilterSelect
                value={priceGrade}
                onChange={(value) => {
                  setPriceGrade(value);
                  resetPage();
                }}
                placeholder="ทั้งหมด"
                disabled={!dimensions}
                className="h-9 w-full sm:w-full sm:min-w-0"
                options={(dimensions?.price_grades ?? []).map((grade) => ({
                  value: grade.code,
                  label: `${grade.code} - ${grade.label_th}`,
                }))}
              />
            </div>
            <div className="min-w-0 space-y-1">
              <span className="text-[13px] font-medium text-muted-foreground">เกรดการคุย</span>
              <FilterSelect
                value={talkGrade}
                onChange={(value) => {
                  setTalkGrade(value);
                  resetPage();
                }}
                placeholder="ทั้งหมด"
                disabled={!dimensions}
                className="h-9 w-full sm:w-full sm:min-w-0"
                options={(dimensions?.talk_grades ?? []).map((grade) => ({
                  value: grade.code,
                  label: `${grade.code} - ${grade.label_th}`,
                }))}
              />
            </div>
            <div className="min-w-0 space-y-1">
              <span className="text-[13px] font-medium text-muted-foreground">เกรดความเร่งด่วน</span>
              <FilterSelect
                value={urgencyGrade}
                onChange={(value) => {
                  setUrgencyGrade(value);
                  resetPage();
                }}
                placeholder="ทั้งหมด"
                disabled={!dimensions}
                className="h-9 w-full sm:w-full sm:min-w-0"
                options={(dimensions?.urgency_grades ?? []).map((grade) => ({
                  value: grade.code,
                  label: `${grade.code} - ${grade.label_th}`,
                }))}
              />
            </div>
            <div className="min-w-0 space-y-1">
              <span className="text-[13px] font-medium text-muted-foreground">ประเภทลูกค้า</span>
              <FilterSelect
                value={customerType}
                onChange={(value) => {
                  setCustomerType(value);
                  resetPage();
                }}
                placeholder="ทั้งหมด"
                disabled={!dimensions}
                className="h-9 w-full sm:w-full sm:min-w-0"
                options={(dimensions?.customer_types ?? []).map((option) => ({
                  value: option.code,
                  label: option.label_th,
                }))}
              />
            </div>
            <div className="min-w-0 space-y-1">
              <span className="text-[13px] font-medium text-muted-foreground">ช่องทางที่ชอบ</span>
              <FilterSelect
                value={channel}
                onChange={(value) => {
                  setChannel(value);
                  resetPage();
                }}
                placeholder="ทั้งหมด"
                disabled={!dimensions}
                className="h-9 w-full sm:w-full sm:min-w-0"
                options={(dimensions?.delivery_channels ?? []).map((option) => ({
                  value: option.code,
                  label: option.label_th,
                }))}
              />
            </div>
            <div className="min-w-0 space-y-1">
              <span className="text-[13px] font-medium text-muted-foreground">เรียงตาม</span>
              <FilterSelect
                value={sort}
                onChange={(value) => {
                  setSort((value || "revenue") as CustomerSort);
                  resetPage();
                }}
                placeholder="เรียงตาม"
                options={sortOptions}
                allowEmpty={false}
                className="h-9 w-full sm:w-full sm:min-w-0"
              />
            </div>
          </>
        }
      />

      {dimensionsError && (
        <LoadError
          error={dimensionsError}
          notReadyPath="/api/v1/dimensions"
        />
      )}

      {error && (
        <LoadError
          error={error}
          notReadyPath="/api/v1/customers"
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      )}

      <StatsPanel
        title="สถิติลูกค้า"
        description="ประเภทลูกค้า เกรด ลูกค้าใหม่ และเกรดราคา × เดือน — โหลดเมื่อกดแสดงสถิติ"
      >
        <CustomerStatsPanel />
      </StatsPanel>

      <Card data-testid="customers-Card-2" id="customers-Card-2" className="customers-Card-2">
        <CardHeader data-testid="customers-CardHeader-2" id="customers-CardHeader-2" className="customers-CardHeader-2">
          <CardTitle data-testid="customers-CardTitle-2" id="customers-CardTitle-2" className="customers-CardTitle-2">รายชื่อลูกค้า</CardTitle>
          <CardDescription data-testid="customers-CardDescription-2" id="customers-CardDescription-2" className="customers-CardDescription-2">
            {notReady
              ? "ตารางพร้อมใช้งานเมื่อ API เปิดให้บริการ"
              : "คลิกรายชื่อเพื่อเปิดหน้าข้อมูลลูกค้าแบบครบทุกมิติ"}
          </CardDescription>
        </CardHeader>
        <CardContent data-testid="customers-CardContent-2" id="customers-CardContent-2" className="space-y-4">
          {/* Mobile & Tablet cards (tap to open popup) */}
          <div id="customers-mobile-list" data-testid="customers-mobile-list" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:hidden">
            {loading &&
              Array.from({ length: 6 }).map((_, index) => (
                <Skeleton
                  id={`customers-mobile-skel-${index}`}
                  data-testid="customers-mobile-skel"
                  key={`m-skel-${index}`}
                  className="h-16 w-full rounded-xl"
                />
              ))}

            {!loading && !error && items.length === 0 && (
              <p id="customers-mobile-empty" data-testid="customers-mobile-empty" className="py-10 text-center text-sm text-muted-foreground sm:col-span-2">
                ไม่พบลูกค้าที่ตรงกับเงื่อนไข
              </p>
            )}

            {!loading && items.map((customer) => (
              <button
                id={`customers-card-toggle-${customer.id}`}
                data-testid="customers-card-toggle"
                key={customer.id}
                type="button"
                onClick={() => setSelectedCustomer(customer)}
                className="flex w-full min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl border border-border bg-muted/40 p-3 text-left shadow-sm transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-border dark:bg-card"
              >
                <div id={`customers-card-main-${customer.id}`} data-testid="customers-card-main" className="min-w-0 flex-1 space-y-1.5">
                  <div id={`customers-card-top-${customer.id}`} data-testid="customers-card-top" className="flex items-center justify-between gap-2">
                    <span id={`customers-card-name-${customer.id}`} data-testid="customers-card-name" className="flex min-w-0 items-center gap-1.5 truncate text-sm font-medium text-foreground">
                      <span className="truncate">{customer.name}</span>
                      {customer.created_by_ai && (
                        <span className="inline-flex shrink-0 items-center rounded-md border border-primary/35 bg-primary/10 px-1.5 py-0 text-[10px] font-normal text-primary">
                          AI
                        </span>
                      )}
                    </span>
                    <span id={`customers-card-orders-${customer.id}`} data-testid="customers-card-orders" className="shrink-0 whitespace-nowrap text-xs font-medium tabular-nums text-muted-foreground">
                      {formatCount(customer.orders_count)} ออเดอร์
                    </span>
                  </div>
                  <div id={`customers-card-grades-${customer.id}`} data-testid="customers-card-grades" className="flex flex-wrap items-center gap-1.5">
                    <span id={`customers-card-price-wrap-${customer.id}`} data-testid="customers-card-price-wrap" className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      ต่อรอง
                      <GradeBadge
                        kind="price"
                        id={`customers-card-grade-price-${customer.id}`}
                        value={{
                          code: customer.price_grade_code,
                          label: customer.price_grade_label,
                        }}
                      />
                    </span>
                    <span id={`customers-card-talk-wrap-${customer.id}`} data-testid="customers-card-talk-wrap" className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      คุย
                      <GradeBadge
                        kind="talk"
                        id={`customers-card-grade-talk-${customer.id}`}
                        value={{
                          code: customer.talk_grade_code,
                          label: customer.talk_grade_label,
                        }}
                      />
                    </span>
                    <span id={`customers-card-urgency-wrap-${customer.id}`} data-testid="customers-card-urgency-wrap" className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      ด่วน
                      <GradeBadge
                        kind="urgency"
                        id={`customers-card-grade-urgency-${customer.id}`}
                        value={{
                          code: customer.urgency_grade_code,
                          label: customer.urgency_grade_label,
                        }}
                      />
                    </span>
                  </div>
                </div>
                <RiArrowRightSLine
                  id={`customers-card-chevron-${customer.id}`}
                  data-testid="customers-card-chevron"
                  className="h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>

          <EntitySheet
            open={selectedCustomer !== null}
            onOpenChange={(open) => {
              if (!open) setSelectedCustomer(null);
            }}
            title={selectedCustomer?.name ?? "รายละเอียดลูกค้า"}
            description={
              selectedCustomer
                ? selectedCustomer.phone ?? selectedCustomer.gender_label ?? "ยังไม่มีข้อมูลติดต่อ"
                : undefined
            }
            size="md"
            desktopCentered
            footer={{
              cancelLabel: "ปิด",
              secondary: selectedCustomer ? (
                <Button
                  id="customers-sheet-open-btn"
                  data-testid="customers-sheet-open-btn"
                  asChild
                  className="w-full sm:w-auto"
                >
                  <Link
                    id="customers-sheet-open-link"
                    data-testid="customers-sheet-open-link"
                    href={`/customers/${selectedCustomer.slug}`}
                  >
                    เปิดดูลูกค้า
                  </Link>
                </Button>
              ) : undefined,
            }}
          >
            {selectedCustomer && (
              <div id="customers-sheet-body" data-testid="customers-sheet-body" className="space-y-4">
                <div id="customers-sheet-badges" data-testid="customers-sheet-badges" className="flex flex-wrap items-center gap-2">
                  <CustomerFlagBadge flag={selectedCustomer.flag} showUnverified />
                  {selectedCustomer.created_by_ai && (
                    <span className="inline-flex items-center rounded-md border border-primary/35 bg-primary/10 px-1.5 py-0.5 text-[11px] font-normal text-primary">
                      AI
                    </span>
                  )}
                  <OverallGradeBadge
                    id="customers-sheet-overall-grade"
                    grade={selectedCustomer.overall_grade}
                    score={selectedCustomer.overall_score}
                    note={selectedCustomer.overall_note}
                    priceCode={selectedCustomer.price_grade_code}
                    talkCode={selectedCustomer.talk_grade_code}
                    urgencyCode={selectedCustomer.urgency_grade_code}
                  />
                </div>

                <div id="customers-sheet-grid" data-testid="customers-sheet-grid" className="grid grid-cols-2 gap-3 rounded-xl border border-border/80 bg-muted/30 p-3 text-xs dark:border-border dark:bg-card">
                  <div className="customers-sheet-orders" id="customers-sheet-orders" data-testid="customers-sheet-orders">
                    <span id="customers-sheet-orders-lbl" data-testid="customers-sheet-orders-lbl" className="block text-muted-foreground">ออเดอร์รวม</span>
                    <span id="customers-sheet-orders-val" data-testid="customers-sheet-orders-val" className="text-sm font-semibold tabular-nums text-foreground">
                      {formatCount(selectedCustomer.orders_count)} รายการ
                    </span>
                  </div>
                  <div className="customers-sheet-rev" id="customers-sheet-rev" data-testid="customers-sheet-rev">
                    <span id="customers-sheet-rev-lbl" data-testid="customers-sheet-rev-lbl" className="block text-muted-foreground">รายได้รวม</span>
                    <span id="customers-sheet-rev-val" data-testid="customers-sheet-rev-val" className="text-sm font-semibold tabular-nums text-foreground">
                      {formatTHB(selectedCustomer.revenue_satang)}
                    </span>
                  </div>
                  <div className="customers-sheet-price" id="customers-sheet-price" data-testid="customers-sheet-price">
                    <span id="customers-sheet-price-lbl" data-testid="customers-sheet-price-lbl" className="mb-1 block text-muted-foreground">การต่อรอง</span>
                    <GradeBadge
                      kind="price"
                      id="customers-sheet-grade-price"
                      value={{
                        code: selectedCustomer.price_grade_code,
                        label: selectedCustomer.price_grade_label,
                      }}
                    />
                  </div>
                  <div className="customers-sheet-talk" id="customers-sheet-talk" data-testid="customers-sheet-talk">
                    <span id="customers-sheet-talk-lbl" data-testid="customers-sheet-talk-lbl" className="mb-1 block text-muted-foreground">การคุย</span>
                    <GradeBadge
                      kind="talk"
                      id="customers-sheet-grade-talk"
                      value={{
                        code: selectedCustomer.talk_grade_code,
                        label: selectedCustomer.talk_grade_label,
                      }}
                    />
                  </div>
                  <div className="customers-sheet-urgency" id="customers-sheet-urgency" data-testid="customers-sheet-urgency">
                    <span id="customers-sheet-urgency-lbl" data-testid="customers-sheet-urgency-lbl" className="mb-1 block text-muted-foreground">ความด่วน</span>
                    <GradeBadge
                      kind="urgency"
                      id="customers-sheet-grade-urgency"
                      value={{
                        code: selectedCustomer.urgency_grade_code,
                        label: selectedCustomer.urgency_grade_label,
                      }}
                    />
                  </div>
                  <div className="customers-sheet-last" id="customers-sheet-last" data-testid="customers-sheet-last">
                    <span id="customers-sheet-last-lbl" data-testid="customers-sheet-last-lbl" className="block text-muted-foreground">ซื้อล่าสุด</span>
                    <span id="customers-sheet-last-val" data-testid="customers-sheet-last-val" className="font-medium text-foreground">
                      {selectedCustomer.last_purchase_on
                        ? formatShortDate(selectedCustomer.last_purchase_on)
                        : "-"}
                    </span>
                  </div>
                  <div className="customers-sheet-type" id="customers-sheet-type" data-testid="customers-sheet-type">
                    <span id="customers-sheet-type-lbl" data-testid="customers-sheet-type-lbl" className="block text-muted-foreground">ประเภทลูกค้า</span>
                    <span id="customers-sheet-type-val" data-testid="customers-sheet-type-val" className="font-medium text-foreground">
                      {selectedCustomer.customer_type_label ?? "-"}
                    </span>
                  </div>
                  <div className="customers-sheet-channel" id="customers-sheet-channel" data-testid="customers-sheet-channel">
                    <span id="customers-sheet-channel-lbl" data-testid="customers-sheet-channel-lbl" className="block text-muted-foreground">ช่องทางประจำ</span>
                    <span id="customers-sheet-channel-val" data-testid="customers-sheet-channel-val" className="font-medium text-foreground">
                      {selectedCustomer.preferred_channel_label ?? "-"}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </EntitySheet>

          {/* Desktop table */}
          <div id="customers-desktop-table" data-testid="customers-desktop-table" className="hidden lg:block">
          <Table data-testid="customers-Table-1" id="customers-Table-1" className="min-w-[760px]">
            <TableHeader data-testid="customers-TableHeader-1" id="customers-TableHeader-1" className="customers-TableHeader-1">
              <TableRow data-testid="customers-TableRow-1" id="customers-TableRow-1" className="customers-TableRow-1">
                <SortableHead loading={loading} id="customers-TableHead-1" label="ลูกค้า" active={sort === "name"} dir={sortDir} onSort={() => handleSort("name", "asc")} />
                <SortableHead loading={loading} id="customers-TableHead-2" label="การต่อรอง" active={sort === "price_grade"} dir={sortDir} onSort={() => handleSort("price_grade", "asc")} className="whitespace-nowrap" />
                <SortableHead loading={loading} id="customers-TableHead-3" label="การคุย" active={sort === "talk_grade"} dir={sortDir} onSort={() => handleSort("talk_grade", "asc")} className="whitespace-nowrap" />
                <SortableHead loading={loading} id="customers-TableHead-4" label="ความด่วน" active={sort === "urgency_grade"} dir={sortDir} onSort={() => handleSort("urgency_grade", "asc")} className="whitespace-nowrap" />
                <SortableHead loading={loading} id="customers-TableHead-5" label="ออเดอร์" align="right" active={sort === "orders"} dir={sortDir} onSort={() => handleSort("orders", "desc")} />
                <SortableHead loading={loading} id="customers-TableHead-6" label="รายได้" align="right" active={sort === "revenue"} dir={sortDir} onSort={() => handleSort("revenue", "desc")} />
                <SortableHead loading={loading} id="customers-TableHead-7" label="ซื้อล่าสุด" active={sort === "recent"} dir={sortDir} onSort={() => handleSort("recent", "desc")} className="hidden md:table-cell" />
                <TableHead data-testid="customers-TableHead-8" id="customers-TableHead-8" className="text-right">รายละเอียด</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody data-testid="customers-TableBody-1" id="customers-TableBody-1" className="customers-TableBody-1">
              {loading &&
                Array.from({ length: 6 }).map((_, index) => (
                  <TableRow data-testid="customers-TableRow-2" id={`customers-TableRow-2-${`skeleton-${index}`}`} className="customers-TableRow-2" key={`skeleton-${index}`}>
                    <TableCell data-testid="customers-TableCell-1" id={`customers-TableCell-1-${`skeleton-${index}`}`} className="customers-TableCell-1" colSpan={8}>
                      <Skeleton data-testid="customers-Skeleton-1" id={`customers-Skeleton-1-${`skeleton-${index}`}`} className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))}

              {!loading && !error && items.length === 0 && (
                <TableRow data-testid="customers-TableRow-3" id="customers-TableRow-3" className="customers-TableRow-3">
                  <TableCell data-testid="customers-TableCell-2" id="customers-TableCell-2"
                    colSpan={8}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    ไม่พบลูกค้าที่ตรงกับเงื่อนไข
                  </TableCell>
                </TableRow>
              )}

              {!loading && items.map((customer) => (
                <TableRow data-testid="customers-TableRow-4" id={`customers-TableRow-4-${customer.id}`} className="customers-TableRow-4" key={customer.id}>
                  <TableCell data-testid="customers-TableCell-3" id={`customers-TableCell-3-${customer.id}`} className="min-w-[180px]">
                    <div id={`customers-div-5-${customer.id}`} data-testid="customers-div-5" className="flex flex-wrap items-center gap-2">
                      <Link data-testid="customers-Link-1" id={`customers-Link-1-${customer.id}`}
                        href={`/customers/${customer.slug}`}
                        className="max-w-[220px] truncate font-medium underline-offset-4 hover:underline"
                      >
                        {customer.name}
                      </Link>
                      <CustomerFlagBadge flag={customer.flag} showUnverified />
                      {customer.created_by_ai && (
                        <span className="inline-flex items-center rounded-md border border-primary/35 bg-primary/10 px-1.5 py-0 text-[10px] font-normal text-primary">
                          AI
                        </span>
                      )}
                    </div>
                    <p id={`customers-p-1-${customer.id}`} data-testid="customers-p-1" className="text-xs text-muted-foreground">
                      {customer.phone ?? customer.gender_label ?? "-"}
                      {customer.customer_type_label
                        ? ` · ${customer.customer_type_label}`
                        : ""}
                    </p>
                    {!customer.phone && !customer.email && (
                      <p id={`customers-p-2-${customer.id}`} data-testid="customers-p-2" className="text-xs italic text-muted-foreground">
                        ไม่มีข้อมูลติดต่อ
                      </p>
                    )}
                  </TableCell>
                  <TableCell data-testid="customers-TableCell-4" id={`customers-TableCell-4-${customer.id}`} className="customers-TableCell-4">
                    <GradeBadge
                      kind="price"
                      id={`customers-grade-price-${customer.id}`}
                      value={{
                        code: customer.price_grade_code,
                        label: customer.price_grade_label,
                      }}
                    />
                  </TableCell>
                  <TableCell data-testid="customers-TableCell-5" id={`customers-TableCell-5-${customer.id}`} className="customers-TableCell-5">
                    <GradeBadge
                      kind="talk"
                      id={`customers-grade-talk-${customer.id}`}
                      value={{
                        code: customer.talk_grade_code,
                        label: customer.talk_grade_label,
                      }}
                    />
                  </TableCell>
                  <TableCell data-testid="customers-TableCell-6" id={`customers-TableCell-6-${customer.id}`} className="customers-TableCell-6">
                    <GradeBadge
                      kind="urgency"
                      id={`customers-grade-urgency-${customer.id}`}
                      value={{
                        code: customer.urgency_grade_code,
                        label: customer.urgency_grade_label,
                      }}
                    />
                  </TableCell>
                  <TableCell data-testid="customers-TableCell-7" id={`customers-TableCell-7-${customer.id}`} className="text-right tabular-nums">
                    {formatCount(customer.orders_count)}
                  </TableCell>
                  <TableCell data-testid="customers-TableCell-8" id={`customers-TableCell-8-${customer.id}`} className="whitespace-nowrap text-right tabular-nums">
                    {formatTHB(customer.revenue_satang)}
                  </TableCell>
                  <TableCell data-testid="customers-TableCell-9" id={`customers-TableCell-9-${customer.id}`} className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
                    {customer.last_purchase_on
                      ? formatShortDate(customer.last_purchase_on)
                      : "-"}
                  </TableCell>
                  <TableCell data-testid="customers-TableCell-10" id={`customers-TableCell-10-${customer.id}`} className="text-right">
                    <Button data-testid="customers-Button-1" id={`customers-Button-1-${customer.id}`} className="customers-Button-1" asChild variant="ghost" size="sm">
                      <Link data-testid="customers-Link-2" id={`customers-Link-2-${customer.id}`} className="customers-Link-2" href={`/customers/${customer.slug}`}>เปิด</Link>
                    </Button>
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
            unit="ราย"
          />
        </CardContent>
      </Card>
    </div>
  );
}