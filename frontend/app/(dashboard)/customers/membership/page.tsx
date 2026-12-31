"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RiArrowDownSLine, RiRefreshLine } from "@remixicon/react";

import { getCustomerMembership } from "@/lib/api/analytics";
import { formatCount, formatShortDate, formatTHB } from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type {
  CustomerMembershipReport,
  MembershipCustomerRow,
  MembershipTierCode,
} from "@/types/analytics";
import { BarsChart } from "@/components/charts/bars";
import { DonutShare } from "@/components/charts/donut";
import {
  MembershipScoreBadge,
  MembershipTierBadge,
} from "@/components/customers/membership-badge";
import {
  CompactFilterBar,
  type ActiveFilterChip,
} from "@/components/dashboard/compact-filter-bar";
import { ExportMenu } from "@/components/exports/export-menu";
import { FilterSelect } from "@/components/dashboard/filter-select";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { SearchInput } from "@/components/dashboard/search-input";
import { StatCard } from "@/components/dashboard/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EntitySheet } from "@/components/ui/entity-sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

const READ_ROLES = ["owner", "admin", "manager"];

const SUBTABS = [
  { id: "overview", label: "ภาพรวมระดับสมาชิก" },
  { id: "affinity", label: "หมวดสินค้าและแบรนด์" },
  { id: "actions", label: "ติดตามและต่อยอด" },
  { id: "directory", label: "รายชื่อและคะแนน" },
] as const;

type SubTabId = (typeof SUBTABS)[number]["id"];

const CATEGORY_LABELS: Record<string, string> = {
  keyboard: "คีย์บอร์ด",
  mouse: "เมาส์",
  mousepad: "แผ่นรองเมาส์",
  headset: "หูฟัง",
  keycap: "คีย์แคป",
  accessory: "อุปกรณ์เสริม",
  other: "อื่นๆ",
};

function catLabel(code: string): string {
  return CATEGORY_LABELS[code] ?? code;
}

function isSubTab(value: string | null): value is SubTabId {
  return SUBTABS.some((tab) => tab.id === value);
}

type DrilldownState = {
  title: string;
  description: string;
  customers: MembershipCustomerRow[];
};

