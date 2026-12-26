"use client";

import { useMemo, useState } from "react";
import {
  RiArrowRightSLine,
  RiGridLine,
  RiListCheck2,
  RiVipCrownLine,
} from "@remixicon/react";

import { BarsChart } from "@/components/charts/bars";
import {
  HeatmapCard,
  type HeatmapMatrix,
} from "@/components/charts/heatmap-card";
import { MembershipTierBadge } from "@/components/customers/membership-badge";
import { GradeBadge } from "@/components/dashboard/grade-badges";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  CustomerMembershipReport,
  MembershipCustomerRow,
  MembershipTierCode,
} from "@/types/analytics";

type AffinityMode = "summary" | "matrix";

const TIER_ORDER: MembershipTierCode[] = ["vip", "gold", "silver", "member"];

export type AffinityDrilldown = {
  title: string;
  description: string;
  customers: MembershipCustomerRow[];
};

export function AffinityTab({
  data,
  catLabel,
  tierCategoryMatrix,
  priceCategoryMatrix,
  onDrilldown,
}: {
  data: CustomerMembershipReport;
  catLabel: (code: string) => string;
  tierCategoryMatrix: HeatmapMatrix;
  priceCategoryMatrix: HeatmapMatrix;
  onDrilldown: (payload: AffinityDrilldown) => void;
}) {
  const [mode, setMode] = useState<AffinityMode>("summary");

  // 1. Per-tier top categories (derived directly from tier_categories orders_count)
  const tierSnapshots = useMemo(() => {
    const byTier = new Map<
      MembershipTierCode,
      { cat: string; orders: number; revenue: number }[]
    >();
    for (const tier of TIER_ORDER) {
      byTier.set(tier, []);
    }
    for (const cell of data.tier_categories) {
      const code = cell.row.toLowerCase() as MembershipTierCode;
      const bucket = byTier.get(code);
      if (bucket && cell.orders_count > 0) {
        bucket.push({
          cat: cell.col,
          orders: cell.orders_count,
          revenue: cell.revenue_satang,
        });
      }
    }

    return TIER_ORDER.map((tier) => {
      const items = (byTier.get(tier) ?? []).sort((a, b) => b.orders - a.orders);
      const totalOrders = items.reduce((sum, item) => sum + item.orders, 0);
      const summary = data.tiers.find((t) => t.tier === tier);
      return {
        tier,
        customersCount: summary?.customers_count ?? 0,
        totalOrders,
        topItems: items.slice(0, 3).map((item) => ({
          ...item,
          pct: totalOrders > 0 ? Math.round((item.orders / totalOrders) * 100) : 0,
        })),
      };
    }).filter((t) => t.customersCount > 0 || t.totalOrders > 0);
  }, [data.tier_categories, data.tiers]);

  // 2. Per-category dominant price grade & A-B (full price) vs D-F (negotiators)
  const categoryPricing = useMemo(() => {
    const byCat = new Map<
      string,
      { total: number; grades: Map<string, number> }
    >();
    for (const cell of data.price_grade_categories) {
      if (cell.orders_count <= 0) continue;
      const grade = cell.row.toUpperCase();
      const entry = byCat.get(cell.col) ?? {
        total: 0,
        grades: new Map<string, number>(),
      };
      entry.total += cell.orders_count;
      entry.grades.set(grade, (entry.grades.get(grade) ?? 0) + cell.orders_count);
      byCat.set(cell.col, entry);
    }

    return [...byCat.entries()]
      .map(([cat, entry]) => {
        let topGrade = "";
        let topCount = 0;
        let easyCount = 0;
        let bargainCount = 0;
        for (const [g, count] of entry.grades.entries()) {
          if (count > topCount) {
            topGrade = g;
            topCount = count;
          }
          if (g === "A" || g === "B") easyCount += count;
          if (g === "D" || g === "E" || g === "F") bargainCount += count;
        }
        return {
          cat,
          total: entry.total,
          topGrade,
          topPct: entry.total > 0 ? Math.round((topCount / entry.total) * 100) : 0,
          easyPct: entry.total > 0 ? Math.round((easyCount / entry.total) * 100) : 0,
          bargainPct:
            entry.total > 0 ? Math.round((bargainCount / entry.total) * 100) : 0,
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [data.price_grade_categories]);

  // 3. Top 8 brands sorted by customers_count
  const topBrands = useMemo(() => {
    const sorted = [...data.brands]
      .sort((a, b) => b.customers_count - a.customers_count)
      .slice(0, 8);
    const max = sorted[0]?.customers_count ?? 1;
    return sorted.map((b) => ({
      ...b,
      pct: Math.max(6, Math.round((b.customers_count / max) * 100)),
    }));
  }, [data.brands]);

  return (
    <div
      id="customers-affinity-root"
      data-testid="customers-affinity-root"
      className="flex flex-col gap-4"
    >
      <div
        id="customers-affinity-toolbar"
        data-testid="customers-affinity-toolbar"
        className="flex flex-wrap items-center justify-between gap-2"
      >
        <p
          id="customers-affinity-hint"
          data-testid="customers-affinity-hint"
          className="text-xs text-muted-foreground"
        >
          แตะแต่ละกลุ่มหรือแบรนด์เพื่อดูรายชื่อลูกค้าจริงได้ทันที
        </p>

        <div
          id="customers-affinity-switch"
          data-testid="customers-affinity-switch"
          role="group"
          aria-label="รูปแบบการแสดงผลหมวดสินค้า"
          className="inline-flex rounded-lg border bg-muted/50 p-0.5"
        >
          <button
            id="customers-affinity-mode-summary"
            data-testid="customers-affinity-mode-summary"
            type="button"
            onClick={() => setMode("summary")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              mode === "summary"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <RiListCheck2
              id="customers-affinity-icon-summary"
              data-testid="customers-affinity-icon-summary"
              className="h-3.5 w-3.5"
            />
            สรุปอ่านง่าย
          </button>
          <button
            id="customers-affinity-mode-matrix"
            data-testid="customers-affinity-mode-matrix"
            type="button"
            onClick={() => setMode("matrix")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              mode === "matrix"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <RiGridLine
              id="customers-affinity-icon-matrix"
              data-testid="customers-affinity-icon-matrix"
              className="h-3.5 w-3.5"
            />
            ตารางสีละเอียด
          </button>
        </div>
      </div>

      {mode === "summary" ? (
        <div
          id="customers-affinity-summary"
          data-testid="customers-affinity-summary"
          className="flex flex-col gap-4"
        >
          {/* 1. 3-second answer: What each membership tier buys */}
          <Card className="customers-affinity-card-tiers"
            id="customers-affinity-card-tiers"
            data-testid="customers-affinity-card-tiers"
          >
            <CardHeader
              id="customers-affinity-card-tiers-hd"
              data-testid="customers-affinity-card-tiers-hd"
              className="pb-3"
            >
              <CardTitle
                id="customers-affinity-card-tiers-title"
                data-testid="customers-affinity-card-tiers-title"
                className="text-base"
              >
                แต่ละระดับสมาชิกชอบซื้ออะไร
              </CardTitle>
              <CardDescription
                id="customers-affinity-card-tiers-desc"
                data-testid="customers-affinity-card-tiers-desc"
                className="text-xs"
              >
                ดูหมวดสินค้าอันดับ 1–3 ของแต่ละกลุ่ม เพื่อเลือกทักขายให้ตรงกลุ่ม
              </CardDescription>
            </CardHeader>
            <CardContent
              id="customers-affinity-card-tiers-bd"
              data-testid="customers-affinity-card-tiers-bd"
              className="grid gap-3 sm:grid-cols-2"
            >
              {tierSnapshots.map((snapshot) => {
                const top = snapshot.topItems[0];
                return (
                  <div
                    id={`customers-affinity-tier-${snapshot.tier}`}
                    data-testid="customers-affinity-tier-card"
                    key={snapshot.tier}
                    className="flex flex-col gap-3 rounded-xl border bg-muted/20 p-4"
                  >
                    <div
                      id={`customers-affinity-tier-hd-${snapshot.tier}`}
                      data-testid="customers-affinity-tier-hd"
                      className="flex items-center justify-between gap-2"
                    >
                      <MembershipTierBadge tier={snapshot.tier} />
                      <span
                        id={`customers-affinity-tier-cnt-${snapshot.tier}`}
                        data-testid="customers-affinity-tier-cnt"
                        className="text-xs text-muted-foreground tabular-nums"
                      >
                        {formatCount(snapshot.customersCount)} คน
                      </span>
                    </div>

                    {top ? (
                      <div
                        id={`customers-affinity-tier-top-${snapshot.tier}`}
                        data-testid="customers-affinity-tier-top"
                        className="flex flex-col gap-0.5"
                      >
                        <span
                          id={`customers-affinity-tier-top-label-${snapshot.tier}`}
                          data-testid="customers-affinity-tier-top-label"
                          className="text-xs text-muted-foreground"
                        >
                          ชอบซื้อมากสุด
                        </span>
                        <div
                          id={`customers-affinity-tier-top-row-${snapshot.tier}`}
                          data-testid="customers-affinity-tier-top-row"
                          className="flex items-baseline justify-between gap-2"
                        >
                          <span
                            id={`customers-affinity-tier-top-name-${snapshot.tier}`}
                            data-testid="customers-affinity-tier-top-name"
                            className="truncate text-lg font-semibold text-foreground"
                          >
                            {catLabel(top.cat)}
                          </span>
                          <span
                            id={`customers-affinity-tier-top-pct-${snapshot.tier}`}
                            data-testid="customers-affinity-tier-top-pct"
                            className="shrink-0 text-sm font-semibold tabular-nums text-foreground"
                          >
                            {top.pct}%
                          </span>
                        </div>
                      </div>
                    ) : (
                      <p
                        id={`customers-affinity-tier-empty-${snapshot.tier}`}
                        data-testid="customers-affinity-tier-empty"
                        className="text-xs text-muted-foreground"
                      >
                        ยังไม่มีประวัติการซื้อ
                      </p>
                    )}

                    {snapshot.topItems.length > 0 && (
                      <div
                        id={`customers-affinity-tier-bars-${snapshot.tier}`}
                        data-testid="customers-affinity-tier-bars"
                        className="flex flex-col gap-1.5 border-t pt-2.5"
                      >
                        {snapshot.topItems.map((item) => (
                          <button
                            id={`customers-affinity-tier-btn-${snapshot.tier}-${item.cat}`}
                            data-testid="customers-affinity-tier-btn"
                            key={item.cat}
                            type="button"
                            onClick={() => {
                              const list = data.customers.filter(
                                (c) =>
                                  c.tier === snapshot.tier &&
                                  c.top_category === item.cat,
                              );
                              const fallback = data.customers.filter(
                                (c) => c.tier === snapshot.tier,
                              );
                              onDrilldown({
                                title: `${snapshot.tier.toUpperCase()} · ${catLabel(item.cat)}`,
                                description:
                                  list.length > 0
                                    ? `ลูกค้าที่มีหมวดหลักเป็น ${catLabel(item.cat)} (${formatCount(list.length)} คน)`
                                    : `ลูกค้าระดับ ${snapshot.tier.toUpperCase()} ทั้งหมด (${formatCount(fallback.length)} คน)`,
                                customers: list.length > 0 ? list : fallback,
                              });
                            }}
                            className="group flex flex-col gap-1 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-accent"
                          >
                            <div
                              id={`customers-affinity-tier-bl-${snapshot.tier}-${item.cat}`}
                              data-testid="customers-affinity-tier-bl"
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <span
                                id={`customers-affinity-tier-bn-${snapshot.tier}-${item.cat}`}
                                data-testid="customers-affinity-tier-bn"
                                className="truncate font-medium text-foreground"
                              >
                                {catLabel(item.cat)}
                              </span>
                              <span
                                id={`customers-affinity-tier-bv-${snapshot.tier}-${item.cat}`}
                                data-testid="customers-affinity-tier-bv"
                                className="flex shrink-0 items-center gap-1 tabular-nums text-muted-foreground"
                              >
                                {formatCount(item.orders)} บิล · {item.pct}%
                                <RiArrowRightSLine
                                  id={`customers-affinity-tier-ba-${snapshot.tier}-${item.cat}`}
                                  data-testid="customers-affinity-tier-ba"
                                  className="h-3.5 w-3.5 opacity-50 transition-transform group-hover:translate-x-0.5"
                                />
                              </span>
                            </div>
                            <div
                              id={`customers-affinity-tier-bt-${snapshot.tier}-${item.cat}`}
                              data-testid="customers-affinity-tier-bt"
                              className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                            >
                              <div
                                id={`customers-affinity-tier-bf-${snapshot.tier}-${item.cat}`}
                                data-testid="customers-affinity-tier-bf"
                                className="h-full rounded-full bg-primary/80"
                                style={{ width: `${Math.max(4, item.pct)}%` }}
                              />
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* 2. Price sensitivity per category + 3. Top brands */}
          <div
            id="customers-affinity-bottom-grid"
            data-testid="customers-affinity-bottom-grid"
            className="grid gap-4 lg:grid-cols-2"
          >
            <Card className="customers-affinity-card-price"
              id="customers-affinity-card-price"
              data-testid="customers-affinity-card-price"
            >
              <CardHeader
                id="customers-affinity-card-price-hd"
                data-testid="customers-affinity-card-price-hd"
                className="pb-3"
              >
                <CardTitle
                  id="customers-affinity-card-price-title"
                  data-testid="customers-affinity-card-price-title"
                  className="text-base"
                >
                  หมวดไหนจ่ายเต็ม / หมวดไหนต่อราคา
                </CardTitle>
                <CardDescription
                  id="customers-affinity-card-price-desc"
                  data-testid="customers-affinity-card-price-desc"
                  className="text-xs"
                >
                  ดูเกรดราคาที่พบบ่อยที่สุดของแต่ละหมวดสินค้า
                </CardDescription>
              </CardHeader>
              <CardContent
                id="customers-affinity-card-price-bd"
                data-testid="customers-affinity-card-price-bd"
                className="flex flex-col gap-2"
              >
                {categoryPricing.length === 0 ? (
                  <p
                    id="customers-affinity-price-empty"
                    data-testid="customers-affinity-price-empty"
                    className="py-6 text-center text-sm text-muted-foreground"
                  >
                    ยังไม่มีข้อมูลเกรดราคา
                  </p>
                ) : (
                  categoryPricing.map((row) => (
                    <button
                      id={`customers-affinity-price-row-${row.cat}`}
                      data-testid="customers-affinity-price-row"
                      key={row.cat}
                      type="button"
                      onClick={() => {
                        const list = data.customers.filter(
                          (c) =>
                            c.top_category === row.cat &&
                            c.price_grade === row.topGrade,
                        );
                        const fallback = data.customers.filter(
                          (c) => c.top_category === row.cat,
                        );
                        onDrilldown({
                          title: `${catLabel(row.cat)} · เกรด ${row.topGrade || "-"}`,
                          description: `ทั้งหมด ${formatCount((list.length > 0 ? list : fallback).length)} คน`,
                          customers: list.length > 0 ? list : fallback,
                        });
                      }}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 p-3 text-left transition-colors hover:bg-accent"
                    >
                      <div
                        id={`customers-affinity-price-left-${row.cat}`}
                        data-testid="customers-affinity-price-left"
                        className="flex min-w-0 flex-col gap-0.5"
                      >
                        <span
                          id={`customers-affinity-price-name-${row.cat}`}
                          data-testid="customers-affinity-price-name"
                          className="truncate text-sm font-medium text-foreground"
                        >
                          {catLabel(row.cat)}
                        </span>
                        <span
                          id={`customers-affinity-price-sub-${row.cat}`}
                          data-testid="customers-affinity-price-sub"
                          className="text-xs tabular-nums text-muted-foreground"
                        >
                          จ่ายง่าย A–B {row.easyPct}% · ต่อราคา D–F {row.bargainPct}%
                        </span>
                      </div>
                      <div
                        id={`customers-affinity-price-right-${row.cat}`}
                        data-testid="customers-affinity-price-right"
                        className="flex shrink-0 items-center gap-2"
                      >
                        <GradeBadge
                          id={`customers-affinity-price-grade-${row.cat}`}
                          kind="price"
                          value={{ code: row.topGrade, label: `พบบ่อยสุด ${row.topPct}%` }}
                        />
                        <Badge
                          id={`customers-affinity-price-pct-${row.cat}`}
                          data-testid="customers-affinity-price-pct"
                          variant="secondary"
                          className="tabular-nums"
                        >
                          {formatCount(row.total)} บิล
                        </Badge>
                      </div>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="customers-affinity-card-brands"
              id="customers-affinity-card-brands"
              data-testid="customers-affinity-card-brands"
            >
              <CardHeader
                id="customers-affinity-card-brands-hd"
                data-testid="customers-affinity-card-brands-hd"
                className="pb-3"
              >
                <CardTitle
                  id="customers-affinity-card-brands-title"
                  data-testid="customers-affinity-card-brands-title"
                  className="text-base"
                >
                  แบรนด์ยอดนิยม (Top 8)
                </CardTitle>
                <CardDescription
                  id="customers-affinity-card-brands-desc"
                  data-testid="customers-affinity-card-brands-desc"
                  className="text-xs"
                >
                  แตะแบรนด์เพื่อดูรายชื่อลูกค้าสายแบรนด์นั้น
                </CardDescription>
              </CardHeader>
              <CardContent
                id="customers-affinity-card-brands-bd"
                data-testid="customers-affinity-card-brands-bd"
                className="flex flex-col gap-2"
              >
                {topBrands.length === 0 ? (
                  <p
                    id="customers-affinity-brand-empty"
                    data-testid="customers-affinity-brand-empty"
                    className="py-6 text-center text-sm text-muted-foreground"
                  >
                    ยังไม่มีข้อมูลแบรนด์
                  </p>
                ) : (
                  topBrands.map((b, idx) => (
                    <button
                      id={`customers-affinity-brand-row-${b.brand}`}
                      data-testid="customers-affinity-brand-row"
                      key={b.brand}
                      type="button"
                      onClick={() => {
                        const list = data.customers.filter(
                          (c) => c.top_brand === b.brand,
                        );
                        onDrilldown({
                          title: `ลูกค้าสายแบรนด์ ${b.brand}`,
                          description: `ทั้งหมด ${formatCount(list.length)} คน`,
                          customers: list,
                        });
                      }}
                      className="group flex flex-col gap-1.5 rounded-lg border bg-muted/20 p-2.5 text-left transition-colors hover:bg-accent"
                    >
                      <div
                        id={`customers-affinity-brand-hd-${b.brand}`}
                        data-testid="customers-affinity-brand-hd"
                        className="flex items-center justify-between gap-2 text-sm"
                      >
                        <span
                          id={`customers-affinity-brand-name-${b.brand}`}
                          data-testid="customers-affinity-brand-name"
                          className="flex min-w-0 items-center gap-2 font-medium text-foreground"
                        >
                          <span
                            id={`customers-affinity-brand-rank-${b.brand}`}
                            data-testid="customers-affinity-brand-rank"
                            className="w-4 shrink-0 text-xs tabular-nums text-muted-foreground"
                          >
                            {idx + 1}
                          </span>
                          <span
                            id={`customers-affinity-brand-txt-${b.brand}`}
                            data-testid="customers-affinity-brand-txt"
                            className="truncate"
                          >
                            {b.brand}
                          </span>
                        </span>
                        <span
                          id={`customers-affinity-brand-cnt-${b.brand}`}
                          data-testid="customers-affinity-brand-cnt"
                          className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground"
                        >
                          {formatCount(b.customers_count)} คน
                          <RiArrowRightSLine
                            id={`customers-affinity-brand-arw-${b.brand}`}
                            data-testid="customers-affinity-brand-arw"
                            className="h-3.5 w-3.5 opacity-50 transition-transform group-hover:translate-x-0.5"
                          />
                        </span>
                      </div>
                      <div
                        id={`customers-affinity-brand-bt-${b.brand}`}
                        data-testid="customers-affinity-brand-bt"
                        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                      >
                        <div
                          id={`customers-affinity-brand-bf-${b.brand}`}
                          data-testid="customers-affinity-brand-bf"
                          className="h-full rounded-full bg-primary/80"
                          style={{ width: `${b.pct}%` }}
                        />
                      </div>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : (
        <div
          id="customers-affinity-matrix"
          data-testid="customers-affinity-matrix"
          className="flex flex-col gap-4"
        >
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
              onDrilldown({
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
              onDrilldown({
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
              onDrilldown({
                title: `ลูกค้าสายแบรนด์ ${brand}`,
                description: `ทั้งหมด ${formatCount(list.length)} คน`,
                customers: list,
              });
            }}
          />
        </div>
      )}
    </div>
  );
}
