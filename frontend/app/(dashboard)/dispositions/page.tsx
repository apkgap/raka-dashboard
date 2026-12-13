"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RiErrorWarningLine, RiRefreshLine } from "@remixicon/react";

import { getDimensions } from "@/lib/api/dimensions";
import { getDispositions } from "@/lib/api/dispositions";
import { isRangeInvalid, resolveRange } from "@/lib/date-range";
import {
  daysAgo,
  formatCount,
  formatDate,
  formatShortDate,
  formatTHB,
  toDateInput,
} from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type { Dimensions, DispositionListResponse } from "@/types/api";
import {
  DateRangeFilter,
  type RangePreset,
} from "@/components/dashboard/date-range-filter";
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
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const customInvalid = isRangeInvalid(preset, customFrom, customTo);

  const range = useMemo(() => {
    if (customInvalid) {
      return null;
    }
    return resolveRange(preset, customFrom, customTo);
  }, [customFrom, customInvalid, customTo, preset]);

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
        type,
        from: range.from,
        to: range.to,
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
  }, [allowed, limit, page, range, reloadKey, type]);

  if (!allowed) {
    return (
      <div data-testid="dispositions-div-1" className="space-y-4">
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

  return (
    <div data-testid="dispositions-div-2" className="space-y-4">
      <PageHeader
        title="แชทที่ไม่ปิดการขาย"
        description="แชทที่คุยแล้วไม่จบยอด พร้อมสาเหตุและยอดเงินที่เกี่ยวข้อง"
        actions={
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
        }
      />

      <Card>
        <CardHeader className="pb-4">
          <div data-testid="dispositions-div-3" className="flex flex-wrap items-center gap-2">
            <CardTitle>ตัวกรอง</CardTitle>
            {data && <Badge variant="outline">{formatCount(total)} รายการ</Badge>}
          </div>
          <CardDescription>
            บางรายการเป็นช่วงเวลา (เช่น &quot;ต.ค. 2026&quot;) แทนวันที่เจาะจง
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div data-testid="dispositions-div-4" className="flex flex-wrap items-center gap-2">
            <FilterSelect
              value={type}
              onChange={(value) => {
                setType(value);
                resetPage();
              }}
              placeholder="ประเภท: ทั้งหมด"
              disabled={!dimensions}
              options={(dimensions?.disposition_types ?? []).map((option) => ({
                value: option.code,
                label: option.label_th,
              }))}
            />
            <DateRangeFilter
              preset={preset}
              onPresetChange={(value) => {
                setPreset(value);
                resetPage();
              }}
              customFrom={customFrom}
              customTo={customTo}
              onCustomFromChange={(value) => {
                setCustomFrom(value);
                resetPage();
              }}
              onCustomToChange={(value) => {
                setCustomTo(value);
                resetPage();
              }}
              invalid={customInvalid}
            />
          </div>

          {range && (
            <p data-testid="dispositions-p-1" className="text-xs text-muted-foreground">
              ช่วงวันที่: {formatDate(range.from)} - {formatDate(range.to)}
            </p>
          )}
        </CardContent>
      </Card>

      {customInvalid && (
        <Alert variant="warning">
          <RiErrorWarningLine className="h-4 w-4" />
          <AlertTitle>ช่วงวันที่ไม่ถูกต้อง</AlertTitle>
          <AlertDescription>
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

      <Card>
        <CardHeader>
          <CardTitle>รายการแชทที่ไม่ปิดการขาย</CardTitle>
          <CardDescription>
            ใช้ชื่อแชทตามที่ปรากฏในสมุดงานเดิม เพื่อให้ตามหาบทสนทนาได้
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>วันที่</TableHead>
                <TableHead>ชื่อแชท</TableHead>
                <TableHead>ลูกค้า</TableHead>
                <TableHead>ประเภท</TableHead>
                <TableHead>รายละเอียด</TableHead>
                <TableHead className="text-right">จำนวนเงิน</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading &&
                !data &&
                Array.from({ length: 6 }).map((_, index) => (
                  <TableRow key={`skeleton-${index}`}>
                    <TableCell colSpan={6}>
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))}

              {!loading && !error && items.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    ไม่พบรายการที่ตรงกับเงื่อนไข
                  </TableCell>
                </TableRow>
              )}

              {items.map((disposition) => (
                <TableRow key={disposition.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {disposition.occurred_on
                      ? formatShortDate(disposition.occurred_on)
                      : (disposition.period_text ?? "-")}
                  </TableCell>
                  <TableCell className="max-w-[200px] truncate">
                    {disposition.raw_chat_name}
                  </TableCell>
                  <TableCell className="max-w-[180px] truncate">
                    {disposition.customer_id && disposition.customer_name ? (
                      <Link
                        href={`/customers/${disposition.customer_id}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {disposition.customer_name}
                      </Link>
                    ) : (
                      <span data-testid="dispositions-span-1" className="text-muted-foreground">ยังไม่ผูก</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{disposition.type_label}</Badge>
                  </TableCell>
                  <TableCell className="max-w-[320px]">
                    <span data-testid="dispositions-span-2" className="line-clamp-2">{disposition.detail}</span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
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