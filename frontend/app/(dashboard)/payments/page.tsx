"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RiErrorWarningLine, RiRefreshLine } from "@remixicon/react";

import { getDimensions } from "@/lib/api/dimensions";
import { getPayments, getPaymentsSummary } from "@/lib/api/payments";
import { isRangeInvalid, resolveRange } from "@/lib/date-range";
import {
  daysAgo,
  formatDate,
  formatDateTime,
  formatTHB,
  toDateInput,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth";
import type {
  Dimensions,
  PaymentDirection,
  PaymentListResponse,
  PaymentsSummary,
} from "@/types/api";
import {
  CompactFilterBar,
  type ActiveFilterChip,
} from "@/components/dashboard/compact-filter-bar";
import { type RangePreset } from "@/components/dashboard/date-range-filter";
import { ExportMenu } from "@/components/exports/export-menu";
import { FilterSelect } from "@/components/dashboard/filter-select";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { Pagination } from "@/components/dashboard/pagination";
import { PageHeader } from "@/components/layout/page-header";
import { PaymentDirectionBadge } from "@/components/payments/payment-direction-badge";
import { PaymentStats } from "@/components/payments/payment-stats";
import {
  PaymentsMethodBreakdown,
  PaymentsSummaryCards,
} from "@/components/payments/payments-summary";
import { StatsPanel } from "@/components/stats/stats-panel";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
const DEFAULT_LIMIT = 25;

const directionOptions = [
  { value: "in", label: "รับเข้า" },
  { value: "out", label: "จ่ายออก" },
];

// GET /payments?method= filters the coarse mechanism stored on the payment row
// (payments.method), whose accepted codes are the six below. /dimensions
// payment_methods describes the rail the money arrived on (SCB, KBank, ...);
// the API reports that rail per row but does not filter on it.
const filterableMethodCodes = [
  "cash",
  "transfer",
  "deposit",
  "installment",
  "legacy",
  "other",
];

const mechanismLabels: Record<string, string> = {
  cash: "เงินสด",
  transfer: "โอนเงิน",
  deposit: "มัดจำ",
  installment: "ผ่อนชำระ",
  legacy: "ยกมาจากสมุดงาน",
  other: "อื่นๆ",
};

function mechanismLabel(method: string): string {
  return mechanismLabels[method] ?? method;
}

function toError(error: unknown, fallback: string): Error {
  return error instanceof Error ? error : new Error(fallback);
}

export default function PaymentsPage() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && READ_ROLES.includes(role);

  const [dimensions, setDimensions] = useState<Dimensions | null>(null);

  const [preset, setPreset] = useState<RangePreset>("30d");
  const [customFrom, setCustomFrom] = useState(toDateInput(daysAgo(29)));
  const [customTo, setCustomTo] = useState(toDateInput(new Date()));
  const [direction, setDirection] = useState<PaymentDirection | "">("");
  const [method, setMethod] = useState("");

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [sort, setSort] = useState<
    "paid_at" | "order_no" | "customer" | "direction" | "method" | "amount"
  >("paid_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  function handleSort(column: typeof sort, defaultDir: SortDir) {
    const next = nextSortState(sort, sortDir, column, defaultDir);
    setSort(next.sort);
    setSortDir(next.dir);
    setPage(1);
  }
  const [data, setData] = useState<PaymentListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const [summary, setSummary] = useState<PaymentsSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<Error | null>(null);

  const [reloadKey, setReloadKey] = useState(0);

  const customInvalid = isRangeInvalid(preset, customFrom, customTo);
  const [applied, setApplied] = useState(() => ({
    direction: "" as PaymentDirection | "",
    method: "",
    preset: "30d" as RangePreset,
    customFrom: toDateInput(daysAgo(29)),
    customTo: toDateInput(new Date()),
  }));

  const appliedCustomInvalid = isRangeInvalid(
    applied.preset,
    applied.customFrom,
    applied.customTo,
  );

  const range = useMemo(() => {
    if (appliedCustomInvalid) {
      return null;
    }
    return resolveRange(applied.preset, applied.customFrom, applied.customTo);
  }, [applied.customFrom, applied.customTo, applied.preset, appliedCustomInvalid]);

  const filterDirty =
    direction !== applied.direction ||
    method !== applied.method ||
    preset !== applied.preset ||
    (preset === "custom" &&
      (customFrom !== applied.customFrom || customTo !== applied.customTo));

  function applyFilters() {
    if (customInvalid) return;
    setApplied({ direction, method, preset, customFrom, customTo });
    setPage(1);
  }

  const methodOptions = useMemo(() => {
    const fromDimensions = (dimensions?.payment_methods ?? [])
      .filter((option) => filterableMethodCodes.includes(option.code))
      .map((option) => ({ value: option.code, label: option.label_th }));
    const seen = new Set(fromDimensions.map((option) => option.value));
    const missing = filterableMethodCodes
      .filter((code) => !seen.has(code))
      .map((code) => ({ value: code, label: mechanismLabel(code) }));
    return [...fromDimensions, ...missing];
  }, [dimensions]);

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

    getPayments(
      {
        from: range.from,
        to: range.to,
        method: applied.method,
        direction: applied.direction,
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
        setError(toError(err, "ไม่สามารถโหลดรายการชำระเงินได้"));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [allowed, applied, limit, page, range, reloadKey, sort, sortDir]);

  useEffect(() => {
    if (!allowed || !range) {
      setSummaryLoading(false);
      return;
    }

    const controller = new AbortController();
    setSummaryLoading(true);
    setSummaryError(null);

    getPaymentsSummary({ from: range.from, to: range.to }, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setSummary(result);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setSummary(null);
        setSummaryError(toError(err, "ไม่สามารถโหลดสรุปยอดชำระเงินได้"));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSummaryLoading(false);
        }
      });

    return () => controller.abort();
  }, [allowed, range, reloadKey]);

  if (!allowed) {
    return (
      <div id="payments-div-1" data-testid="payments-div-1" className="space-y-4">
        <PageHeader
          title="รับชำระ"
          description="รายการรับชำระ มัดจำ และการคืนเงิน"
        />
        <NoAccess
          title="ไม่มีสิทธิ์ดูรายการชำระเงิน"
          description="รายการชำระเงินเปิดให้ owner, admin, manager และ viewer เพราะผูกกับยอดขายและต้นทุนของออเดอร์"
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
    const defaultFrom = toDateInput(daysAgo(29));
    const defaultTo = toDateInput(new Date());
    setDirection("");
    setMethod("");
    setPreset("30d");
    setCustomFrom(defaultFrom);
    setCustomTo(defaultTo);
    setApplied({
      direction: "",
      method: "",
      preset: "30d",
      customFrom: defaultFrom,
      customTo: defaultTo,
    });
    resetPage();
  }

  const activeChips: ActiveFilterChip[] = [];
  if (applied.direction) {
    const match = directionOptions.find((o) => o.value === applied.direction);
    activeChips.push({
      key: "direction",
      label: `ทิศทาง: ${match ? match.label : applied.direction}`,
      onClear: () => {
        setDirection("");
        setApplied((prev) => ({ ...prev, direction: "" }));
        resetPage();
      },
    });
  }
  if (applied.method) {
    const match = methodOptions.find((o) => o.value === applied.method);
    activeChips.push({
      key: "method",
      label: `วิธีชำระ: ${match ? match.label : mechanismLabel(applied.method)}`,
      onClear: () => {
        setMethod("");
        setApplied((prev) => ({ ...prev, method: "" }));
        resetPage();
      },
    });
  }

  const activeFilterCount = [direction, method].filter(Boolean).length;

  return (
    <div id="payments-div-2" data-testid="payments-div-2" className="space-y-4">
      <PageHeader
        title="รับชำระ"
        description="รายการรับชำระ มัดจำ และการคืนเงิน พร้อมยอดสรุปตามวิธีชำระ"
        actions={
          <div className="flex items-center gap-2">
            <ExportMenu
              module="payments"
              params={{
                from: range?.from || undefined,
                to: range?.to || undefined,
                direction: applied.direction || undefined,
                method: applied.method || undefined,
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

      <CompactFilterBar
        id="payments-filter-bar"
        loading={loading}
        dirty={filterDirty}
        onApply={applyFilters}
        onReset={resetAllFilters}
        activeCount={activeFilterCount}
        chips={activeChips}
        dateRange={{
          preset,
          customFrom,
          customTo,
          onPresetChange: setPreset,
          onCustomFromChange: setCustomFrom,
          onCustomToChange: setCustomTo,
          onAnyChange: resetPage,
        }}
        filterFields={
          <>
            <div className="min-w-0 space-y-1">
              <span className="text-[13px] font-medium text-muted-foreground">ทิศทาง</span>
              <FilterSelect
                value={direction}
                onChange={(value) => {
                  setDirection(value as PaymentDirection | "");
                  resetPage();
                }}
                placeholder="ทั้งหมด"
                className="h-9 w-full sm:w-full sm:min-w-0"
                options={directionOptions}
              />
            </div>
            <div className="min-w-0 space-y-1">
              <span className="text-[13px] font-medium text-muted-foreground">วิธีชำระ</span>
              <FilterSelect
                value={method}
                onChange={(value) => {
                  setMethod(value);
                  resetPage();
                }}
                placeholder="ทั้งหมด"
                className="h-9 w-full sm:w-full sm:min-w-0"
                options={methodOptions}
              />
            </div>
          </>
        }
      />

      {range && (
        <p id="payments-p-1" data-testid="payments-p-1" className="text-xs text-muted-foreground">
          ช่วงวันที่: {formatDate(range.from)} - {formatDate(range.to)} · ตัวกรองวิธีชำระใช้กลไกการชำระ (เงินสด โอน มัดจำ)
        </p>
      )}

      {customInvalid && (
        <Alert data-testid="payments-Alert-1" id="payments-Alert-1" className="payments-Alert-1" variant="warning">
          <RiErrorWarningLine data-testid="payments-RiErrorWarningLine-1" id="payments-RiErrorWarningLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="payments-AlertTitle-1" id="payments-AlertTitle-1" className="payments-AlertTitle-1">ช่วงวันที่ไม่ถูกต้อง</AlertTitle>
          <AlertDescription data-testid="payments-AlertDescription-1" id="payments-AlertDescription-1" className="payments-AlertDescription-1">
            กรุณาเลือกวันที่เริ่มต้นและสิ้นสุดให้ถูกต้อง
          </AlertDescription>
        </Alert>
      )}

      {summaryError && (
        <LoadError
          error={summaryError}
          notReadyPath="/api/v1/payments/summary"
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      )}

      <PaymentsSummaryCards summary={summary} loading={summaryLoading} />

      <PaymentsMethodBreakdown summary={summary} loading={summaryLoading} />

      <StatsPanel
        title="สถิติการรับชำระ"
        description="สัดส่วนวิธีจ่าย รับเงินรายเดือน และวิธีจ่าย × เดือน — โหลดเมื่อกดแสดงสถิติ"
      >
        <PaymentStats
          summary={summary}
          summaryLoading={summaryLoading}
          summaryError={summaryError}
          range={range}
        />
      </StatsPanel>

      {error && (
        <LoadError
          error={error}
          notReadyPath="/api/v1/payments"
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      )}

      <Card data-testid="payments-Card-2" id="payments-Card-2" className="payments-Card-2">
        <CardHeader data-testid="payments-CardHeader-2" id="payments-CardHeader-2" className="payments-CardHeader-2">
          <CardTitle data-testid="payments-CardTitle-2" id="payments-CardTitle-2" className="payments-CardTitle-2">รายการชำระเงิน</CardTitle>
          <CardDescription data-testid="payments-CardDescription-2" id="payments-CardDescription-2" className="payments-CardDescription-2">
            ใหม่สุดก่อน ลิงก์เลขออเดอร์และชื่อลูกค้าเปิดไปยังหน้าที่เกี่ยวข้อง
          </CardDescription>
        </CardHeader>
        <CardContent data-testid="payments-CardContent-2" id="payments-CardContent-2" className="space-y-4">
          <Table data-testid="payments-Table-1" id="payments-Table-1" className="payments-Table-1">
            <TableHeader data-testid="payments-TableHeader-1" id="payments-TableHeader-1" className="payments-TableHeader-1">
              <TableRow data-testid="payments-TableRow-1" id="payments-TableRow-1" className="payments-TableRow-1">
                <SortableHead loading={loading} id="payments-TableHead-1" label="วันที่ชำระ" active={sort === "paid_at"} dir={sortDir} onSort={() => handleSort("paid_at", "desc")} />
                <SortableHead loading={loading} id="payments-TableHead-2" label="ออเดอร์" active={sort === "order_no"} dir={sortDir} onSort={() => handleSort("order_no", "desc")} />
                <SortableHead loading={loading} id="payments-TableHead-3" label="ลูกค้า" active={sort === "customer"} dir={sortDir} onSort={() => handleSort("customer", "asc")} />
                <SortableHead loading={loading} id="payments-TableHead-4" label="ทิศทาง" active={sort === "direction"} dir={sortDir} onSort={() => handleSort("direction", "asc")} />
                <SortableHead loading={loading} id="payments-TableHead-5" label="วิธีชำระ" active={sort === "method"} dir={sortDir} onSort={() => handleSort("method", "asc")} />
                <SortableHead loading={loading} id="payments-TableHead-6" label="จำนวน" align="right" active={sort === "amount"} dir={sortDir} onSort={() => handleSort("amount", "desc")} />
                <TableHead data-testid="payments-TableHead-7" id="payments-TableHead-7" className="hidden md:table-cell">อ้างอิง</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody data-testid="payments-TableBody-1" id="payments-TableBody-1" className="payments-TableBody-1">
              {loading &&
                Array.from({ length: 6 }).map((_, index) => (
                  <TableRow data-testid="payments-TableRow-2" id={`payments-TableRow-2-${`skeleton-${index}`}`} className="payments-TableRow-2" key={`skeleton-${index}`}>
                    <TableCell data-testid="payments-TableCell-1" id={`payments-TableCell-1-${`skeleton-${index}`}`} className="payments-TableCell-1" colSpan={7}>
                      <Skeleton data-testid="payments-Skeleton-1" id={`payments-Skeleton-1-${`skeleton-${index}`}`} className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))}

              {!loading && !error && items.length === 0 && (
                <TableRow data-testid="payments-TableRow-3" id="payments-TableRow-3" className="payments-TableRow-3">
                  <TableCell data-testid="payments-TableCell-2" id="payments-TableCell-2"
                    colSpan={7}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    ไม่พบรายการชำระเงินที่ตรงกับเงื่อนไข
                  </TableCell>
                </TableRow>
              )}

              {!loading && items.map((payment) => (
                <TableRow data-testid="payments-TableRow-4" id={`payments-TableRow-4-${payment.id}`} className="payments-TableRow-4" key={payment.id}>
                  <TableCell data-testid="payments-TableCell-3" id={`payments-TableCell-3-${payment.id}`} className="whitespace-nowrap text-muted-foreground">
                    {payment.paid_at ? formatDateTime(payment.paid_at) : "-"}
                  </TableCell>
                  <TableCell data-testid="payments-TableCell-4" id={`payments-TableCell-4-${payment.id}`} className="whitespace-nowrap font-medium">
                    {payment.order_id && payment.order_no ? (
                      <Link data-testid="payments-Link-1" id={`payments-Link-1-${payment.id}`}
                        href={`/orders/${payment.order_no}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {payment.order_no}
                      </Link>
                    ) : (
                      <span id={`payments-span-1-${payment.id}`} data-testid="payments-span-1" className="text-muted-foreground">
                        {payment.order_no ?? "-"}
                      </span>
                    )}
                  </TableCell>
                  <TableCell data-testid="payments-TableCell-5" id={`payments-TableCell-5-${payment.id}`} className="min-w-[160px]">
                    {payment.customer_id && payment.customer_name ? (
                      <Link data-testid="payments-Link-2" id={`payments-Link-2-${payment.id}`}
                        href={`/customers/${payment.customer_slug}`}
                        className="block max-w-[220px] truncate underline-offset-4 hover:underline"
                      >
                        {payment.customer_name}
                      </Link>
                    ) : (
                      <span id={`payments-span-2-${payment.id}`} data-testid="payments-span-2" className="text-muted-foreground">
                        {payment.customer_name ?? "-"}
                      </span>
                    )}
                  </TableCell>
                  <TableCell data-testid="payments-TableCell-6" id={`payments-TableCell-6-${payment.id}`} className="payments-TableCell-6">
                    <PaymentDirectionBadge direction={payment.direction} />
                  </TableCell>
                  <TableCell data-testid="payments-TableCell-7" id={`payments-TableCell-7-${payment.id}`} className="payments-TableCell-7">
                    {payment.payment_method_label ?? mechanismLabel(payment.method)}
                    {payment.payment_method_code &&
                      payment.payment_method_label && (
                        <span id={`payments-span-3-${payment.id}`} data-testid="payments-span-3" className="text-xs text-muted-foreground">
                          {" · "}
                          {payment.payment_method_code}
                        </span>
                      )}
                  </TableCell>
                  <TableCell data-testid="payments-TableCell-8" id={`payments-TableCell-8-${payment.id}`}
                    className={cn(
                      "whitespace-nowrap text-right tabular-nums",
                      payment.direction === "out" && "text-destructive",
                    )}
                  >
                    {payment.direction === "out"
                      ? `−${formatTHB(payment.amount_satang)}`
                      : formatTHB(payment.amount_satang)}
                  </TableCell>
                  <TableCell data-testid="payments-TableCell-9" id={`payments-TableCell-9-${payment.id}`} className="hidden max-w-[220px] truncate text-muted-foreground md:table-cell">
                    {payment.reference ?? "-"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <Pagination
            page={page}
            limit={limit}
            total={total}
            onPageChange={setPage}
            onLimitChange={(value) => {
              setLimit(value);
              resetPage();
            }}
            unit="รายการ"
          />
        </CardContent>
      </Card>
    </div>
  );
}