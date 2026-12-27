"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RiGridLine, RiRefreshLine, RiVipCrownLine } from "@remixicon/react";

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
import { HeatmapCard, type HeatmapMatrix } from "@/components/charts/heatmap-card";
import {
  MembershipScoreBadge,
  MembershipTierBadge,
} from "@/components/customers/membership-badge";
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

const READ_ROLES = ["owner", "admin", "manager", "viewer"];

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

  const tierCategoryMatrix = useMemo<HeatmapMatrix>(() => {
    if (!data) return { rows: [], cols: [], cells: [] };
    const tiers: { key: MembershipTierCode; label: string }[] = [
      { key: "vip", label: "VIP" },
      { key: "gold", label: "Gold" },
      { key: "silver", label: "Silver" },
      { key: "member", label: "Member" },
    ];
    return {
      rows: tiers,
      cols: data.categories.map((cat) => ({ key: cat, label: catLabel(cat) })),
      cells: data.tier_categories.map((cell) => ({
        row: cell.row,
        col: cell.col,
        orders_count: cell.orders_count,
        revenue_satang: cell.revenue_satang,
        label: `${cell.row.toUpperCase()} · ${catLabel(cell.col)}`,
        from: cell.row,
        to: cell.col,
      })),
    };
  }, [data]);

  const priceCategoryMatrix = useMemo<HeatmapMatrix>(() => {
    if (!data) return { rows: [], cols: [], cells: [] };
    const grades = ["A", "B", "C", "D", "E", "F"];
    return {
      rows: grades.map((g) => ({ key: g, label: `เกรด ${g}` })),
      cols: data.categories.map((cat) => ({ key: cat, label: catLabel(cat) })),
      cells: data.price_grade_categories.map((cell) => ({
        row: cell.row,
        col: cell.col,
        orders_count: cell.orders_count,
        revenue_satang: cell.revenue_satang,
        label: `เกรด ${cell.row} · ${catLabel(cell.col)}`,
        from: cell.row,
        to: cell.col,
      })),
    };
  }, [data]);

  const segmentOptions = useMemo(() => {
    const set = new Set((data?.customers ?? []).map((c) => c.segment));
    return [...set].sort().map((s) => ({ value: s, label: s }));
  }, [data]);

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
              className="h-10 w-full px-4 text-sm sm:h-8 sm:w-auto sm:px-3 sm:text-xs"
            >
              <Link href="/customers">รายชื่อลูกค้า</Link>
            </Button>
            <Button
              id="customers-membership-header-refresh-btn"
              data-testid="customers-membership-header-refresh-btn"
              type="button"
              variant="outline"
              size="sm"
              className="h-10 shrink-0 px-4 text-sm sm:h-8 sm:px-3 sm:text-xs"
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
          <div data-testid="customers-membership-div-4" id="customers-membership-div-4" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton data-testid="customers-membership-Skeleton-1" id={`customers-membership-Skeleton-1-${i}`} key={i} className="h-24 w-full" />
            ))}
          </div>
          <Skeleton data-testid="customers-membership-Skeleton-2" id="customers-membership-Skeleton-2" className="h-72 w-full" />
        </div>
      )}

      {data && tab === "overview" && (
        <div data-testid="customers-membership-div-5" id="customers-membership-div-5" className="space-y-4">
          <div data-testid="customers-membership-div-6" id="customers-membership-div-6" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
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
            <StatCard
              label="รอบซื้อซ้ำเฉลี่ย"
              value={
                data.avg_days_between_orders !== null
                  ? `${data.avg_days_between_orders} วัน`
                  : "-"
              }
              hint="ระยะห่างระหว่างออเดอร์ของขาประจำ"
            />
            <StatCard
              label="ขาประจำหายหน้า (> 60 วัน)"
              value={formatCount(data.dormant_repeat_count)}
              hint="ควรทักโปรโมชันดึงกลับมา"
            />
            <StatCard
              label="ใกล้เลื่อนขั้น"
              value={formatCount(data.near_upgrade_count)}
              hint="ขาดยอดอีกนิดจะขึ้น Tier ถัดไป"
            />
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
          <HeatmapCard
            title="ระดับสมาชิก × หมวดสินค้า"
            description="ลูกค้าแต่ละระดับชอบซื้ออุปกรณ์ประเภทไหน — คลิกช่องเพื่อดูรายชื่อลูกค้า"
            icon={<RiVipCrownLine className="h-4 w-4" />}
            layout="matrix"
            matrix={tierCategoryMatrix}
            grainOptions={[]}
            periodNoun="หมวด"
            onCellClick={(cell) => {
              const tierCode = cell.from;
              const catCode = cell.to;
              const list = data.customers.filter(
                (c) => c.tier === tierCode && c.top_category === catCode,
              );
              const fallback = data.customers.filter((c) => c.tier === tierCode);
              setDrilldown({
                title: `${cell.label}`,
                description:
                  list.length > 0
                    ? `ลูกค้าที่มีหมวดหลักเป็น ${catLabel(catCode)} (${formatCount(list.length)} คน)`
                    : `ลูกค้าระดับ ${tierCode.toUpperCase()} ทั้งหมด (${formatCount(fallback.length)} คน)`,
                customers: list.length > 0 ? list : fallback,
              });
            }}
          />

          <HeatmapCard
            title="เกรดราคา × หมวดสินค้า"
            description="ดูว่าหมวดไหนลูกค้าจ่ายราคาเต็ม (เกรด A–B) และหมวดไหนชอบต่อหนัก (เกรด D–E)"
            icon={<RiGridLine className="h-4 w-4" />}
            layout="matrix"
            matrix={priceCategoryMatrix}
            grainOptions={[]}
            periodNoun="หมวด"
            onCellClick={(cell) => {
              const grade = cell.from;
              const catCode = cell.to;
              const list = data.customers.filter(
                (c) => c.price_grade === grade && c.top_category === catCode,
              );
              const fallback = data.customers.filter(
                (c) => c.price_grade === grade,
              );
              setDrilldown({
                title: `${cell.label}`,
                description: `ทั้งหมด ${formatCount((list.length > 0 ? list : fallback).length)} คน`,
                customers: list.length > 0 ? list : fallback,
              });
            }}
          />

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
                              href={`/customers/${c.id}`}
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
                              href={`/customers/${c.id}`}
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
            <div data-testid="customers-membership-div-11" id="customers-membership-div-11" className="grid gap-2.5 rounded-lg border border-border/80 bg-muted/35 p-3 sm:grid-cols-2 lg:grid-cols-4 dark:border-zinc-700/80 dark:bg-zinc-900/85">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="ค้นหาชื่อ แบรนด์ หรือกลุ่ม..."
              />
              <FilterSelect
                value={tierFilter}
                onChange={setTierFilter}
                placeholder="ทุกระดับสมาชิก"
                options={[
                  { value: "vip", label: "VIP" },
                  { value: "gold", label: "Gold" },
                  { value: "silver", label: "Silver" },
                  { value: "member", label: "Member" },
                ]}
              />
              <FilterSelect
                value={segmentFilter}
                onChange={setSegmentFilter}
                placeholder="ทุกกลุ่มคำแนะนำ"
                options={segmentOptions}
              />
              <FilterSelect
                value={categoryFilter}
                onChange={setCategoryFilter}
                placeholder="ทุกหมวดสินค้า"
                options={data.categories.map((c) => ({
                  value: c,
                  label: catLabel(c),
                }))}
              />
            </div>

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
                        href={`/customers/${c.id}`}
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
                      href={`/customers/${c.id}`}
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
