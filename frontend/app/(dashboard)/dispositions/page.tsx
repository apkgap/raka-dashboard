"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RiErrorWarningLine, RiRefreshLine } from "@remixicon/react";

import { getDimensions } from "@/lib/api/dimensions";
import { getDispositions } from "@/lib/api/dispositions";
import { isRangeInvalid, resolveRange } from "@/lib/date-range";
import {
  daysAgo,
  formatDate,
  formatShortDate,
  formatTHB,
  toDateInput,
} from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type { Dimensions, DispositionListResponse } from "@/types/api";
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
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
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

function toError(error: unknown, fallback: string): Error {
  return error instanceof Error ? error : new Error(fallback);
}

export default function DispositionsPage() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && READ_ROLES.includes(role);

  const [dimensions, setDimensions] = useState<Dimensions | null>(null);
  const [type, setType] = useState("");

  const [preset, setPreset] = useState<RangePreset>("year");
  const [customFrom, setCustomFrom] = useState(toDateInput(daysAgo(364)));
  const [customTo, setCustomTo] = useState(toDateInput(new Date()));

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [data, setData] = useState<DispositionListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<
    "date" | "chat_name" | "customer" | "type" | "amount"
  >("date");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  function handleSort(column: typeof sort, defaultDir: SortDir) {
    const next = nextSortState(sort, sortDir, column, defaultDir);
    setSort(next.sort);
    setSortDir(next.dir);
    setPage(1);
  }
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const customInvalid = isRangeInvalid(preset, customFrom, customTo);
  const [applied, setApplied] = useState(() => ({
    type: "",
    preset: "year" as RangePreset,
    customFrom: toDateInput(daysAgo(364)),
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
    type !== applied.type ||
    preset !== applied.preset ||
    (preset === "custom" &&
      (customFrom !== applied.customFrom || customTo !== applied.customTo));

  function applyFilters() {
    if (customInvalid) return;
    setApplied({ type, preset, customFrom, customTo });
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

    getDispositions(
      {
        type: applied.type,
        from: range.from,
        to: range.to,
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
        setError(toError(err, "ไม่สามารถโหลดรายการแชทที่ไม่ปิดการขายได้"));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [allowed, applied, limit, page, range, reloadKey, sort, sortDir]);

  if (!allowed) {
    return (
      <div id="dispositions-div-1" data-testid="dispositions-div-1" className="space-y-4">
        <PageHeader
          title="แชทที่ไม่ปิดการขาย"
          description="รายการแชทที่คุยแล้วไม่จบยอด สำหรับ owner, admin, manager และ viewer"
        />
        <NoAccess
          title="ไม่มีสิทธิ์ดูรายการนี้"
          description="รายการแชทที่ไม่ปิดการขายเปิดให้ owner, admin, manager และ viewer"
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
    const defaultFrom = toDateInput(daysAgo(364));
    const defaultTo = toDateInput(new Date());
    setType("");
    setPreset("year");
    setCustomFrom(defaultFrom);
    setCustomTo(defaultTo);
    setApplied({
      type: "",
      preset: "year",
      customFrom: defaultFrom,
      customTo: defaultTo,
    });
    resetPage();
  }

  const activeChips: ActiveFilterChip[] = [];
  if (applied.type) {
    const match = (dimensions?.disposition_types ?? []).find(
      (o) => o.code === applied.type,
    );
    activeChips.push({
      key: "type",
      label: `ประเภท: ${match ? match.label_th : applied.type}`,
      onClear: () => {
        setType("");
        setApplied((prev) => ({ ...prev, type: "" }));
        resetPage();
      },
    });
  }

  return (
    <div id="dispositions-div-2" data-testid="dispositions-div-2" className="space-y-4">
      <PageHeader
        title="แชทที่ไม่ปิดการขาย"
        description="แชทที่คุยแล้วไม่จบยอด พร้อมสาเหตุและยอดเงินที่เกี่ยวข้อง"
        actions={
          <div className="flex items-center gap-2">
            <ExportMenu
              module="dispositions"
              params={{
                from: range?.from || undefined,
                to: range?.to || undefined,
                type: applied.type || undefined,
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
        id="dispositions-filter-bar"
        loading={loading}
        dirty={filterDirty}
        onApply={applyFilters}
        onReset={resetAllFilters}
        activeCount={type ? 1 : 0}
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
          <div className="min-w-0 space-y-1 sm:col-span-2">
            <span className="text-[13px] font-medium text-muted-foreground">ประเภท</span>
            <FilterSelect
              value={type}
              onChange={(value) => {
                setType(value);
                resetPage();
              }}
              placeholder="ทั้งหมด"
              disabled={!dimensions}
              className="h-9 w-full sm:w-full sm:min-w-0"
              options={(dimensions?.disposition_types ?? []).map((option) => ({
                value: option.code,
                label: option.label_th,
              }))}
            />
          </div>
        }
      />

      {range && (
        <p id="dispositions-p-1" data-testid="dispositions-p-1" className="text-xs text-muted-foreground">
          ช่วงวันที่: {formatDate(range.from)} - {formatDate(range.to)} · บางรายการเป็นช่วงเวลา (เช่น &ldquo;ต.ค. 2569&rdquo;) แทนวันที่เจาะจง
        </p>
      )}

      {customInvalid && (
        <Alert data-testid="dispositions-Alert-1" id="dispositions-Alert-1" className="dispositions-Alert-1" variant="warning">
          <RiErrorWarningLine data-testid="dispositions-RiErrorWarningLine-1" id="dispositions-RiErrorWarningLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="dispositions-AlertTitle-1" id="dispositions-AlertTitle-1" className="dispositions-AlertTitle-1">ช่วงวันที่ไม่ถูกต้อง</AlertTitle>
          <AlertDescription data-testid="dispositions-AlertDescription-1" id="dispositions-AlertDescription-1" className="dispositions-AlertDescription-1">
            กรุณาเลือกวันที่เริ่มต้นและสิ้นสุดให้ถูกต้อง
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <LoadError
          error={error}
          notReadyPath="/api/v1/dispositions"
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      )}

      <Card data-testid="dispositions-Card-2" id="dispositions-Card-2" className="dispositions-Card-2">
        <CardHeader data-testid="dispositions-CardHeader-2" id="dispositions-CardHeader-2" className="dispositions-CardHeader-2">
          <CardTitle data-testid="dispositions-CardTitle-2" id="dispositions-CardTitle-2" className="dispositions-CardTitle-2">รายการแชทที่ไม่ปิดการขาย</CardTitle>
          <CardDescription data-testid="dispositions-CardDescription-2" id="dispositions-CardDescription-2" className="dispositions-CardDescription-2">
            ใช้ชื่อแชทตามที่ปรากฏในสมุดงานเดิม เพื่อให้ตามหาบทสนทนาได้
          </CardDescription>
        </CardHeader>
        <CardContent data-testid="dispositions-CardContent-2" id="dispositions-CardContent-2" className="space-y-4">
          <Table data-testid="dispositions-Table-1" id="dispositions-Table-1" className="dispositions-Table-1">
            <TableHeader data-testid="dispositions-TableHeader-1" id="dispositions-TableHeader-1" className="dispositions-TableHeader-1">
              <TableRow data-testid="dispositions-TableRow-1" id="dispositions-TableRow-1" className="dispositions-TableRow-1">
                <SortableHead loading={loading} id="dispositions-TableHead-1" label="วันที่" active={sort === "date"} dir={sortDir} onSort={() => handleSort("date", "desc")} />
                <SortableHead loading={loading} id="dispositions-TableHead-2" label="ชื่อแชท" active={sort === "chat_name"} dir={sortDir} onSort={() => handleSort("chat_name", "asc")} />
                <SortableHead loading={loading} id="dispositions-TableHead-3" label="ลูกค้า" active={sort === "customer"} dir={sortDir} onSort={() => handleSort("customer", "asc")} />
                <SortableHead loading={loading} id="dispositions-TableHead-4" label="ประเภท" active={sort === "type"} dir={sortDir} onSort={() => handleSort("type", "asc")} />
                <TableHead data-testid="dispositions-TableHead-5" id="dispositions-TableHead-5" className="dispositions-TableHead-5">รายละเอียด</TableHead>
                <SortableHead loading={loading} id="dispositions-TableHead-6" label="จำนวนเงิน" align="right" active={sort === "amount"} dir={sortDir} onSort={() => handleSort("amount", "desc")} />
              </TableRow>
            </TableHeader>
            <TableBody data-testid="dispositions-TableBody-1" id="dispositions-TableBody-1" className="dispositions-TableBody-1">
              {loading &&
                Array.from({ length: 6 }).map((_, index) => (
                  <TableRow data-testid="dispositions-TableRow-2" id={`dispositions-TableRow-2-${`skeleton-${index}`}`} className="dispositions-TableRow-2" key={`skeleton-${index}`}>
                    <TableCell data-testid="dispositions-TableCell-1" id={`dispositions-TableCell-1-${`skeleton-${index}`}`} className="dispositions-TableCell-1" colSpan={6}>
                      <Skeleton data-testid="dispositions-Skeleton-1" id={`dispositions-Skeleton-1-${`skeleton-${index}`}`} className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))}

              {!loading && !error && items.length === 0 && (
                <TableRow data-testid="dispositions-TableRow-3" id="dispositions-TableRow-3" className="dispositions-TableRow-3">
                  <TableCell data-testid="dispositions-TableCell-2" id="dispositions-TableCell-2"
                    colSpan={6}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    ไม่พบรายการที่ตรงกับเงื่อนไข
                  </TableCell>
                </TableRow>
              )}

              {!loading && items.map((disposition) => (
                <TableRow data-testid="dispositions-TableRow-4" id={`dispositions-TableRow-4-${disposition.id}`} className="dispositions-TableRow-4" key={disposition.id}>
                  <TableCell data-testid="dispositions-TableCell-3" id={`dispositions-TableCell-3-${disposition.id}`} className="whitespace-nowrap text-muted-foreground">
                    {disposition.occurred_on
                      ? formatShortDate(disposition.occurred_on)
                      : (disposition.period_text ?? "-")}
                  </TableCell>
                  <TableCell data-testid="dispositions-TableCell-4" id={`dispositions-TableCell-4-${disposition.id}`} className="max-w-[200px] truncate">
                    {disposition.raw_chat_name}
                  </TableCell>
                  <TableCell data-testid="dispositions-TableCell-5" id={`dispositions-TableCell-5-${disposition.id}`} className="max-w-[180px] truncate">
                    {disposition.customer_id && disposition.customer_name ? (
                      <Link data-testid="dispositions-Link-1" id={`dispositions-Link-1-${disposition.id}`}
                        href={`/customers/${disposition.customer_slug}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {disposition.customer_name}
                      </Link>
                    ) : (
                      <span id={`dispositions-span-1-${disposition.id}`} data-testid="dispositions-span-1" className="text-muted-foreground">ยังไม่ผูก</span>
                    )}
                  </TableCell>
                  <TableCell data-testid="dispositions-TableCell-6" id={`dispositions-TableCell-6-${disposition.id}`} className="dispositions-TableCell-6">
                    <Badge data-testid="dispositions-Badge-2" id={`dispositions-Badge-2-${disposition.id}`} className="dispositions-Badge-2 whitespace-nowrap" variant="outline">{disposition.type_label}</Badge>
                  </TableCell>
                  <TableCell data-testid="dispositions-TableCell-7" id={`dispositions-TableCell-7-${disposition.id}`} className="max-w-[320px]">
                    <span id={`dispositions-span-2-${disposition.id}`} data-testid="dispositions-span-2" className="line-clamp-2">{disposition.detail}</span>
                  </TableCell>
                  <TableCell data-testid="dispositions-TableCell-8" id={`dispositions-TableCell-8-${disposition.id}`} className="whitespace-nowrap text-right tabular-nums">
                    {disposition.amount_satang === null
                      ? "-"
                      : formatTHB(disposition.amount_satang)}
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
          />
        </CardContent>
      </Card>
    </div>
  );
}