"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RiErrorWarningLine, RiRefreshLine } from "@remixicon/react";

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
import { FilterCard } from "@/components/dashboard/filter-card";
import { FilterSelect } from "@/components/dashboard/filter-select";
import { GradeBadge } from "@/components/dashboard/grade-badges";
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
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

  // "ออเดอร์รวม" is the whole ledger: the same table, no date window, so a
  // search can reach an order older than the last 30 days.
  const [preset, setPreset] = useState<RangePreset>("30d");
  const [customFrom, setCustomFrom] = useState(toDateInput(daysAgo(29)));
  const [customTo, setCustomTo] = useState(toDateInput(new Date()));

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
      setPage(1);
    }
  }, [scope]);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  const [sort, setSort] = useState<
    | "order_no"
    | "date"
    | "customer"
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
    channel,
    debouncedQuery,
    scope,
    limit,
    page,
    priceGrade,
    range,
    reloadKey,
    sort,
    sortDir,
    source,
    status,
    talkGrade,
    urgencyGrade,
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
  const columnCount = canSeeMargin ? 11 : 10;
  const total = data?.total ?? 0;

  function resetPage() {
    setPage(1);
  }

  return (
    <div id="orders-div-2" data-testid="orders-div-2" className="space-y-4">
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
            <RiRefreshLine
              className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"}
            />
            รีเฟรช
          </Button>
        }
      />

      <FilterCard
        title="ตัวกรอง"
        description="วันที่อ้างอิงจากวันขาย และยอดขายเป็นยอดหลังต่อรองแล้ว"
        countLabel={data ? `${formatCount(total)} ออเดอร์` : undefined}
        activeCount={
          [
            query.trim(),
            status,
            priceGrade,
            talkGrade,
            urgencyGrade,
            channel,
            source,
          ].filter(Boolean).length
        }
        onReset={() => {
          setQuery("");
          setStatus("");
          setPriceGrade("");
          setTalkGrade("");
          setUrgencyGrade("");
          setChannel("");
          setSource("");
          resetPage();
        }}
      >
        <div id="orders-div-4" data-testid="orders-div-4" className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_auto]">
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

        <div id="orders-div-5" data-testid="orders-div-5" className="flex flex-wrap items-center gap-2">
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
          <p id="orders-p-1" data-testid="orders-p-1" className="text-xs text-muted-foreground">
            ช่วงวันที่: {formatDate(range.from)} - {formatDate(range.to)}
          </p>
        )}
      </FilterCard>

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
        <OrderStatsPanel range={scope === "all" ? {} : (range ?? {})} />
      </StatsPanel>

      <Card data-testid="orders-orders-screen-Card-2" id="orders-orders-screen-Card-2" className="orders-orders-screen-Card-2">
        <CardHeader data-testid="orders-orders-screen-CardHeader-2" id="orders-orders-screen-CardHeader-2" className="orders-orders-screen-CardHeader-2">
          <CardTitle data-testid="orders-orders-screen-CardTitle-2" id="orders-orders-screen-CardTitle-2" className="orders-orders-screen-CardTitle-2">รายการออเดอร์</CardTitle>
          <CardDescription data-testid="orders-orders-screen-CardDescription-2" id="orders-orders-screen-CardDescription-2" className="orders-orders-screen-CardDescription-2">
            แสดงชื่อลูกค้าและชื่อแชทแยกกัน เพื่อให้ตรงกับสมุดงานเดิม
          </CardDescription>
        </CardHeader>
        <CardContent data-testid="orders-orders-screen-CardContent-2" id="orders-orders-screen-CardContent-2" className="space-y-4">
          <Table data-testid="orders-orders-screen-Table-1" id="orders-orders-screen-Table-1" className="min-w-[880px]">
            <TableHeader data-testid="orders-orders-screen-TableHeader-1" id="orders-orders-screen-TableHeader-1" className="orders-orders-screen-TableHeader-1">
              <TableRow data-testid="orders-orders-screen-TableRow-1" id="orders-orders-screen-TableRow-1" className="orders-orders-screen-TableRow-1">
                <SortableHead id="orders-orders-screen-TableHead-1" label="เลขออเดอร์" active={sort === "order_no"} dir={sortDir} onSort={() => handleSort("order_no", "desc")} />
                <SortableHead id="orders-orders-screen-TableHead-2" label="วันที่ขาย" active={sort === "date"} dir={sortDir} onSort={() => handleSort("date", "desc")} className="hidden md:table-cell" />
                <SortableHead id="orders-orders-screen-TableHead-3" label="ลูกค้า / แชท" active={sort === "customer"} dir={sortDir} onSort={() => handleSort("customer", "asc")} />
                <SortableHead id="orders-orders-screen-TableHead-4" label="การต่อรอง" active={sort === "price_grade"} dir={sortDir} onSort={() => handleSort("price_grade", "asc")} className="whitespace-nowrap" />
                <SortableHead id="orders-orders-screen-TableHead-5" label="การคุย" active={sort === "talk_grade"} dir={sortDir} onSort={() => handleSort("talk_grade", "asc")} className="whitespace-nowrap" />
                <SortableHead id="orders-orders-screen-TableHead-6" label="ความด่วน" active={sort === "urgency_grade"} dir={sortDir} onSort={() => handleSort("urgency_grade", "asc")} className="whitespace-nowrap" />
                <TableHead data-testid="orders-orders-screen-TableHead-7" id="orders-orders-screen-TableHead-7" className="hidden lg:table-cell">ช่องทางส่ง</TableHead>
                <SortableHead id="orders-orders-screen-TableHead-8" label="จำนวน" align="right" active={sort === "qty"} dir={sortDir} onSort={() => handleSort("qty", "desc")} />
                <SortableHead id="orders-orders-screen-TableHead-9" label="รายได้" align="right" active={sort === "revenue"} dir={sortDir} onSort={() => handleSort("revenue", "desc")} />
                {canSeeMargin ? (
                  <SortableHead id="orders-orders-screen-TableHead-10" label="กำไร" align="right" active={sort === "profit"} dir={sortDir} onSort={() => handleSort("profit", "desc")} />
                ) : null}
                <SortableHead id="orders-orders-screen-TableHead-11" label="สถานะ" active={sort === "status"} dir={sortDir} onSort={() => handleSort("status", "asc")} />
              </TableRow>
            </TableHeader>
            <TableBody data-testid="orders-orders-screen-TableBody-1" id="orders-orders-screen-TableBody-1" className="orders-orders-screen-TableBody-1">
              {loading &&
                !data &&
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

              {items.map((order) => (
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
                  <TableCell data-testid="orders-orders-screen-TableCell-5" id={`orders-orders-screen-TableCell-5-${order.id}`} className="min-w-[200px]">
                    <Link data-testid="orders-orders-screen-Link-2" id={`orders-orders-screen-Link-2-${order.id}`}
                      href={`/customers/${order.customer_slug}`}
                      className="block max-w-[220px] truncate font-medium underline-offset-4 hover:underline"
                    >
                      {order.customer_name}
                    </Link>
                    <span id={`orders-span-1-${order.id}`} data-testid="orders-span-1" className="block max-w-[220px] truncate text-xs text-muted-foreground">
                      {order.chat_name ?? "-"}
                    </span>
                  </TableCell>
                  <TableCell data-testid="orders-orders-screen-TableCell-6" id={`orders-orders-screen-TableCell-6-${order.id}`} className="orders-orders-screen-TableCell-6">
                    <GradeBadge
                      kind="price"
                      id={`orders-grade-price-${order.id}`}
                      value={{ code: order.price_grade_code, label: null }}
                    />
                  </TableCell>
                  <TableCell data-testid="orders-orders-screen-TableCell-7" id={`orders-orders-screen-TableCell-7-${order.id}`} className="orders-orders-screen-TableCell-7">
                    <GradeBadge
                      kind="talk"
                      id={`orders-grade-talk-${order.id}`}
                      value={{ code: order.talk_grade_code, label: null }}
                    />
                  </TableCell>
                  <TableCell data-testid="orders-orders-screen-TableCell-8" id={`orders-orders-screen-TableCell-8-${order.id}`} className="orders-orders-screen-TableCell-8">
                    <GradeBadge
                      kind="urgency"
                      id={`orders-grade-urgency-${order.id}`}
                      value={{ code: order.urgency_grade_code, label: null }}
                    />
                  </TableCell>
                  <TableCell data-testid="orders-orders-screen-TableCell-9" id={`orders-orders-screen-TableCell-9-${order.id}`} className="hidden text-muted-foreground lg:table-cell">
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
                  <TableCell data-testid="orders-orders-screen-TableCell-13" id={`orders-orders-screen-TableCell-13-${order.id}`} className="orders-orders-screen-TableCell-13">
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