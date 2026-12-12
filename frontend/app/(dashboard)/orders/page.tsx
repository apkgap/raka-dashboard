"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, RefreshCw } from "lucide-react";

import { getDimensions } from "@/lib/api/dimensions";
import { getOrders, orderStatusValues } from "@/lib/api/orders";
import { isRangeInvalid, resolveRange } from "@/lib/date-range";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { daysAgo, formatCount, formatDate, formatShortDate, formatTHB, toDateInput } from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type {
  Dimensions,
  OrderListResponse,
  OrderStatus,
} from "@/types/api";
import {
  DateRangeFilter,
  type RangePreset,
} from "@/components/dashboard/date-range-filter";
import { FilterSelect } from "@/components/dashboard/filter-select";
import { GradeBadges } from "@/components/dashboard/grade-badges";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { orderStatusLabels, OrderStatusBadge } from "@/components/dashboard/order-status";
import { Pagination } from "@/components/dashboard/pagination";
import { SearchInput } from "@/components/dashboard/search-input";
import { PageHeader } from "@/components/layout/page-header";
import { OrderStatsPanel } from "@/components/stats/order-stats";
import { StatsPanel } from "@/components/stats/stats-panel";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

export default function OrdersPage() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && READ_ROLES.includes(role);

  const [dimensions, setDimensions] = useState<Dimensions | null>(null);

  const [query, setQuery] = useState("");
  const [priceGrade, setPriceGrade] = useState("");
  const [talkGrade, setTalkGrade] = useState("");
  const [urgencyGrade, setUrgencyGrade] = useState("");
  const [channel, setChannel] = useState("");
  const [source, setSource] = useState("");
  const [status, setStatus] = useState<OrderStatus | "">("");

  // "ออเดอร์รวม" is the whole ledger: the same table, no date window, so a
  // search can reach an order older than the last 30 days.
  const [scope, setScope] = useState<"range" | "all">("range");
  const [preset, setPreset] = useState<RangePreset>("30d");
  const [customFrom, setCustomFrom] = useState(toDateInput(daysAgo(29)));
  const [customTo, setCustomTo] = useState(toDateInput(new Date()));

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [data, setData] = useState<OrderListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const debouncedQuery = useDebouncedValue(query);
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

    getOrders(
      {
        query: debouncedQuery,
        from: scope === "all" ? undefined : range.from,
        to: scope === "all" ? undefined : range.to,
        price_grade: priceGrade,
        talk_grade: talkGrade,
        urgency_grade: urgencyGrade,
        channel,
        source,
        status,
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
    channel,
    debouncedQuery,
    scope,
    limit,
    page,
    priceGrade,
    range,
    reloadKey,
    source,
    status,
    talkGrade,
    urgencyGrade,
  ]);

  if (!allowed) {
    return (
      <div data-testid="orders-div-1" className="space-y-4">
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
  const total = data?.total ?? 0;

  function resetPage() {
    setPage(1);
  }

  return (
    <div data-testid="orders-div-2" className="space-y-4">
      <PageHeader
        title="ออเดอร์"
        description="ค้นหาและกรองออเดอร์ตามวันที่ สถานะ เกรด และช่องทาง"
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

      <Card>
        <CardHeader className="pb-4">
          <div data-testid="orders-div-3" className="flex flex-wrap items-center gap-2">
            <CardTitle>ตัวกรอง</CardTitle>
            {data && <Badge variant="outline">{formatCount(total)} ออเดอร์</Badge>}
          </div>
          <CardDescription>
            วันที่อ้างอิงจากวันขาย และยอดขายเป็นยอดหลังต่อรองแล้ว
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Tabs
            value={scope}
            onValueChange={(value) => {
              setScope(value === "all" ? "all" : "range");
              resetPage();
            }}
          >
            <TabsList className="h-auto w-full justify-start gap-1">
              <TabsTrigger value="range" className="text-xs">
                ออเดอร์ตามช่วงวันที่
              </TabsTrigger>
              <TabsTrigger value="all" className="text-xs">
                ออเดอร์รวม
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div data-testid="orders-div-4" className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_auto]">
            <SearchInput
              value={query}
              onChange={(value) => {
                setQuery(value);
                resetPage();
              }}
              placeholder="ค้นหาเลขออเดอร์ ชื่อแชท หรือชื่อลูกค้า"
            />
            {scope === "range" ? (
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
            ) : null}
          </div>

          <div data-testid="orders-div-5" className="flex flex-wrap gap-2">
            <FilterSelect
              value={status}
              onChange={(value) => {
                setStatus(value as OrderStatus | "");
                resetPage();
              }}
              placeholder="สถานะ: ทั้งหมด"
              options={orderStatusValues.map((value) => ({
                value,
                label: orderStatusLabels[value] ?? value,
              }))}
            />
            <FilterSelect
              value={priceGrade}
              onChange={(value) => {
                setPriceGrade(value);
                resetPage();
              }}
              placeholder="เกรดราคา: ทั้งหมด"
              disabled={!dimensions}
              options={(dimensions?.price_grades ?? []).map((grade) => ({
                value: grade.code,
                label: `${grade.code} - ${grade.label_th}`,
              }))}
            />
            <FilterSelect
              value={talkGrade}
              onChange={(value) => {
                setTalkGrade(value);
                resetPage();
              }}
              placeholder="เกรดการคุย: ทั้งหมด"
              disabled={!dimensions}
              options={(dimensions?.talk_grades ?? []).map((grade) => ({
                value: grade.code,
                label: `${grade.code} - ${grade.label_th}`,
              }))}
            />
            <FilterSelect
              value={urgencyGrade}
              onChange={(value) => {
                setUrgencyGrade(value);
                resetPage();
              }}
              placeholder="เกรดความเร่งด่วน: ทั้งหมด"
              disabled={!dimensions}
              options={(dimensions?.urgency_grades ?? []).map((grade) => ({
                value: grade.code,
                label: `${grade.code} - ${grade.label_th}`,
              }))}
            />
            <FilterSelect
              value={channel}
              onChange={(value) => {
                setChannel(value);
                resetPage();
              }}
              placeholder="ช่องทางส่ง: ทั้งหมด"
              disabled={!dimensions}
              options={(dimensions?.delivery_channels ?? []).map((option) => ({
                value: option.code,
                label: option.label_th,
              }))}
            />
            <FilterSelect
              value={source}
              onChange={(value) => {
                setSource(value);
                resetPage();
              }}
              placeholder="แหล่งที่มา: ทั้งหมด"
              disabled={!dimensions}
              options={(dimensions?.sales_sources ?? []).map((option) => ({
                value: option.code,
                label: option.label_th,
              }))}
            />
          </div>

          {range && (
            <p data-testid="orders-p-1" className="text-xs text-muted-foreground">
              ช่วงวันที่: {formatDate(range.from)} - {formatDate(range.to)}
            </p>
          )}
        </CardContent>
      </Card>

      {customInvalid && (
        <Alert variant="warning">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>ช่วงวันที่ไม่ถูกต้อง</AlertTitle>
          <AlertDescription>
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
        <OrderStatsPanel range={scope === "all" ? {} : (range ?? {})} />
      </StatsPanel>

      <Card>
        <CardHeader>
          <CardTitle>รายการออเดอร์</CardTitle>
          <CardDescription>
            แสดงชื่อลูกค้าและชื่อแชทแยกกัน เพื่อให้ตรงกับสมุดงานเดิม
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>เลขออเดอร์</TableHead>
                <TableHead className="hidden md:table-cell">วันที่ขาย</TableHead>
                <TableHead>ลูกค้า / แชท</TableHead>
                <TableHead>เกรด</TableHead>
                <TableHead className="hidden lg:table-cell">ช่องทางส่ง</TableHead>
                <TableHead className="hidden lg:table-cell">การชำระ</TableHead>
                <TableHead className="text-right">จำนวน</TableHead>
                <TableHead className="text-right">รายได้</TableHead>
                <TableHead className="text-right">กำไร</TableHead>
                <TableHead>สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading &&
                !data &&
                Array.from({ length: 6 }).map((_, index) => (
                  <TableRow key={`skeleton-${index}`}>
                    <TableCell colSpan={10}>
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))}

              {!loading && !error && items.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={10}
                    className="h-24 text-center text-sm text-muted-foreground"
                  >
                    ไม่พบออเดอร์ที่ตรงกับเงื่อนไข
                  </TableCell>
                </TableRow>
              )}

              {items.map((order) => (
                <TableRow key={order.id}>
                  <TableCell className="whitespace-nowrap font-medium">
                    <Link
                      href={`/orders/${order.id}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {order.order_no}
                    </Link>
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
                    {formatShortDate(order.sale_day)}
                  </TableCell>
                  <TableCell className="min-w-[200px]">
                    <Link
                      href={`/customers/${order.customer_id}`}
                      className="block max-w-[220px] truncate font-medium underline-offset-4 hover:underline"
                    >
                      {order.customer_name}
                    </Link>
                    <span data-testid="orders-span-1" className="block max-w-[220px] truncate text-xs text-muted-foreground">
                      {order.chat_name ?? "-"}
                    </span>
                  </TableCell>
                  <TableCell>
                    <GradeBadges
                      price={{ code: order.price_grade_code, label: null }}
                      talk={{ code: order.talk_grade_code, label: null }}
                      urgency={{
                        code: order.urgency_grade_code,
                        label: null,
                      }}
                    />
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">
                    {order.delivery_channel_label ?? "-"}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">
                    {order.payment_method_label ?? "-"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCount(order.qty_total)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {formatTHB(order.revenue_satang)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {formatTHB(order.profit_satang)}
                  </TableCell>
                  <TableCell>
                    <OrderStatusBadge status={order.status} />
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
            unit="ออเดอร์"
          />
        </CardContent>
      </Card>
    </div>
  );
}