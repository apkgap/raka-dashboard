"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RiRefreshLine } from "@remixicon/react";

import { ApiError } from "@/lib/api/client";
import { getCustomers } from "@/lib/api/customers";
import { getDimensions } from "@/lib/api/dimensions";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  formatCount,
  formatShortDate,
  formatTHB,
} from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type {
  CustomerListResponse,
  CustomerSort,
  Dimensions,
} from "@/types/api";
import { CustomerCreateSheet } from "@/components/customers/customer-create-sheet";
import { CustomerFlagBadge } from "@/components/customers/customer-flag";
import { FilterCard } from "@/components/dashboard/filter-card";
import { FilterSelect } from "@/components/dashboard/filter-select";
import { GradeBadge } from "@/components/dashboard/grade-badges";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { Pagination } from "@/components/dashboard/pagination";
import { SearchInput } from "@/components/dashboard/search-input";
import { PageHeader } from "@/components/layout/page-header";
import { CustomerStatsPanel } from "@/components/stats/customer-stats";
import { StatsPanel } from "@/components/stats/stats-panel";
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

  const debouncedQuery = useDebouncedValue(query);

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
        query: debouncedQuery,
        price_grade: priceGrade,
        talk_grade: talkGrade,
        urgency_grade: urgencyGrade,
        type: customerType,
        channel,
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
    channel,
    customerType,
    debouncedQuery,
    limit,
    page,
    priceGrade,
    reloadKey,
    sort,
    sortDir,
    talkGrade,
    urgencyGrade,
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

  return (
    <div id="customers-div-2" data-testid="customers-div-2" className="space-y-4">
      <PageHeader
        title="ลูกค้า"
        description="ค้นหา กรองตามเกรด และดูรายได้ตลอดชีพของลูกค้าแต่ละราย"
        actions={
          <>
            <CustomerCreateSheet
              disabled={!canWrite}
              onCreated={() => setReloadKey((value) => value + 1)}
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
          </>
        }
      />

      <FilterCard
        title="ตัวกรอง"
        description="กรองตามเงื่อนไขที่บันทึกไว้ในฐานข้อมูล เกรดเป็นรหัสจากสมุดงานเดิม"
        countLabel={data ? `${formatCount(total)} ราย` : undefined}
        activeCount={
          [query.trim(), priceGrade, talkGrade, urgencyGrade, customerType, channel].filter(
            Boolean,
          ).length
        }
        onReset={() => {
          setQuery("");
          setPriceGrade("");
          setTalkGrade("");
          setUrgencyGrade("");
          setCustomerType("");
          setChannel("");
          resetPage();
        }}
      >
        <SearchInput
          value={query}
          onChange={(value) => {
            setQuery(value);
            resetPage();
          }}
          placeholder="ค้นหาชื่อหรือเบอร์โทรลูกค้า"
        />

        <div id="customers-div-4" data-testid="customers-div-4" className="flex flex-wrap items-center gap-2">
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
            value={customerType}
            onChange={(value) => {
              setCustomerType(value);
              resetPage();
            }}
            placeholder="ประเภทลูกค้า: ทั้งหมด"
            disabled={!dimensions}
            options={(dimensions?.customer_types ?? []).map((option) => ({
              value: option.code,
              label: option.label_th,
            }))}
          />
          <FilterSelect
            value={channel}
            onChange={(value) => {
              setChannel(value);
              resetPage();
            }}
            placeholder="ช่องทางที่ชอบ: ทั้งหมด"
            disabled={!dimensions}
            options={(dimensions?.delivery_channels ?? []).map((option) => ({
              value: option.code,
              label: option.label_th,
            }))}
          />
          <FilterSelect
            value={sort}
            onChange={(value) => {
              setSort((value || "revenue") as CustomerSort);
              resetPage();
            }}
            placeholder="เรียงตาม"
            options={sortOptions}
            allowEmpty={false}
            className="sm:ml-auto sm:min-w-[200px]"
          />
        </div>

        {dimensionsError && (
          <LoadError
            error={dimensionsError}
            notReadyPath="/api/v1/dimensions"
          />
        )}
      </FilterCard>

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
          <Table data-testid="customers-Table-1" id="customers-Table-1" className="min-w-[760px]">
            <TableHeader data-testid="customers-TableHeader-1" id="customers-TableHeader-1" className="customers-TableHeader-1">
              <TableRow data-testid="customers-TableRow-1" id="customers-TableRow-1" className="customers-TableRow-1">
                <SortableHead id="customers-TableHead-1" label="ลูกค้า" active={sort === "name"} dir={sortDir} onSort={() => handleSort("name", "asc")} />
                <SortableHead id="customers-TableHead-2" label="การต่อรอง" active={sort === "price_grade"} dir={sortDir} onSort={() => handleSort("price_grade", "asc")} className="whitespace-nowrap" />
                <SortableHead id="customers-TableHead-3" label="การคุย" active={sort === "talk_grade"} dir={sortDir} onSort={() => handleSort("talk_grade", "asc")} className="whitespace-nowrap" />
                <SortableHead id="customers-TableHead-4" label="ความด่วน" active={sort === "urgency_grade"} dir={sortDir} onSort={() => handleSort("urgency_grade", "asc")} className="whitespace-nowrap" />
                <SortableHead id="customers-TableHead-5" label="ออเดอร์" align="right" active={sort === "orders"} dir={sortDir} onSort={() => handleSort("orders", "desc")} />
                <SortableHead id="customers-TableHead-6" label="รายได้" align="right" active={sort === "revenue"} dir={sortDir} onSort={() => handleSort("revenue", "desc")} />
                <SortableHead id="customers-TableHead-7" label="ซื้อล่าสุด" active={sort === "recent"} dir={sortDir} onSort={() => handleSort("recent", "desc")} className="hidden md:table-cell" />
                <TableHead data-testid="customers-TableHead-8" id="customers-TableHead-8" className="text-right">รายละเอียด</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody data-testid="customers-TableBody-1" id="customers-TableBody-1" className="customers-TableBody-1">
              {loading &&
                !data &&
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

              {items.map((customer) => (
                <TableRow data-testid="customers-TableRow-4" id={`customers-TableRow-4-${customer.id}`} className="customers-TableRow-4" key={customer.id}>
                  <TableCell data-testid="customers-TableCell-3" id={`customers-TableCell-3-${customer.id}`} className="min-w-[180px]">
                    <div id={`customers-div-5-${customer.id}`} data-testid="customers-div-5" className="flex flex-wrap items-center gap-2">
                      <Link data-testid="customers-Link-1" id={`customers-Link-1-${customer.id}`}
                        href={`/customers/${customer.slug}`}
                        className="max-w-[220px] truncate font-medium underline-offset-4 hover:underline"
                      >
                        {customer.name}
                      </Link>
                      {customer.flag && <CustomerFlagBadge flag={customer.flag} />}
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