export default function CustomerMembershipPage() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && READ_ROLES.includes(role);

  const [tab, setTab] = useState<SubTabId>("overview");
  const [data, setData] = useState<CustomerMembershipReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [drilldown, setDrilldown] = useState<DrilldownState | null>(null);

  // Directory filters
  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState("");
  const [segmentFilter, setSegmentFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [openMemberId, setOpenMemberId] = useState<number | null>(null);
  const [affinityCat, setAffinityCat] = useState<string>("all");

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("view");
    if (isSubTab(initial)) {
      setTab(initial);
    }
  }, []);

  function selectTab(next: SubTabId) {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === "overview") {
      url.searchParams.delete("view");
    } else {
      url.searchParams.set("view", next);
    }
    window.history.replaceState(null, "", url.toString());
  }

  useEffect(() => {
    if (!allowed) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getCustomerMembership(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result);
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err
              : new Error("โหลดข้อมูลประเมินสมาชิกลูกค้าไม่สำเร็จ"),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [allowed, reloadKey]);

  const dormantCustomers = useMemo(
    () =>
      (data?.customers ?? [])
        .filter((c) => c.segment === "ขาประจำหายหน้า")
        .sort((a, b) => (b.days_since_last ?? 0) - (a.days_since_last ?? 0)),
    [data],
  );

  const nearUpgradeCustomers = useMemo(
    () =>
      (data?.customers ?? [])
        .filter((c) => c.near_upgrade_tier !== "")
        .sort((a, b) => a.near_upgrade_gap_satang - b.near_upgrade_gap_satang),
    [data],
  );

  const filteredDirectory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.customers ?? []).filter((c) => {
      if (tierFilter && c.tier !== tierFilter) return false;
      if (segmentFilter && c.segment !== segmentFilter) return false;
      if (categoryFilter && c.top_category !== categoryFilter) return false;
      if (q) {
        const hay = `${c.name} ${c.social_name} ${c.top_brand} ${c.segment}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, search, tierFilter, segmentFilter, categoryFilter]);

  const tierCategoryDonut = useMemo(() => {
    if (!data) return [];
    const tiers: { key: MembershipTierCode; label: string }[] = [
      { key: "vip", label: "VIP" },
      { key: "gold", label: "Gold" },
      { key: "silver", label: "Silver" },
      { key: "member", label: "Member" },
    ];
    return tiers
      .map((t) => ({
        label: t.label,
        value: data.tier_categories
          .filter(
            (c) =>
              c.row === t.key && (affinityCat === "all" || c.col === affinityCat),
          )
          .reduce((sum, c) => sum + c.orders_count, 0),
      }))
      .filter((item) => item.value > 0);
  }, [affinityCat, data]);

  const priceCategoryDonut = useMemo(() => {
    if (!data) return [];
    const grades = ["A", "B", "C", "D", "E", "F"];
    return grades
      .map((g) => ({
        label: `เกรด ${g}`,
        value: data.price_grade_categories
          .filter(
            (c) =>
              c.row === g && (affinityCat === "all" || c.col === affinityCat),
          )
          .reduce((sum, c) => sum + c.orders_count, 0),
      }))
      .filter((item) => item.value > 0);
  }, [affinityCat, data]);

  const segmentOptions = useMemo(() => {
    const set = new Set((data?.customers ?? []).map((c) => c.segment));
    return [...set].sort().map((s) => ({ value: s, label: s }));
  }, [data]);

  const directoryTotalRevenue = useMemo(
    () => filteredDirectory.reduce((sum, c) => sum + c.revenue_satang, 0),
    [filteredDirectory],
  );

  const directoryTotalOrders = useMemo(
    () => filteredDirectory.reduce((sum, c) => sum + c.orders_count, 0),
    [filteredDirectory],
  );

  const directoryChips: ActiveFilterChip[] = [];
  if (tierFilter) {
    const labels: Record<string, string> = {
      vip: "VIP",
      gold: "Gold",
      silver: "Silver",
      member: "Member",
    };
    directoryChips.push({
      key: "tier",
      label: `ระดับ: ${labels[tierFilter] ?? tierFilter}`,
      onClear: () => setTierFilter(""),
    });
  }
  if (segmentFilter) {
    directoryChips.push({
      key: "segment",
      label: `กลุ่ม: ${segmentFilter}`,
      onClear: () => setSegmentFilter(""),
    });
  }
  if (categoryFilter) {
    directoryChips.push({
      key: "category",
      label: `หมวด: ${catLabel(categoryFilter)}`,
      onClear: () => setCategoryFilter(""),
    });
  }
  const directoryActiveCount = [tierFilter, segmentFilter, categoryFilter].filter(
    Boolean,
  ).length;

  if (!allowed) {
    return (
      <div data-testid="customers-membership-div-1" id="customers-membership-div-1" className="space-y-4">
        <PageHeader
          title="ประเมินสมาชิกลูกค้า"
          description="ระดับสมาชิก คะแนนคุณภาพ และพฤติกรรมการซื้อสินค้า"
        />
        <NoAccess
          title="ไม่มีสิทธิ์ดูหน้าประเมินสมาชิก"
          description="หน้านี้เปิดให้ owner, admin, manager และ viewer เท่านั้น"
        />
      </div>
    );
  }

  return (
    <div data-testid="customers-membership-div-2" id="customers-membership-div-2" className="space-y-4">
      <PageHeader
        title="ประเมินสมาชิกลูกค้า"
        description={
          data
            ? `เกณฑ์ระดับสมาชิก: Silver ≥ ${formatCount(data.thresholds.silver_baht)} บาท · Gold ≥ ${formatCount(data.thresholds.gold_baht)} บาท · VIP ≥ ${formatCount(data.thresholds.vip_baht)} บาท`
            : "ระดับสมาชิก คะแนนคุณภาพ ความถี่ในการซื้อ และความชอบหมวดสินค้า"
        }
        actions={
          <div
            id="customers-membership-header-actions"
            data-testid="customers-membership-header-actions"
            className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex sm:w-auto sm:items-center"
          >
            <Button
              id="customers-membership-header-list-btn"
              data-testid="customers-membership-header-list-btn"
              asChild
              variant="outline"
              size="sm"
              className="h-10 w-full px-4 text-sm sm:w-auto"
            >
              <Link href="/customers">รายชื่อลูกค้า</Link>
            </Button>
            <ExportMenu
              module="membership"
              className="h-10 shrink-0 gap-1.5 px-3 text-sm"
            />
            <Button
              id="customers-membership-header-refresh-btn"
              data-testid="customers-membership-header-refresh-btn"
              type="button"
              variant="outline"
              size="sm"
              className="h-10 shrink-0 px-4 text-sm"
              disabled={loading}
              onClick={() => setReloadKey((v) => v + 1)}
            >
              <RiRefreshLine
                data-icon="inline-start"
                className={loading ? "animate-spin" : undefined}
              />
              รีเฟรช
            </Button>
          </div>
        }
      />

      {/* Sub-navigation bar matching /reports style */}
      <nav data-testid="customers-membership-nav-1" id="customers-membership-nav-1"
        aria-label="หมวดย่อยประเมินสมาชิก"
        className="grid w-full grid-cols-2 gap-1 rounded-lg border bg-muted/40 p-1 sm:inline-flex sm:w-auto sm:flex-nowrap sm:items-center"
      >
        {SUBTABS.map((entry) => {
          const active = tab === entry.id;
          return (
            <button data-testid="customers-membership-button-1" id={`customers-membership-button-1-${entry.id}`}
              key={entry.id}
              type="button"
              onClick={() => selectTab(entry.id)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center justify-center rounded-md px-2.5 py-2 text-center text-xs font-medium leading-tight transition-colors sm:whitespace-nowrap sm:px-3 sm:py-1.5",
                active
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {entry.label}
            </button>
          );
        })}
      </nav>

      {error && (
        <LoadError
          error={error}
          notReadyPath="/api/v1/reports/customer-membership"
          onRetry={() => setReloadKey((v) => v + 1)}
        />
      )}

      {loading && !data && (
        <div data-testid="customers-membership-div-3" id="customers-membership-div-3" className="space-y-4">
          <div data-testid="customers-membership-div-4" id="customers-membership-div-4" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton data-testid="customers-membership-Skeleton-1" id={`customers-membership-Skeleton-1-${i}`} key={i} className={cn("h-28 w-full", i === 2 && "col-span-2 sm:col-span-1")} />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
          <Skeleton data-testid="customers-membership-Skeleton-2" id="customers-membership-Skeleton-2" className="h-72 w-full" />
        </div>
      )}

      {data && tab === "overview" && (
        <div data-testid="customers-membership-div-5" id="customers-membership-div-5" className="space-y-4">
          <div data-testid="customers-membership-div-6" id="customers-membership-div-6" className="space-y-3 sm:space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              <StatCard
                label="ลูกค้าทั้งหมด"
                value={formatCount(data.total_customers)}
                hint={`ซื้อจริง ${formatCount(data.buyers_count)} คน`}
              />
              <StatCard
                label="อัตราซื้อซ้ำ"
                value={`${data.repeat_rate_percent.toFixed(1)}%`}
                hint={`ขาประจำ ${formatCount(data.repeat_buyers_count)} คน`}
              />
              <div className="col-span-2 sm:col-span-1">
                <StatCard
                  label="รอบซื้อซ้ำเฉลี่ย"
                  value={
                    data.avg_days_between_orders !== null
                      ? `${data.avg_days_between_orders} วัน`
                      : "-"
                  }
                  hint="ระยะห่างเฉลี่ยของขาประจำ"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <StatCard
                label="ขาประจำหายหน้า"
                value={formatCount(data.dormant_repeat_count)}
                hint="ไม่ซื้อเกิน 60 วัน · ควรทักโปรโมชันดึงกลับ"
              />
              <StatCard
                label="ใกล้เลื่อนขั้น"
                value={formatCount(data.near_upgrade_count)}
                hint="ขาดยอดอีกนิดจะขึ้น Tier ถัดไป"
              />
            </div>
          </div>

          <div data-testid="customers-membership-div-7" id="customers-membership-div-7" className="grid gap-4 lg:grid-cols-2">
            <BarsChart
              title="จำนวนลูกค้าแยกตามระดับสมาชิก"
              description="คลิกที่แท่งเพื่อดูรายชื่อลูกค้าในระดับนั้น"
              rows={data.tiers.map((t) => ({
                label: t.label,
                values: [t.customers_count],
              }))}
              series={[{ label: "จำนวนลูกค้า", valueKind: "count" }]}
              sort="none"
              height="md"
              onRowClick={(label) => {
                const list = data.customers.filter((c) => c.tier_label === label);
                setDrilldown({
                  title: `ลูกค้าระดับ ${label}`,
                  description: `ทั้งหมด ${formatCount(list.length)} คน`,
                  customers: list,
                });
              }}
            />

            <DonutShare
              title="สัดส่วนรายได้ตามระดับสมาชิก"
              description="คลิกที่ชิ้นกราฟหรือชื่อระดับเพื่อดูรายชื่อลูกค้า"
              rows={data.tiers.map((t) => ({
                label: t.label,
                value: t.revenue_satang,
              }))}
              valueKind="baht"
              height="md"
              onSelect={(label) => {
                const list = data.customers.filter((c) => c.tier_label === label);
                setDrilldown({
                  title: `ลูกค้าระดับ ${label}`,
                  description: `ทั้งหมด ${formatCount(list.length)} คน`,
                  customers: list,
                });
              }}
            />
          </div>

          <BarsChart
            title="ความถี่ในการซื้อของลูกค้า"
            description="จำนวนลูกค้าแยกตามจำนวนออเดอร์ที่ปิดการขาย — คลิกที่แท่งเพื่อดูรายชื่อ"
            rows={data.frequency.map((f) => ({
              label: f.label,
              values: [f.customers_count],
            }))}
            series={[{ label: "จำนวนลูกค้า", valueKind: "count" }]}
            sort="none"
            height="md"
            onRowClick={(label) => {
              const bucket = data.frequency.find((f) => f.label === label);
              if (!bucket) return;
              const list = data.customers.filter((c) => {
                if (bucket.key === "0") return c.orders_count === 0;
                if (bucket.key === "1") return c.orders_count === 1;
                if (bucket.key === "2") return c.orders_count === 2;
                if (bucket.key === "3-4")
                  return c.orders_count >= 3 && c.orders_count <= 4;
                return c.orders_count >= 5;
              });
              setDrilldown({
                title: `ลูกค้าที่ซื้อ ${label}`,
                description: `ทั้งหมด ${formatCount(list.length)} คน`,
                customers: list,
              });
            }}
          />
        </div>
      )}

      {data && tab === "affinity" && (
        <div data-testid="customers-membership-div-8" id="customers-membership-div-8" className="space-y-4">
          <div
            id="customers-membership-affinity-tabs"
            data-testid="customers-membership-affinity-tabs"
            role="tablist"
            aria-label="เลือกหมวดสินค้า"
            className="flex gap-1.5 overflow-x-auto pb-1"
          >
            {["all", ...data.categories].map((cat) => {
              const active = affinityCat === cat;
              const label = cat === "all" ? "ทั้งหมด" : catLabel(cat);
              return (
                <button
                  id={`customers-membership-affinity-tab-${cat}`}
                  data-testid="customers-membership-affinity-tab"
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setAffinityCat(cat)}
                  className={
                    active
                      ? "shrink-0 rounded-full border border-primary bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground shadow-sm transition-colors"
                      : "shrink-0 rounded-full border border-border bg-muted/40 px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  }
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div id="customers-membership-affinity-donuts" data-testid="customers-membership-affinity-donuts" className="grid gap-4 lg:grid-cols-2">
            <DonutShare
              title={`ระดับสมาชิก · ${affinityCat === "all" ? "ทุกหมวด" : catLabel(affinityCat)}`}
              description="สัดส่วนออเดอร์ของ VIP / Gold / Silver / Member"
              rows={tierCategoryDonut}
              valueKind="count"
              height="md"
              emptyMessage="ยังไม่มีออเดอร์ในหมวดนี้"
            />
            <DonutShare
              title={`เกรดราคา · ${affinityCat === "all" ? "ทุกหมวด" : catLabel(affinityCat)}`}
              description="สัดส่วนลูกค้าจ่ายเต็ม (A–B) เทียบต่อราคา (D–E)"
              rows={priceCategoryDonut}
              valueKind="count"
              height="md"
              emptyMessage="ยังไม่มีข้อมูลเกรดราคาในหมวดนี้"
            />
          </div>

          <BarsChart
            title="แบรนด์ยอดนิยม (Brand Affinity)"
            description="แบรนด์ที่ลูกค้าซื้อบ่อยที่สุด — คลิกแท่งเพื่อดูรายชื่อลูกค้าสายแบรนด์นั้น"
            rows={data.brands.map((b) => ({
              label: b.brand,
              values: [b.customers_count],
            }))}
            series={[{ label: "จำนวนลูกค้า", valueKind: "count" }]}
            orientation="horizontal"
            labelWidth={120}
            height="lg"
            onRowClick={(brand) => {
              const list = data.customers.filter((c) => c.top_brand === brand);
              setDrilldown({
                title: `ลูกค้าสายแบรนด์ ${brand}`,
                description: `ทั้งหมด ${formatCount(list.length)} คน`,
                customers: list,
              });
            }}
          />
        </div>
      )}

      {data && tab === "actions" && (
        <div data-testid="customers-membership-div-9" id="customers-membership-div-9" className="space-y-4">
          <BarsChart
            title="เส้นทางซื้อซ้ำ (เปิดบิล → รอบถัดไป)"
            description="ลูกค้าที่ซื้อซ้ำมักเริ่มจากหมวดไหน แล้วกลับมาซื้อหมวดไหนต่อ — คลิกแท่งเพื่อดูรายชื่อลูกค้า"
            rows={data.cross_sell.map((cs) => ({
              label: `${catLabel(cs.first_category)} → ${catLabel(cs.next_category)}`,
              values: [cs.customers_count],
            }))}
            series={[{ label: "จำนวนลูกค้า", valueKind: "count" }]}
            orientation="horizontal"
            labelWidth={180}
            height="lg"
            onRowClick={(label) => {
              const row = data.cross_sell.find(
                (cs) =>
                  `${catLabel(cs.first_category)} → ${catLabel(cs.next_category)}` ===
                  label,
              );
              if (!row) return;
              const idSet = new Set(row.customer_ids ?? []);
              const list = data.customers.filter((c) => idSet.has(c.id));
              setDrilldown({
                title: `ลูกค้าที่ซื้อ ${label}`,
                description: `ทั้งหมด ${formatCount(list.length)} คน`,
                customers: list,
              });
            }}
          />

          <div data-testid="customers-membership-div-10" id="customers-membership-div-10" className="grid gap-4 lg:grid-cols-2">
            <Card data-testid="customers-membership-Card-1" id="customers-membership-Card-1" className="customers-membership-Card-1">
              <CardHeader data-testid="customers-membership-CardHeader-1" id="customers-membership-CardHeader-1" className="customers-membership-CardHeader-1">
                <CardTitle data-testid="customers-membership-CardTitle-1" id="customers-membership-CardTitle-1" className="text-base">
                  ขาประจำที่เงียบหายเกิน 60 วัน ({formatCount(dormantCustomers.length)})
                </CardTitle>
                <CardDescription data-testid="customers-membership-CardDescription-1" id="customers-membership-CardDescription-1" className="customers-membership-CardDescription-1">
                  ลูกค้าที่เคยซื้อ 2 ครั้งขึ้นไปแต่ไม่ได้ซื้อเกิน 60 วัน — เหมาะสำหรับทักเสนอของล็อตใหม่
                </CardDescription>
              </CardHeader>
              <CardContent data-testid="customers-membership-CardContent-1" id="customers-membership-CardContent-1" className="customers-membership-CardContent-1">
                {dormantCustomers.length === 0 ? (
                  <p data-testid="customers-membership-p-1" id="customers-membership-p-1" className="py-6 text-center text-sm text-muted-foreground">
                    ยังไม่มีขาประจำที่หายเกิน 60 วัน
                  </p>
                ) : (
                  <Table data-testid="customers-membership-Table-1" id="customers-membership-Table-1" className="customers-membership-Table-1">
                    <TableHeader data-testid="customers-membership-TableHeader-1" id="customers-membership-TableHeader-1" className="customers-membership-TableHeader-1">
                      <TableRow data-testid="customers-membership-TableRow-1" id="customers-membership-TableRow-1" className="customers-membership-TableRow-1">
                        <TableHead data-testid="customers-membership-TableHead-1" id="customers-membership-TableHead-1" className="customers-membership-TableHead-1">ลูกค้า</TableHead>
                        <TableHead data-testid="customers-membership-TableHead-2" id="customers-membership-TableHead-2" className="customers-membership-TableHead-2">ระดับ</TableHead>
                        <TableHead data-testid="customers-membership-TableHead-3" id="customers-membership-TableHead-3" className="customers-membership-TableHead-3">ชอบซื้อ</TableHead>
                        <TableHead data-testid="customers-membership-TableHead-4" id="customers-membership-TableHead-4" className="text-right">หายไป</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody data-testid="customers-membership-TableBody-1" id="customers-membership-TableBody-1" className="customers-membership-TableBody-1">
                      {dormantCustomers.slice(0, 20).map((c) => (
                        <TableRow data-testid="customers-membership-TableRow-2" id={`customers-membership-TableRow-2-${c.id}`} className="customers-membership-TableRow-2" key={c.id}>
                          <TableCell data-testid="customers-membership-TableCell-1" id={`customers-membership-TableCell-1-${c.id}`} className="font-medium">
                            <Link data-testid="customers-membership-Link-1" id={`customers-membership-Link-1-${c.id}`}
                              href={`/customers/${c.slug}`}
                              className="text-primary underline-offset-4 hover:underline"
                            >
                              {c.name}
                            </Link>
                          </TableCell>
                          <TableCell data-testid="customers-membership-TableCell-2" id={`customers-membership-TableCell-2-${c.id}`} className="customers-membership-TableCell-2">
                            <MembershipTierBadge tier={c.tier} />
                          </TableCell>
                          <TableCell data-testid="customers-membership-TableCell-3" id={`customers-membership-TableCell-3-${c.id}`} className="text-xs text-muted-foreground">
                            {c.top_category ? catLabel(c.top_category) : "-"}
                            {c.top_brand ? ` · ${c.top_brand}` : ""}
                          </TableCell>
                          <TableCell data-testid="customers-membership-TableCell-4" id={`customers-membership-TableCell-4-${c.id}`} className="whitespace-nowrap text-right tabular-nums text-muted-foreground">
                            {c.days_since_last !== null
                              ? `${c.days_since_last} วัน`
                              : "-"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card data-testid="customers-membership-Card-2" id="customers-membership-Card-2" className="customers-membership-Card-2">
              <CardHeader data-testid="customers-membership-CardHeader-2" id="customers-membership-CardHeader-2" className="customers-membership-CardHeader-2">
                <CardTitle data-testid="customers-membership-CardTitle-2" id="customers-membership-CardTitle-2" className="text-base">
                  ลูกค้าใกล้เลื่อนขั้น ({formatCount(nearUpgradeCustomers.length)})
                </CardTitle>
                <CardDescription data-testid="customers-membership-CardDescription-2" id="customers-membership-CardDescription-2" className="customers-membership-CardDescription-2">
                  ลูกค้าที่มียอดสะสมขาดอีกไม่มากจะขึ้น Tier ถัดไป — ใช้ปิดการขายพ่วงได้
                </CardDescription>
              </CardHeader>
              <CardContent data-testid="customers-membership-CardContent-2" id="customers-membership-CardContent-2" className="customers-membership-CardContent-2">
                {nearUpgradeCustomers.length === 0 ? (
                  <p data-testid="customers-membership-p-2" id="customers-membership-p-2" className="py-6 text-center text-sm text-muted-foreground">
                    ยังไม่มีลูกค้าที่ใกล้เลื่อนขั้นในช่วงนี้
                  </p>
                ) : (
                  <Table data-testid="customers-membership-Table-2" id="customers-membership-Table-2" className="customers-membership-Table-2">
                    <TableHeader data-testid="customers-membership-TableHeader-2" id="customers-membership-TableHeader-2" className="customers-membership-TableHeader-2">
                      <TableRow data-testid="customers-membership-TableRow-3" id="customers-membership-TableRow-3" className="customers-membership-TableRow-3">
                        <TableHead data-testid="customers-membership-TableHead-5" id="customers-membership-TableHead-5" className="customers-membership-TableHead-5">ลูกค้า</TableHead>
                        <TableHead data-testid="customers-membership-TableHead-6" id="customers-membership-TableHead-6" className="customers-membership-TableHead-6">ปัจจุบัน → ถัดไป</TableHead>
                        <TableHead data-testid="customers-membership-TableHead-7" id="customers-membership-TableHead-7" className="text-right">ขาดอีก</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody data-testid="customers-membership-TableBody-2" id="customers-membership-TableBody-2" className="customers-membership-TableBody-2">
                      {nearUpgradeCustomers.slice(0, 20).map((c) => (
                        <TableRow data-testid="customers-membership-TableRow-4" id={`customers-membership-TableRow-4-${c.id}`} className="customers-membership-TableRow-4" key={c.id}>
                          <TableCell data-testid="customers-membership-TableCell-5" id={`customers-membership-TableCell-5-${c.id}`} className="font-medium">
                            <Link data-testid="customers-membership-Link-2" id={`customers-membership-Link-2-${c.id}`}
                              href={`/customers/${c.slug}`}
                              className="text-primary underline-offset-4 hover:underline"
                            >
                              {c.name}
                            </Link>
                          </TableCell>
                          <TableCell data-testid="customers-membership-TableCell-6" id={`customers-membership-TableCell-6-${c.id}`} className="whitespace-nowrap text-xs">
                            <MembershipTierBadge tier={c.tier} /> →{" "}
                            <span data-testid="customers-membership-span-1" id={`customers-membership-span-1-${c.id}`} className="font-medium">
                              {c.near_upgrade_tier}
                            </span>
                          </TableCell>
                          <TableCell data-testid="customers-membership-TableCell-7" id={`customers-membership-TableCell-7-${c.id}`} className="whitespace-nowrap text-right font-medium tabular-nums">
                            {formatTHB(c.near_upgrade_gap_satang)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {data && tab === "directory" && (
        <Card data-testid="customers-membership-Card-3" id="customers-membership-Card-3" className="customers-membership-Card-3">
          <CardHeader data-testid="customers-membership-CardHeader-3" id="customers-membership-CardHeader-3" className="customers-membership-CardHeader-3">
            <CardTitle data-testid="customers-membership-CardTitle-3" id="customers-membership-CardTitle-3" className="text-base">
              รายชื่อลูกค้าพร้อมคะแนนประเมิน ({formatCount(filteredDirectory.length)})
            </CardTitle>
            <CardDescription data-testid="customers-membership-CardDescription-3" id="customers-membership-CardDescription-3" className="customers-membership-CardDescription-3">
              คะแนน 0–100 คำนวณจาก มูลค่าและความถี่ (40) + เกรดการคุย/ราคา (30) + ความเร่งด่วน (15) + วินัยจ่ายเงิน (15)
            </CardDescription>
          </CardHeader>
          <CardContent data-testid="customers-membership-CardContent-3" id="customers-membership-CardContent-3" className="space-y-4">
            <CompactFilterBar
              id="customers-membership-filter-bar"
              className="border-border/70 bg-muted/25 p-2.5 sm:p-3 dark:bg-background/40"
              activeCount={directoryActiveCount}
              chips={directoryChips}
              onApply={() => {
                // Directory filtering is reactive on local state.
              }}
              onReset={() => {
                setSearch("");
                setTierFilter("");
                setSegmentFilter("");
                setCategoryFilter("");
              }}
              searchSlot={
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="ค้นหาชื่อ แบรนด์ หรือกลุ่ม..."
                />
              }
              filterFields={
                <>
                  <div className="min-w-0 space-y-1">
                    <span className="text-[13px] font-medium text-muted-foreground">ระดับสมาชิก</span>
                    <FilterSelect
                      value={tierFilter}
                      onChange={setTierFilter}
                      placeholder="ทุกระดับสมาชิก"
                      className="h-9 w-full sm:w-full sm:min-w-0"
                      options={[
                        { value: "vip", label: "VIP" },
                        { value: "gold", label: "Gold" },
                        { value: "silver", label: "Silver" },
                        { value: "member", label: "Member" },
                      ]}
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <span className="text-[13px] font-medium text-muted-foreground">กลุ่มคำแนะนำ</span>
                    <FilterSelect
                      value={segmentFilter}
                      onChange={setSegmentFilter}
                      placeholder="ทุกกลุ่มคำแนะนำ"
                      className="h-9 w-full sm:w-full sm:min-w-0"
                      options={segmentOptions}
                    />
                  </div>
                  <div className="min-w-0 space-y-1 sm:col-span-2">
                    <span className="text-[13px] font-medium text-muted-foreground">หมวดสินค้า</span>
                    <FilterSelect
                      value={categoryFilter}
                      onChange={setCategoryFilter}
                      placeholder="ทุกหมวดสินค้า"
                      className="h-9 w-full sm:w-full sm:min-w-0"
                      options={data.categories.map((c) => ({
                        value: c,
                        label: catLabel(c),
                      }))}
                    />
                  </div>
                </>
              }
            />

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs text-muted-foreground tabular-nums">
              <span>
                แสดง {formatCount(filteredDirectory.length)} ราย
                {filteredDirectory.length > 100 ? " (ตารางแสดงสูงสุด 100 รายแรก)" : ""}
              </span>
              <span className="font-medium text-foreground">
                รวม {formatCount(directoryTotalOrders)} ออเดอร์ · ยอดซื้อรวม {formatTHB(directoryTotalRevenue)}
              </span>
            </div>

            {/* Mobile accordion directory */}
            <div id="customers-membership-dir-mobile" data-testid="customers-membership-dir-mobile" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:hidden">
              {filteredDirectory.slice(0, 100).length === 0 ? (
                <p id="customers-membership-dir-mobile-empty" data-testid="customers-membership-dir-mobile-empty" className="py-8 text-center text-sm text-muted-foreground">
                  ไม่พบลูกค้าที่ตรงกับเงื่อนไข
                </p>
              ) : (
                filteredDirectory.slice(0, 100).map((c) => {
                  const isOpen = openMemberId === c.id;
                  return (
                    <div
                      id={`customers-membership-member-card-${c.id}`}
                      data-testid="customers-membership-member-card"
                      key={c.id}
                      className={
                        isOpen
                          ? "overflow-hidden rounded-xl border border-primary/50 bg-card shadow-md transition-colors dark:border-border dark:bg-muted"
                          : "overflow-hidden rounded-xl border border-border bg-muted/40 shadow-sm transition-colors dark:border-border dark:bg-card"
                      }
                    >
                      <button
                        id={`customers-membership-member-toggle-${c.id}`}
                        data-testid="customers-membership-member-toggle"
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenMemberId(isOpen ? null : c.id)}
                        className="flex w-full min-w-0 items-center justify-between gap-2 p-3 text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div id={`customers-membership-member-main-${c.id}`} data-testid="customers-membership-member-main" className="min-w-0 flex-1 space-y-1.5">
                          <div id={`customers-membership-member-top-${c.id}`} data-testid="customers-membership-member-top" className="flex items-center justify-between gap-2">
                            <span id={`customers-membership-member-name-${c.id}`} data-testid="customers-membership-member-name" className="truncate text-sm font-medium text-foreground">
                              {c.name}
                            </span>
                            <span id={`customers-membership-member-rev-${c.id}`} data-testid="customers-membership-member-rev" className="shrink-0 whitespace-nowrap text-xs font-semibold tabular-nums text-foreground">
                              {formatTHB(c.revenue_satang)}
                            </span>
                          </div>
                          <div id={`customers-membership-member-badges-${c.id}`} data-testid="customers-membership-member-badges" className="flex flex-wrap items-center gap-1.5">
                            <MembershipTierBadge tier={c.tier} />
                            <MembershipScoreBadge score={c.score} />
                          </div>
                        </div>
                        <RiArrowDownSLine
                          id={`customers-membership-member-chevron-${c.id}`}
                          data-testid="customers-membership-member-chevron"
                          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                          aria-hidden="true"
                        />
                      </button>

                      {isOpen && (
                        <div id={`customers-membership-member-body-${c.id}`} data-testid="customers-membership-member-body" className="space-y-2.5 border-t border-border/80 bg-muted/30 px-3 pb-3 pt-2.5 text-xs dark:border-border dark:bg-background/60">
                          <div id={`customers-membership-member-grid-${c.id}`} data-testid="customers-membership-member-grid" className="grid grid-cols-2 gap-2">
                            <div className="customers-membership-member-seg" id={`customers-membership-member-seg-${c.id}`} data-testid="customers-membership-member-seg">
                              <span id={`customers-membership-member-seg-lbl-${c.id}`} data-testid="customers-membership-member-seg-lbl" className="block text-muted-foreground">กลุ่ม</span>
                              <span id={`customers-membership-member-seg-val-${c.id}`} data-testid="customers-membership-member-seg-val" className="font-medium text-foreground">{c.segment || "-"}</span>
                            </div>
                            <div className="customers-membership-member-ord" id={`customers-membership-member-ord-${c.id}`} data-testid="customers-membership-member-ord">
                              <span id={`customers-membership-member-ord-lbl-${c.id}`} data-testid="customers-membership-member-ord-lbl" className="block text-muted-foreground">ออเดอร์</span>
                              <span id={`customers-membership-member-ord-val-${c.id}`} data-testid="customers-membership-member-ord-val" className="font-medium tabular-nums text-foreground">{formatCount(c.orders_count)} รายการ</span>
                            </div>
                            <div className="customers-membership-member-cat" id={`customers-membership-member-cat-${c.id}`} data-testid="customers-membership-member-cat">
                              <span id={`customers-membership-member-cat-lbl-${c.id}`} data-testid="customers-membership-member-cat-lbl" className="block text-muted-foreground">หมวด / แบรนด์</span>
                              <span id={`customers-membership-member-cat-val-${c.id}`} data-testid="customers-membership-member-cat-val" className="font-medium text-foreground">
                                {c.top_category ? catLabel(c.top_category) : "-"}
                                {c.top_brand ? ` · ${c.top_brand}` : ""}
                              </span>
                            </div>
                            <div className="customers-membership-member-last" id={`customers-membership-member-last-${c.id}`} data-testid="customers-membership-member-last">
                              <span id={`customers-membership-member-last-lbl-${c.id}`} data-testid="customers-membership-member-last-lbl" className="block text-muted-foreground">ซื้อล่าสุด</span>
                              <span id={`customers-membership-member-last-val-${c.id}`} data-testid="customers-membership-member-last-val" className="font-medium text-foreground">{c.last_order_day ? formatShortDate(c.last_order_day) : "-"}</span>
                            </div>
                          </div>
                          {c.due_satang > 0 && (
                            <Badge id={`customers-membership-member-due-${c.id}`} data-testid="customers-membership-member-due" variant="destructive" className="text-[10px]">
                              ค้างชำระ {formatTHB(c.due_satang)}
                            </Badge>
                          )}
                          <Button id={`customers-membership-member-open-${c.id}`} data-testid="customers-membership-member-open" asChild variant="secondary" size="sm" className="w-full font-medium">
                            <Link className="customers-membership-member-open-link" id={`customers-membership-member-open-link-${c.id}`} data-testid="customers-membership-member-open-link" href={`/customers/${c.slug}`}>
                              เปิดดูลูกค้า
                            </Link>
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop table */}
            <div id="customers-membership-dir-desktop" data-testid="customers-membership-dir-desktop" className="hidden lg:block">
            <Table data-testid="customers-membership-Table-3" id="customers-membership-Table-3" className="customers-membership-Table-3">
              <TableHeader data-testid="customers-membership-TableHeader-3" id="customers-membership-TableHeader-3" className="customers-membership-TableHeader-3">
                <TableRow data-testid="customers-membership-TableRow-5" id="customers-membership-TableRow-5" className="customers-membership-TableRow-5">
                  <TableHead data-testid="customers-membership-TableHead-8" id="customers-membership-TableHead-8" className="customers-membership-TableHead-8">ลูกค้า</TableHead>
                  <TableHead data-testid="customers-membership-TableHead-9" id="customers-membership-TableHead-9" className="customers-membership-TableHead-9">ระดับ</TableHead>
                  <TableHead data-testid="customers-membership-TableHead-10" id="customers-membership-TableHead-10" className="customers-membership-TableHead-10">คะแนน</TableHead>
                  <TableHead data-testid="customers-membership-TableHead-11" id="customers-membership-TableHead-11" className="customers-membership-TableHead-11">กลุ่ม</TableHead>
                  <TableHead data-testid="customers-membership-TableHead-12" id="customers-membership-TableHead-12" className="customers-membership-TableHead-12">หมวด / แบรนด์</TableHead>
                  <TableHead data-testid="customers-membership-TableHead-13" id="customers-membership-TableHead-13" className="text-right">ออเดอร์</TableHead>
                  <TableHead data-testid="customers-membership-TableHead-14" id="customers-membership-TableHead-14" className="text-right">ยอดซื้อรวม</TableHead>
                  <TableHead data-testid="customers-membership-TableHead-15" id="customers-membership-TableHead-15" className="text-right">ซื้อล่าสุด</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody data-testid="customers-membership-TableBody-3" id="customers-membership-TableBody-3" className="customers-membership-TableBody-3">
                {filteredDirectory.slice(0, 100).map((c) => (
                  <TableRow data-testid="customers-membership-TableRow-6" id={`customers-membership-TableRow-6-${c.id}`} className="customers-membership-TableRow-6" key={c.id}>
                    <TableCell data-testid="customers-membership-TableCell-8" id={`customers-membership-TableCell-8-${c.id}`} className="font-medium">
                      <Link data-testid="customers-membership-Link-3" id={`customers-membership-Link-3-${c.id}`}
                        href={`/customers/${c.slug}`}
                        className="text-primary underline-offset-4 hover:underline"
                      >
                        {c.name}
                      </Link>
                      {c.due_satang > 0 && (
                        <Badge data-testid="customers-membership-Badge-1" id={`customers-membership-Badge-1-${c.id}`} variant="destructive" className="ml-2 text-[10px]">
                          ค้าง {formatTHB(c.due_satang)}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell data-testid="customers-membership-TableCell-9" id={`customers-membership-TableCell-9-${c.id}`} className="customers-membership-TableCell-9">
                      <MembershipTierBadge tier={c.tier} />
                    </TableCell>
                    <TableCell data-testid="customers-membership-TableCell-10" id={`customers-membership-TableCell-10-${c.id}`} className="customers-membership-TableCell-10">
                      <MembershipScoreBadge score={c.score} />
                    </TableCell>
                    <TableCell data-testid="customers-membership-TableCell-11" id={`customers-membership-TableCell-11-${c.id}`} className="text-xs text-muted-foreground">
                      {c.segment}
                    </TableCell>
                    <TableCell data-testid="customers-membership-TableCell-12" id={`customers-membership-TableCell-12-${c.id}`} className="text-xs text-muted-foreground">
                      {c.top_category ? catLabel(c.top_category) : "-"}
                      {c.top_brand ? ` · ${c.top_brand}` : ""}
                    </TableCell>
                    <TableCell data-testid="customers-membership-TableCell-13" id={`customers-membership-TableCell-13-${c.id}`} className="text-right tabular-nums">
                      {formatCount(c.orders_count)}
                    </TableCell>
                    <TableCell data-testid="customers-membership-TableCell-14" id={`customers-membership-TableCell-14-${c.id}`} className="whitespace-nowrap text-right tabular-nums">
                      {formatTHB(c.revenue_satang)}
                    </TableCell>
                    <TableCell data-testid="customers-membership-TableCell-15" id={`customers-membership-TableCell-15-${c.id}`} className="whitespace-nowrap text-right text-xs text-muted-foreground">
                      {c.last_order_day ? formatShortDate(c.last_order_day) : "-"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <EntitySheet
        open={drilldown !== null}
        onOpenChange={(open) => {
          if (!open) setDrilldown(null);
        }}
        title={drilldown?.title ?? "รายชื่อลูกค้า"}
        description={drilldown?.description}
        size="lg"
        desktopCentered
        footer={{ cancelLabel: "ปิดหน้าต่าง" }}
      >
        {drilldown && drilldown.customers.length === 0 ? (
          <p data-testid="customers-membership-p-3" id="customers-membership-p-3" className="py-8 text-center text-sm text-muted-foreground">
            ไม่พบลูกค้าในกลุ่มนี้
          </p>
        ) : drilldown ? (
          <Table data-testid="customers-membership-Table-4" id="customers-membership-Table-4" className="customers-membership-Table-4">
            <TableHeader data-testid="customers-membership-TableHeader-4" id="customers-membership-TableHeader-4" className="customers-membership-TableHeader-4">
              <TableRow data-testid="customers-membership-TableRow-7" id="customers-membership-TableRow-7" className="customers-membership-TableRow-7">
                <TableHead data-testid="customers-membership-TableHead-16" id="customers-membership-TableHead-16" className="customers-membership-TableHead-16">ลูกค้า</TableHead>
                <TableHead data-testid="customers-membership-TableHead-17" id="customers-membership-TableHead-17" className="customers-membership-TableHead-17">ระดับ</TableHead>
                <TableHead data-testid="customers-membership-TableHead-18" id="customers-membership-TableHead-18" className="customers-membership-TableHead-18">คะแนน</TableHead>
                <TableHead data-testid="customers-membership-TableHead-19" id="customers-membership-TableHead-19" className="customers-membership-TableHead-19">กลุ่ม</TableHead>
                <TableHead data-testid="customers-membership-TableHead-20" id="customers-membership-TableHead-20" className="text-right">ออเดอร์</TableHead>
                <TableHead data-testid="customers-membership-TableHead-21" id="customers-membership-TableHead-21" className="text-right">ยอดซื้อรวม</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody data-testid="customers-membership-TableBody-4" id="customers-membership-TableBody-4" className="customers-membership-TableBody-4">
              {drilldown.customers.slice(0, 100).map((c) => (
                <TableRow data-testid="customers-membership-TableRow-8" id={`customers-membership-TableRow-8-${c.id}`} className="customers-membership-TableRow-8" key={c.id}>
                  <TableCell data-testid="customers-membership-TableCell-16" id={`customers-membership-TableCell-16-${c.id}`} className="font-medium">
                    <Link data-testid="customers-membership-Link-4" id={`customers-membership-Link-4-${c.id}`}
                      href={`/customers/${c.slug}`}
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      {c.name}
                    </Link>
                  </TableCell>
                  <TableCell data-testid="customers-membership-TableCell-17" id={`customers-membership-TableCell-17-${c.id}`} className="customers-membership-TableCell-17">
                    <MembershipTierBadge tier={c.tier} />
                  </TableCell>
                  <TableCell data-testid="customers-membership-TableCell-18" id={`customers-membership-TableCell-18-${c.id}`} className="customers-membership-TableCell-18">
                    <MembershipScoreBadge score={c.score} />
                  </TableCell>
                  <TableCell data-testid="customers-membership-TableCell-19" id={`customers-membership-TableCell-19-${c.id}`} className="text-xs text-muted-foreground">
                    {c.segment}
                  </TableCell>
                  <TableCell data-testid="customers-membership-TableCell-20" id={`customers-membership-TableCell-20-${c.id}`} className="text-right tabular-nums">
                    {formatCount(c.orders_count)}
                  </TableCell>
                  <TableCell data-testid="customers-membership-TableCell-21" id={`customers-membership-TableCell-21-${c.id}`} className="whitespace-nowrap text-right tabular-nums">
                    {formatTHB(c.revenue_satang)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
      </EntitySheet>
    </div>
  );
}
