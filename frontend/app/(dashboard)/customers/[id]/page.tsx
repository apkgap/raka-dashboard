"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiAwardLine,
  RiCalendarLine,
  RiChat3Line,
  RiFileList3Line,
  RiInboxLine,
  RiLineChartLine,
  RiMoneyDollarCircleLine,
  RiReceiptLine,
  RiRefreshLine,
  RiShoppingCartLine,
  RiUser3Line,
  RiWalletLine,
} from "@remixicon/react";

import { ApiError } from "@/lib/api/client";
import { getCustomer } from "@/lib/api/customers";
import { getDimensions } from "@/lib/api/dimensions";
import { useCustomerMetaFields } from "@/hooks/use-customer-meta-fields";
import {
  formatCount,
  formatDateTime,
  formatShortDate,
  formatTHB,
} from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
import { cn } from "@/lib/utils";
import type {
  Customer,
  CustomerDetailResponse,
  Dimensions,
} from "@/types/api";
import { ConditionChips } from "@/components/customers/condition-chips";
import { CustomerEditForm } from "@/components/customers/customer-edit-form";
import { CustomerFlagBadge } from "@/components/customers/customer-flag";
import { CustomerMetaEditor } from "@/components/customers/customer-meta-editor";
import { DeleteCustomerSheet } from "@/components/customers/delete-sheet";
import { TraitsEditor } from "@/components/customers/traits-editor";
import {
  OverallGradeBadge,
  OverallGradePill,
} from "@/components/dashboard/grade-badges";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import { OrderStatusBadge } from "@/components/dashboard/order-status";
import { StatCard } from "@/components/dashboard/stat-card";
import { PageHeader } from "@/components/layout/page-header";
import { CustomerDetailStats } from "@/components/stats/customer-detail-stats";
import { CustomerPurchaseHeatmap } from "@/components/stats/customer-purchase-heatmap";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EntitySheet } from "@/components/ui/entity-sheet";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const READ_ROLES = ["owner", "admin", "manager"];
const EDIT_ROLES = ["owner", "admin", "manager"];

const CUSTOMER_TABS = [
  { id: "overview", label: "ภาพรวม & ออเดอร์" },
  { id: "stats", label: "สถิติการซื้อ" },
  { id: "profile", label: "ข้อมูล & เงื่อนไข" },
  { id: "chats", label: "แชทที่เชื่อมไว้" },
] as const;

type CustomerTabId = (typeof CUSTOMER_TABS)[number]["id"];

function toError(error: unknown, fallback: string): Error {
  return error instanceof Error ? error : new Error(fallback);
}

function contactLine(customer: Customer): string {
  return [customer.phone, customer.email, customer.social_name]
    .filter((value): value is string => !!value)
    .join(" · ");
}

function CustomerSkeleton() {
  return (
    <div id="customers-id-div-1" data-testid="customers-id-div-1" className="space-y-4">
      <Skeleton data-testid="customers-id-Skeleton-1" id="customers-id-Skeleton-1" className="h-8 w-64" />
      <Skeleton data-testid="customers-id-Skeleton-2" id="customers-id-Skeleton-2" className="h-20 w-full" />
      <div id="customers-id-div-2" data-testid="customers-id-div-2" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton data-testid="customers-id-Skeleton-3" id={`customers-id-Skeleton-3-${index}`} key={index} className="h-24 w-full" />
        ))}
      </div>
      <Skeleton data-testid="customers-id-Skeleton-4" id="customers-id-Skeleton-4" className="h-64 w-full" />
    </div>
  );
}

export default function CustomerDetailPage() {
  const canSeeMargin = useCanSeeMargin();
  const params = useParams<{ id: string }>();
  const customerRef = decodeURIComponent((params.id ?? "").toString()).trim();
  const validId = customerRef.length > 0 && !/^\d+$/.test(customerRef);

  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && READ_ROLES.includes(role);
  const canEdit = !!role && EDIT_ROLES.includes(role);

  const [dimensions, setDimensions] = useState<Dimensions | null>(null);
  const [detail, setDetail] = useState<CustomerDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState<CustomerTabId>("overview");
  const [profileSheet, setProfileSheet] = useState<"info" | "meta" | "grade" | null>(null);
  const [openOrderId, setOpenOrderId] = useState<number | null>(null);

  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get("tab");
    if (raw && CUSTOMER_TABS.some((item) => item.id === raw)) {
      setTab(raw as CustomerTabId);
    }
  }, []);

  function handleTabChange(next: CustomerTabId) {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }

  const metaFields = useCustomerMetaFields(allowed);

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
    if (!allowed || !validId) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getCustomer(customerRef, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setDetail(result);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setDetail(null);
        setError(toError(err, "ไม่สามารถโหลดข้อมูลลูกค้าได้"));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [allowed, customerRef, reloadKey, validId]);

  function applyCustomer(update: Customer) {
    setDetail((current) =>
      current
        ? {
            ...current,
            customer: {
              ...update,
              meta: update.meta ?? current.customer.meta,
            },
          }
        : current,
    );
  }

  function handleCustomerSaved(customer: Customer) {
    applyCustomer(customer);
  }

  function handleTraitsSaved(customer: Customer) {
    applyCustomer(customer);
    setReloadKey((value) => value + 1);
  }

  if (!allowed) {
    return (
      <div id="customers-id-div-3" data-testid="customers-id-div-3" className="space-y-4">
        <PageHeader title="ข้อมูลลูกค้า" description="ลูกค้า 360 องศา" />
        <NoAccess
          title="ไม่มีสิทธิ์ดูลูกค้า"
          description="ข้อมูลลูกค้าเปิดให้ owner, admin, manager และ viewer เท่านั้น"
        />
      </div>
    );
  }

  if (!validId) {
    return (
      <div id="customers-id-div-4" data-testid="customers-id-div-4" className="space-y-4">
        <PageHeader title="ข้อมูลลูกค้า" description="ลูกค้า 360 องศา" />
        <LoadError error={new Error("รหัสลูกค้าไม่ถูกต้อง")} />
        <Button data-testid="customers-id-Button-1" id="customers-id-Button-1" className="customers-id-Button-1" asChild variant="outline">
          <Link data-testid="customers-id-Link-1" id="customers-id-Link-1" className="customers-id-Link-1" href="/customers">กลับไปรายชื่อลูกค้า</Link>
        </Button>
      </div>
    );
  }

  const customer = detail?.customer ?? null;
  const chatThreads = detail?.chat_threads ?? [];
  const orderHistory = detail?.orders ?? [];
  const dispositionList = detail?.dispositions ?? [];

  const conditionItems = customer
    ? [
        {
          label: "เพศ",
          value: customer.gender_label,
          code: customer.gender_code,
        },
        {
          label: "เกรดราคา",
          value: customer.price_grade_label,
          code: customer.price_grade_code,
        },
        {
          label: "เกรดความเร่งด่วน",
          value: customer.urgency_grade_label,
          code: customer.urgency_grade_code,
        },
        {
          label: "เกรดการคุย",
          value: customer.talk_grade_label,
          code: customer.talk_grade_code,
        },
        {
          label: "ประเภทลูกค้า",
          value: customer.customer_type_label,
          code: customer.customer_type_code,
        },
        {
          label: "ความสัมพันธ์",
          value: customer.relationship_label,
          code: customer.relationship_code,
        },
        {
          label: "ช่องทางที่ชอบ",
          value: customer.preferred_channel_label,
          code: customer.preferred_channel_code,
        },
      ]
    : [];

  return (
    <div id="customers-id-div-5" data-testid="customers-id-div-5" className="space-y-4">
      <PageHeader
        title={customer?.name ?? "ข้อมูลลูกค้า"}
        description={
          customer
            ? contactLine(customer) || "ยังไม่มีข้อมูลการติดต่อ"
            : "ลูกค้า 360 องศา: เงื่อนไข ประวัติซื้อ แชท และรายการปิดการขาย"
        }
        actions={
          <>
            {customer?.overall_grade && (
              <OverallGradeBadge
                id="customers-id-header-overall-grade"
                grade={customer.overall_grade}
                score={customer.overall_score}
                note={customer.overall_note}
                priceCode={customer.price_grade_code}
                talkCode={customer.talk_grade_code}
                urgencyCode={customer.urgency_grade_code}
              />
            )}
            {customer?.flag && <CustomerFlagBadge flag={customer.flag} />}
            {customer?.created_by_ai && (
              <span
                id="customers-id-ai-badge"
                data-testid="customers-id-ai-badge"
                className="inline-flex items-center rounded-md border border-primary/35 bg-primary/10 px-2 py-0.5 text-xs font-normal text-primary"
              >
                AI
              </span>
            )}
            {(customer?.relationship_code === "middle_admin" ||
              customer?.customer_type_code === "middle_admin") && (
              <span
                id="customers-id-middle-admin-badge"
                data-testid="customers-id-middle-admin-badge"
                title={
                  customer.notes ||
                  "แอดมินกลุ่มกลาง (ผ่านกลาง ไม่ได้ซื้อของเอง)"
                }
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[#35526B] bg-[#35526B] px-2 py-0.5 text-xs font-light text-[#F0F4F8] dark:border-[#3C4E5E] dark:bg-[#232D36] dark:text-[#D7E2EC]"
              >
                <span aria-hidden="true">🛡️</span>
                แอดมินกลาง
              </span>
            )}
            <Button asChild variant="ghost" size="sm">
              <Link href="/customers">รายชื่อลูกค้า</Link>
            </Button>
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
            {customer && role === "owner" && (
              <DeleteCustomerSheet
                customerSlug={customer.slug}
                customerName={customer.name}
                ordersCount={customer.orders_count}
              />
            )}
          </>
        }
      />

      {error && (
        <LoadError
          error={error}
          notReadyPath="/api/v1/customers/{id}"
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      )}

      {error instanceof ApiError && error.status === 404 && (
        <Button data-testid="customers-id-Button-2" id="customers-id-Button-2" className="customers-id-Button-2" asChild variant="outline">
          <Link data-testid="customers-id-Link-2" id="customers-id-Link-2" className="customers-id-Link-2" href="/customers">กลับไปรายชื่อลูกค้า</Link>
        </Button>
      )}

      {loading && !detail && <CustomerSkeleton />}

      {customer && (
        <>
          <div
            id="customers-id-tabs-1"
            data-testid="customers-id-tabs-1"
            role="tablist"
            aria-label="หมวดหมู่ข้อมูลลูกค้า"
            className="grid w-full grid-cols-2 gap-1.5 rounded-xl border border-border/80 bg-muted/40 p-1.5 sm:inline-flex sm:w-auto sm:flex-wrap dark:border-border dark:bg-card"
          >
            {CUSTOMER_TABS.map((item) => {
              const active = tab === item.id;
              const badgeCount =
                item.id === "overview"
                  ? orderHistory.length
                  : item.id === "chats"
                    ? chatThreads.length
                    : null;
              return (
                <button
                  id={`customers-id-tab-${item.id}`}
                  data-testid="customers-id-tab"
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleTabChange(item.id)}
                  className={cn(
                    "inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors sm:w-auto sm:px-3.5 sm:text-sm",
                    active
                      ? "bg-background text-foreground shadow-sm dark:bg-accent"
                      : "text-muted-foreground hover:bg-background/60 hover:text-foreground dark:hover:bg-accent",
                  )}
                >
                  {item.label}
                  {badgeCount !== null && (
                    <span
                      id={`customers-id-tab-count-${item.id}`}
                      data-testid="customers-id-tab-count"
                      className={cn(
                        "rounded-md px-1.5 py-0.5 text-[11px] tabular-nums",
                        active
                          ? "bg-muted text-foreground dark:bg-card"
                          : "bg-background/70 text-muted-foreground dark:bg-muted",
                      )}
                    >
                      {formatCount(badgeCount)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {tab === "profile" && (
            <div id="customers-id-panel-profile" data-testid="customers-id-panel-profile" className="space-y-3">
              <div id="customers-id-profile-cta-grid" data-testid="customers-id-profile-cta-grid" className="grid grid-cols-1 gap-3">
                <button
                  id="customers-id-cta-info"
                  data-testid="customers-id-cta-info"
                  type="button"
                  onClick={() => setProfileSheet("info")}
                  className="flex w-full min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-border bg-card p-4 text-left shadow-sm transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-border dark:bg-card"
                >
                  <span id="customers-id-cta-info-icon-wrap" data-testid="customers-id-cta-info-icon-wrap" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-muted/50 text-foreground">
                    <RiUser3Line id="customers-id-cta-info-icon" data-testid="customers-id-cta-info-icon" className="h-5 w-5" />
                  </span>
                  <div id="customers-id-cta-info-body" data-testid="customers-id-cta-info-body" className="min-w-0 flex-1">
                    <p id="customers-id-cta-info-title" data-testid="customers-id-cta-info-title" className="font-semibold text-foreground">
                      ข้อมูลลูกค้า
                    </p>
                    <p id="customers-id-cta-info-desc" data-testid="customers-id-cta-info-desc" className="truncate text-xs text-muted-foreground">
                      {[customer.name, customer.phone, customer.social_name].filter(Boolean).join(" · ") || "แตะเพื่อดูหรือแก้ไขข้อมูลติดต่อ"}
                    </p>
                  </div>
                  <RiArrowRightSLine id="customers-id-cta-info-arrow" data-testid="customers-id-cta-info-arrow" className="h-5 w-5 shrink-0 text-muted-foreground" />
                </button>

                <button
                  id="customers-id-cta-meta"
                  data-testid="customers-id-cta-meta"
                  type="button"
                  onClick={() => setProfileSheet("meta")}
                  className="flex w-full min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-border bg-card p-4 text-left shadow-sm transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-border dark:bg-card"
                >
                  <span id="customers-id-cta-meta-icon-wrap" data-testid="customers-id-cta-meta-icon-wrap" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-muted/50 text-foreground">
                    <RiFileList3Line id="customers-id-cta-meta-icon" data-testid="customers-id-cta-meta-icon" className="h-5 w-5" />
                  </span>
                  <div id="customers-id-cta-meta-body" data-testid="customers-id-cta-meta-body" className="min-w-0 flex-1">
                    <p id="customers-id-cta-meta-title" data-testid="customers-id-cta-meta-title" className="font-semibold text-foreground">
                      ข้อมูลเพิ่มเติม
                    </p>
                    <p id="customers-id-cta-meta-desc" data-testid="customers-id-cta-meta-desc" className="truncate text-xs text-muted-foreground">
                      {metaFields.fields.length > 0
                        ? `กรอกแล้ว ${customer.meta.length} / ${metaFields.fields.length} ช่อง`
                        : "แตะเพื่อดูหรือแก้ไขข้อมูลเพิ่มเติม"}
                    </p>
                  </div>
                  <RiArrowRightSLine id="customers-id-cta-meta-arrow" data-testid="customers-id-cta-meta-arrow" className="h-5 w-5 shrink-0 text-muted-foreground" />
                </button>

                <button
                  id="customers-id-cta-grade"
                  data-testid="customers-id-cta-grade"
                  type="button"
                  onClick={() => setProfileSheet("grade")}
                  className="flex w-full min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-border bg-card p-4 text-left shadow-sm transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-border dark:bg-card"
                >
                  <span id="customers-id-cta-grade-icon-wrap" data-testid="customers-id-cta-grade-icon-wrap" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-muted/50 text-foreground">
                    <RiAwardLine id="customers-id-cta-grade-icon" data-testid="customers-id-cta-grade-icon" className="h-5 w-5" />
                  </span>
                  <div id="customers-id-cta-grade-body" data-testid="customers-id-cta-grade-body" className="min-w-0 flex-1">
                    <p id="customers-id-cta-grade-title" data-testid="customers-id-cta-grade-title" className="font-semibold text-foreground">
                      เกรดลูกค้า
                    </p>
                    <p id="customers-id-cta-grade-desc" data-testid="customers-id-cta-grade-desc" className="truncate text-xs text-muted-foreground">
                      {customer.overall_note ?? "แตะเพื่อประเมินการต่อรอง การคุย และความด่วน"}
                    </p>
                  </div>
                  {customer.overall_grade && (
                    <span id="customers-id-cta-grade-badge" data-testid="customers-id-cta-grade-badge" className="shrink-0">
                      <OverallGradePill
                        id="customers-id-cta-overall-grade"
                        grade={customer.overall_grade}
                      />
                    </span>
                  )}
                  <RiArrowRightSLine id="customers-id-cta-grade-arrow" data-testid="customers-id-cta-grade-arrow" className="h-5 w-5 shrink-0 text-muted-foreground" />
                </button>
              </div>

              <EntitySheet
                open={profileSheet === "info"}
                onOpenChange={(open) => {
                  if (!open) setProfileSheet(null);
                }}
                title="ข้อมูลลูกค้า"
                description="แก้ไขชื่อ เบอร์โทร โซเชียล และหมายเหตุของลูกค้า"
                size="lg"
                desktopCentered
                footer={{ cancelLabel: "ปิด" }}
              >
                <CustomerEditForm
                  customer={customer}
                  canEdit={canEdit}
                  onSaved={handleCustomerSaved}
                />
              </EntitySheet>

              <EntitySheet
                open={profileSheet === "meta"}
                onOpenChange={(open) => {
                  if (!open) setProfileSheet(null);
                }}
                title="ข้อมูลเพิ่มเติม"
                description="ฟิลด์เพิ่มเติมที่บันทึกไว้สำหรับลูกค้ารายนี้"
                size="lg"
                desktopCentered
                footer={{ cancelLabel: "ปิด" }}
              >
                <CustomerMetaEditor
                  customer={customer}
                  fields={metaFields.fields}
                  loading={metaFields.loading}
                  error={metaFields.error}
                  canEdit={canEdit}
                  onRetry={metaFields.reload}
                  onSaved={handleCustomerSaved}
                />
              </EntitySheet>

              <EntitySheet
                open={profileSheet === "grade"}
                onOpenChange={(open) => {
                  if (!open) setProfileSheet(null);
                }}
                title="เกรดลูกค้า"
                description="เกรดรวมคิดจาก การต่อรอง 45% · การคุย 35% · ความด่วน 20%"
                size="lg"
                desktopCentered
                footer={{ cancelLabel: "ปิด" }}
              >
                <div id="customers-id-sheet-grade-body" data-testid="customers-id-sheet-grade-body" className="space-y-4">
                  <Card data-testid="customers-id-Card-1" id="customers-id-Card-1" className="customers-id-Card-1">
                    <CardHeader data-testid="customers-id-CardHeader-1" id="customers-id-CardHeader-1" className="customers-id-CardHeader-1">
                      <div id="customers-id-div-6" data-testid="customers-id-div-6" className="flex flex-wrap items-center gap-2">
                        <CardTitle data-testid="customers-id-CardTitle-1" id="customers-id-CardTitle-1" className="customers-id-CardTitle-1">เงื่อนไขลูกค้า 7 ด้าน</CardTitle>
                        <Badge data-testid="customers-id-Badge-1" id="customers-id-Badge-1" className="customers-id-Badge-1" variant="secondary">
                          ที่มา: {customer.traits_source ?? "ไม่มีข้อมูล"}
                        </Badge>
                        {customer.traits_updated_at && (
                          <span id="customers-id-span-1" data-testid="customers-id-span-1" className="text-xs text-muted-foreground">
                            อัปเดต {formatDateTime(customer.traits_updated_at)}
                          </span>
                        )}
                      </div>
                      <CardDescription data-testid="customers-id-CardDescription-1" id="customers-id-CardDescription-1" className="customers-id-CardDescription-1">
                        แสดงชื่อเงื่อนไขพร้อมรหัสที่บันทึกไว้ในฐานข้อมูล
                      </CardDescription>
                    </CardHeader>
                    <CardContent data-testid="customers-id-CardContent-1" id="customers-id-CardContent-1" className="space-y-3">
                      {customer.overall_grade && (
                        <div
                          id="customers-id-overall-grade"
                          data-testid="customers-id-overall-grade"
                          className="flex flex-wrap items-center gap-2 rounded-md border border-border/70 bg-muted/40 px-3 py-2 text-xs"
                        >
                          <OverallGradeBadge
                            id="customers-id-overall-grade-badge"
                            grade={customer.overall_grade}
                            score={customer.overall_score}
                            note={customer.overall_note}
                            priceCode={customer.price_grade_code}
                            talkCode={customer.talk_grade_code}
                            urgencyCode={customer.urgency_grade_code}
                          />
                          <span id="customers-id-overall-grade-note" data-testid="customers-id-overall-grade-note" className="text-muted-foreground">
                            {customer.overall_note ??
                              "เกรดรวมคิดจาก การต่อรอง 45% · การคุย 35% · ความด่วน 20%"}
                          </span>
                        </div>
                      )}
                      <ConditionChips conditions={conditionItems} />
                      <Separator data-testid="customers-id-Separator-1" id="customers-id-Separator-1" className="customers-id-Separator-1" />
                      <div id="customers-id-div-7" data-testid="customers-id-div-7" className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
                        <p id="customers-id-p-1" className="customers-id-p-1" data-testid="customers-id-p-1">
                          แชทที่เชื่อมไว้: {formatCount(customer.chat_threads_count)}{" "}
                          รายการ
                        </p>
                        <p id="customers-id-p-2" className="customers-id-p-2" data-testid="customers-id-p-2">
                          รายการปิดการขาย: {formatCount(customer.dispositions_count)}{" "}
                          รายการ
                        </p>
                        {customer.flag_note && (
                          <p id="customers-id-p-3" data-testid="customers-id-p-3" className="sm:col-span-2">
                            หมายเหตุ flag: {customer.flag_note}
                          </p>
                        )}
                        {customer.sales_channel && (
                          <p id="customers-id-p-4" data-testid="customers-id-p-4" className="sm:col-span-2">
                            ช่องทางที่ขาย: {customer.sales_channel}
                          </p>
                        )}
                        {customer.notes && (
                          <p id="customers-id-p-5" data-testid="customers-id-p-5" className="sm:col-span-2">บันทึก: {customer.notes}</p>
                        )}
                        {customer.social_url && (
                          <p id="customers-id-p-6" data-testid="customers-id-p-6" className="sm:col-span-2">
                            โซเชียล:{" "}
                            <a id="customers-id-a-1" data-testid="customers-id-a-1"
                              href={customer.social_url}
                              target="_blank"
                              rel="noreferrer"
                              className="underline underline-offset-4"
                            >
                              {customer.social_name ?? customer.social_url}
                            </a>
                          </p>
                        )}
                      </div>
                    </CardContent>
                  </Card>

                  <TraitsEditor
                    customer={customer}
                    dimensions={dimensions}
                    canEdit={canEdit}
                    onSaved={handleTraitsSaved}
                  />
                </div>
              </EntitySheet>
            </div>
          )}

          {tab === "overview" && (
            <div id="customers-id-panel-overview" data-testid="customers-id-panel-overview" className="space-y-4">
          <div id="customers-id-div-8" data-testid="customers-id-div-8" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="จำนวนออเดอร์"
              value={formatCount(customer.orders_count)}
              hint="ไม่นับออเดอร์ที่ยกเลิก"
              icon={RiShoppingCartLine}
            />
            <StatCard
              label="จำนวนสินค้า"
              value={formatCount(customer.qty_total)}
              hint="รวมทุกบรรทัดของออเดอร์"
              icon={RiInboxLine}
            />
            <StatCard
              label="รายได้รวม"
              value={formatTHB(customer.revenue_satang)}
              hint="ยอดขายตลอดชีพ"
              icon={RiWalletLine}
            />
            <StatCard
              label="ชำระแล้ว"
              value={formatTHB(customer.paid_satang)}
              hint="ยอดรับชำระจริง"
              icon={RiMoneyDollarCircleLine}
            />
            {canSeeMargin ? (
              <StatCard
                label="กำไร"
                value={formatTHB(customer.profit_satang)}
                hint={`ต้นทุน ${formatTHB(customer.cost_satang)}`}
                icon={RiLineChartLine}
              />
            ) : null}
            <StatCard
              label="ยอดเฉลี่ยต่อออเดอร์"
              value={formatTHB(customer.average_order_satang)}
              hint="รายได้รวมหารจำนวนออเดอร์"
              icon={RiReceiptLine}
            />
            <StatCard
              label="ซื้อล่าสุด"
              value={
                customer.last_purchase_on
                  ? formatShortDate(customer.last_purchase_on)
                  : "-"
              }
              hint="วันที่ขายครั้งล่าสุด"
              icon={RiCalendarLine}
            />
          </div>

          <Card data-testid="customers-id-Card-3" id="customers-id-Card-3" className="customers-id-Card-3">
            <CardHeader data-testid="customers-id-CardHeader-3" id="customers-id-CardHeader-3" className="customers-id-CardHeader-3">
              <CardTitle data-testid="customers-id-CardTitle-3" id="customers-id-CardTitle-3" className="customers-id-CardTitle-3">ประวัติออเดอร์</CardTitle>
              <CardDescription data-testid="customers-id-CardDescription-3" id="customers-id-CardDescription-3" className="customers-id-CardDescription-3">
                ออเดอร์ล่าสุดของลูกค้ารายนี้ (สูงสุด 100 รายการ)
              </CardDescription>
            </CardHeader>
            <CardContent data-testid="customers-id-CardContent-3" id="customers-id-CardContent-3" className="customers-id-CardContent-3">
              {/* Mobile card layout */}
              <div id="customers-id-orders-mobile" data-testid="customers-id-orders-mobile" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden">
                {orderHistory.length === 0 ? (
                  <p id="customers-id-orders-mobile-empty" data-testid="customers-id-orders-mobile-empty" className="py-10 text-center text-sm text-muted-foreground">
                    ยังไม่มีออเดอร์ของลูกค้ารายนี้
                  </p>
                ) : (
                  orderHistory.map((order) => {
                    const isOpen = openOrderId === order.id;
                    return (
                    <div
                      id={`customers-id-order-card-${order.id}`}
                      data-testid="customers-id-order-card"
                      key={order.id}
                      className={cn(
                        "overflow-hidden rounded-xl border transition-colors",
                        isOpen
                          ? "border-primary/50 bg-card shadow-md dark:border-border dark:bg-muted"
                          : "border-border bg-muted/40 shadow-sm dark:border-border dark:bg-card",
                      )}
                    >
                      <button
                        id={`customers-id-order-card-toggle-${order.id}`}
                        data-testid="customers-id-order-card-toggle"
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenOrderId(isOpen ? null : order.id)}
                        className="flex w-full items-center justify-between gap-2 p-3 text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div id={`customers-id-order-card-meta-${order.id}`} data-testid="customers-id-order-card-meta" className="min-w-0 flex-1">
                          <div id={`customers-id-order-card-top-${order.id}`} data-testid="customers-id-order-card-top" className="flex items-center gap-2">
                            <span
                              id={`customers-id-order-card-link-${order.id}`}
                              data-testid="customers-id-order-card-link"
                              className="truncate text-sm font-medium text-foreground"
                            >
                              {order.order_no}
                            </span>
                            <span id={`customers-id-order-card-status-${order.id}`} data-testid="customers-id-order-card-status" className="shrink-0 whitespace-nowrap">
                              <OrderStatusBadge status={order.status} />
                            </span>
                          </div>
                          <p id={`customers-id-order-card-date-${order.id}`} data-testid="customers-id-order-card-date" className="mt-0.5 truncate text-xs text-muted-foreground">
                            {formatShortDate(order.sale_day)} · {formatCount(order.qty_total)} ชิ้น · {formatTHB(order.revenue_satang)}
                          </p>
                        </div>
                        <RiArrowDownSLine
                          id={`customers-id-order-card-chevron-${order.id}`}
                          data-testid="customers-id-order-card-chevron"
                          className={cn(
                            "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200",
                            isOpen && "rotate-180",
                          )}
                          aria-hidden="true"
                        />
                      </button>

                      {isOpen && (
                        <div id={`customers-id-order-card-body-${order.id}`} data-testid="customers-id-order-card-body" className="space-y-2.5 border-t border-border/80 bg-muted/30 px-3 pb-3 pt-2.5 dark:border-border dark:bg-background/60">
                          {order.chat_name ? (
                            <p id={`customers-id-order-card-chat-${order.id}`} data-testid="customers-id-order-card-chat" className="text-xs text-muted-foreground">
                              แชท: {order.chat_name}
                            </p>
                          ) : null}

                          {order.items && order.items.length > 0 ? (
                            <ul id={`customers-id-order-card-items-${order.id}`} data-testid="customers-id-order-card-items" className="space-y-1 text-xs">
                              {order.items.map((item) => (
                                <li id={`customers-id-order-card-item-${item.id}`} data-testid="customers-id-order-card-item" key={item.id} className="leading-snug">
                                  {item.product_slug ? (
                                    <Link
                                      id={`customers-id-order-card-item-link-${item.id}`}
                                      data-testid="customers-id-order-card-item-link"
                                      href={`/products/${item.product_slug}`}
                                      className="font-medium text-foreground underline-offset-4 hover:underline"
                                    >
                                      {item.name}
                                    </Link>
                                  ) : (
                                    <span id={`customers-id-order-card-item-name-${item.id}`} data-testid="customers-id-order-card-item-name" className="font-medium text-foreground">
                                      {item.name}
                                    </span>
                                  )}
                                  <span id={`customers-id-order-card-item-price-${item.id}`} data-testid="customers-id-order-card-item-price" className="ml-1.5 whitespace-nowrap text-muted-foreground tabular-nums">
                                    ×{formatCount(item.qty)} · {formatTHB(item.line_price_satang)}
                                    {canSeeMargin ? ` (ทุน ${formatTHB(item.line_cost_satang)})` : ""}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : null}

                          <div id={`customers-id-order-card-stats-${order.id}`} data-testid="customers-id-order-card-stats" className={cn("grid gap-2 border-t border-border/60 pt-2 text-xs", canSeeMargin ? "grid-cols-3" : "grid-cols-2")}>
                            <div className="customers-id-order-card-qty" id={`customers-id-order-card-qty-${order.id}`} data-testid="customers-id-order-card-qty">
                              <span id={`customers-id-order-card-qty-lbl-${order.id}`} data-testid="customers-id-order-card-qty-lbl" className="block text-muted-foreground">จำนวน</span>
                              <span id={`customers-id-order-card-qty-val-${order.id}`} data-testid="customers-id-order-card-qty-val" className="font-medium tabular-nums">{formatCount(order.qty_total)}</span>
                            </div>
                            <div className="customers-id-order-card-rev" id={`customers-id-order-card-rev-${order.id}`} data-testid="customers-id-order-card-rev">
                              <span id={`customers-id-order-card-rev-lbl-${order.id}`} data-testid="customers-id-order-card-rev-lbl" className="block text-muted-foreground">รายได้</span>
                              <span id={`customers-id-order-card-rev-val-${order.id}`} data-testid="customers-id-order-card-rev-val" className="font-medium tabular-nums">{formatTHB(order.revenue_satang)}</span>
                            </div>
                            {canSeeMargin ? (
                              <div className="customers-id-order-card-profit" id={`customers-id-order-card-profit-${order.id}`} data-testid="customers-id-order-card-profit">
                                <span id={`customers-id-order-card-profit-lbl-${order.id}`} data-testid="customers-id-order-card-profit-lbl" className="block text-muted-foreground">กำไร</span>
                                <span id={`customers-id-order-card-profit-val-${order.id}`} data-testid="customers-id-order-card-profit-val" className="font-medium tabular-nums">{formatTHB(order.profit_satang)}</span>
                              </div>
                            ) : null}
                          </div>

                          <Button
                            id={`customers-id-order-card-open-${order.id}`}
                            data-testid="customers-id-order-card-open"
                            asChild
                            variant="secondary"
                            size="sm"
                            className="w-full font-medium"
                          >
                            <Link className="customers-id-order-card-open-link"
                              id={`customers-id-order-card-open-link-${order.id}`}
                              data-testid="customers-id-order-card-open-link"
                              href={`/orders/${order.order_no}`}
                            >
                              เปิดดูออเดอร์
                            </Link>
                          </Button>
                        </div>
                      )}
                    </div>
                    );
                  })
                )}
              </div>

              {/* Desktop table layout */}
              <div id="customers-id-orders-desktop" data-testid="customers-id-orders-desktop" className="hidden lg:block">
              <Table data-testid="customers-id-Table-1" id="customers-id-Table-1" className="customers-id-Table-1">
                <TableHeader data-testid="customers-id-TableHeader-1" id="customers-id-TableHeader-1" className="customers-id-TableHeader-1">
                  <TableRow data-testid="customers-id-TableRow-1" id="customers-id-TableRow-1" className="customers-id-TableRow-1">
                    <TableHead data-testid="customers-id-TableHead-1" id="customers-id-TableHead-1" className="customers-id-TableHead-1">เลขออเดอร์ / วันที่ซื้อ</TableHead>
                    <TableHead data-testid="customers-id-TableHead-2" id="customers-id-TableHead-2" className="min-w-[220px]">
                      รายการสินค้า
                    </TableHead>
                    <TableHead data-testid="customers-id-TableHead-3" id="customers-id-TableHead-3" className="hidden lg:table-cell">
                      ชื่อแชท
                    </TableHead>
                    <TableHead data-testid="customers-id-TableHead-4" id="customers-id-TableHead-4" className="text-right">จำนวน</TableHead>
                    <TableHead data-testid="customers-id-TableHead-5" id="customers-id-TableHead-5" className="text-right">รายได้</TableHead>
                    {canSeeMargin ? (
                    <TableHead data-testid="customers-id-TableHead-6" id="customers-id-TableHead-6" className="text-right">กำไร</TableHead>
                  ) : null}
                    <TableHead data-testid="customers-id-TableHead-7" id="customers-id-TableHead-7" className="customers-id-TableHead-7">สถานะ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody data-testid="customers-id-TableBody-1" id="customers-id-TableBody-1" className="customers-id-TableBody-1">
                  {orderHistory.length === 0 && (
                    <TableRow data-testid="customers-id-TableRow-2" id="customers-id-TableRow-2" className="customers-id-TableRow-2">
                      <TableCell data-testid="customers-id-TableCell-1" id="customers-id-TableCell-1"
                        colSpan={7}
                        className="h-24 text-center text-sm text-muted-foreground"
                      >
                        ยังไม่มีออเดอร์ของลูกค้ารายนี้
                      </TableCell>
                    </TableRow>
                  )}
                  {orderHistory.map((order) => (
                    <TableRow data-testid="customers-id-TableRow-3" id={`customers-id-TableRow-3-${order.id}`} className="customers-id-TableRow-3 align-top" key={order.id}>
                      <TableCell data-testid="customers-id-TableCell-2" id={`customers-id-TableCell-2-${order.id}`} className="whitespace-nowrap">
                        <Link data-testid="customers-id-Link-3" id={`customers-id-Link-3-${order.id}`}
                          href={`/orders/${order.order_no}`}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {order.order_no}
                        </Link>
                        <p data-testid="customers-id-p-14" id={`customers-id-p-14-${order.id}`} className="mt-0.5 text-xs text-muted-foreground">
                          {formatShortDate(order.sale_day)}
                        </p>
                      </TableCell>
                      <TableCell data-testid="customers-id-TableCell-3" id={`customers-id-TableCell-3-${order.id}`} className="max-w-[320px]">
                        {order.items && order.items.length > 0 ? (
                          <ul data-testid="customers-id-ul-1" id={`customers-id-ul-1-${order.id}`} className="space-y-1 text-xs">
                            {order.items.map((item) => (
                              <li data-testid="customers-id-li-1" id={`customers-id-li-1-${item.id}`} key={item.id} className="leading-snug">
                                {item.product_slug ? (
                                  <Link
                                    data-testid="customers-id-Link-5"
                                    id={`customers-id-Link-5-${item.id}`}
                                    href={`/products/${item.product_slug}`}
                                    className="font-medium text-foreground underline-offset-4 hover:underline"
                                  >
                                    {item.name}
                                  </Link>
                                ) : (
                                  <span data-testid="customers-id-span-4" id={`customers-id-span-4-${item.id}`} className="font-medium text-foreground">
                                    {item.name}
                                  </span>
                                )}
                                <span data-testid="customers-id-span-5" id={`customers-id-span-5-${item.id}`} className="ml-1.5 whitespace-nowrap text-muted-foreground tabular-nums">
                                  ×{formatCount(item.qty)} · {formatTHB(item.line_price_satang)}
                                  {canSeeMargin ? ` (ทุน ${formatTHB(item.line_cost_satang)})` : ""}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span data-testid="customers-id-span-6" id={`customers-id-span-6-${order.id}`} className="text-xs text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell data-testid="customers-id-TableCell-4" id={`customers-id-TableCell-4-${order.id}`} className="hidden max-w-[220px] truncate text-muted-foreground lg:table-cell">
                        {order.chat_name ?? "-"}
                      </TableCell>
                      <TableCell data-testid="customers-id-TableCell-5" id={`customers-id-TableCell-5-${order.id}`} className="text-right tabular-nums">
                        {formatCount(order.qty_total)}
                      </TableCell>
                      <TableCell data-testid="customers-id-TableCell-6" id={`customers-id-TableCell-6-${order.id}`} className="whitespace-nowrap text-right tabular-nums">
                        {formatTHB(order.revenue_satang)}
                      </TableCell>
                      {canSeeMargin ? (
                        <TableCell data-testid="customers-id-TableCell-7" id={`customers-id-TableCell-7-${order.id}`} className="whitespace-nowrap text-right tabular-nums">
                          {formatTHB(order.profit_satang)}
                        </TableCell>
                      ) : null}
                      <TableCell data-testid="customers-id-TableCell-8" id={`customers-id-TableCell-8-${order.id}`} className="whitespace-nowrap">
                        <OrderStatusBadge status={order.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>
            </CardContent>
          </Card>

          <Card data-testid="customers-id-Card-4" id="customers-id-Card-4" className="customers-id-Card-4">
            <CardHeader data-testid="customers-id-CardHeader-4" id="customers-id-CardHeader-4" className="customers-id-CardHeader-4">
              <CardTitle data-testid="customers-id-CardTitle-4" id="customers-id-CardTitle-4" className="flex items-center gap-2">
                <RiUser3Line data-testid="customers-id-RiUser3Line-1" id="customers-id-RiUser3Line-1" className="h-4 w-4" />
                รายการปิดการขายที่ไม่สำเร็จ
              </CardTitle>
              <CardDescription data-testid="customers-id-CardDescription-4" id="customers-id-CardDescription-4" className="customers-id-CardDescription-4">
                แชทที่คุยแล้วไม่ปิดการขาย และถูกบันทึกไว้กับลูกค้ารายนี้
              </CardDescription>
            </CardHeader>
            <CardContent data-testid="customers-id-CardContent-4" id="customers-id-CardContent-4" className="customers-id-CardContent-4">
              {dispositionList.length === 0 ? (
                <p id="customers-id-p-11" data-testid="customers-id-p-11" className="text-sm text-muted-foreground">
                  ไม่มีรายการปิดการขายที่ไม่สำเร็จ
                </p>
              ) : (
                <div id="customers-id-div-12" data-testid="customers-id-div-12" className="space-y-2">
                  {dispositionList.map((disposition) => (
                    <div id={`customers-id-div-13-${disposition.id}`} data-testid="customers-id-div-13"
                      key={disposition.id}
                      className="space-y-1 rounded-lg border p-3 text-sm"
                    >
                      <div id={`customers-id-div-14-${disposition.id}`} data-testid="customers-id-div-14" className="flex flex-wrap items-center gap-2">
                        <Badge data-testid="customers-id-Badge-3" id={`customers-id-Badge-3-${disposition.id}`} className="customers-id-Badge-3" variant="outline">{disposition.type_label}</Badge>
                        <span id={`customers-id-span-2-${disposition.id}`} data-testid="customers-id-span-2" className="text-xs text-muted-foreground">
                          {disposition.occurred_on
                            ? formatShortDate(disposition.occurred_on)
                            : (disposition.period_text ?? "-")}
                        </span>
                        {disposition.amount_satang !== null && (
                          <span id={`customers-id-span-3-${disposition.id}`} data-testid="customers-id-span-3" className="text-xs tabular-nums text-muted-foreground">
                            {formatTHB(disposition.amount_satang)}
                          </span>
                        )}
                      </div>
                      <p id={`customers-id-p-12-${disposition.id}`} className="customers-id-p-12" data-testid="customers-id-p-12">{disposition.detail}</p>
                      <p id={`customers-id-p-13-${disposition.id}`} data-testid="customers-id-p-13" className="text-xs text-muted-foreground">
                        แชท: {disposition.raw_chat_name}
                        {disposition.linked_order_id && (
                          <>
                            {" · "}
                            <Link data-testid="customers-id-Link-4" id={`customers-id-Link-4-${disposition.id}`}
                              href={`/orders/${disposition.linked_order_id}`}
                              className="underline underline-offset-4"
                            >
                              ดูออเดอร์ที่เชื่อม
                            </Link>
                          </>
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
            </div>
          )}

          {tab === "stats" && (
            <div id="customers-id-panel-stats" data-testid="customers-id-panel-stats" className="space-y-4">
              <CustomerDetailStats orders={orderHistory} />
              <CustomerPurchaseHeatmap orders={orderHistory} />
            </div>
          )}

          {tab === "chats" && (
            <div id="customers-id-panel-chats" data-testid="customers-id-panel-chats" className="space-y-4">
              <Card data-testid="customers-id-Card-2" id="customers-id-Card-2" className="customers-id-Card-2">
                <CardHeader data-testid="customers-id-CardHeader-2" id="customers-id-CardHeader-2" className="customers-id-CardHeader-2">
                  <CardTitle data-testid="customers-id-CardTitle-2" id="customers-id-CardTitle-2" className="flex items-center gap-2">
                    <RiChat3Line data-testid="customers-id-RiChat3Line-1" id="customers-id-RiChat3Line-1" className="h-4 w-4" />
                    แชทที่เชื่อมกับลูกค้า
                  </CardTitle>
                  <CardDescription data-testid="customers-id-CardDescription-2" id="customers-id-CardDescription-2" className="customers-id-CardDescription-2">
                    ชื่อแชทที่ใช้คุย และช่วงเวลาที่เห็นแชทครั้งแรก-ล่าสุด
                  </CardDescription>
                </CardHeader>
                <CardContent data-testid="customers-id-CardContent-2" id="customers-id-CardContent-2" className="customers-id-CardContent-2">
                  {chatThreads.length === 0 ? (
                    <p id="customers-id-p-7" data-testid="customers-id-p-7" className="text-sm text-muted-foreground">
                      ยังไม่มีแชทที่เชื่อมกับลูกค้ารายนี้
                    </p>
                  ) : (
                    <div id="customers-id-div-9" data-testid="customers-id-div-9" className="space-y-2">
                      {chatThreads.map((thread) => (
                        <div id={`customers-id-div-10-${thread.id}`} data-testid="customers-id-div-10"
                          key={thread.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                        >
                          <div id={`customers-id-div-11-${thread.id}`} data-testid="customers-id-div-11" className="min-w-0">
                            <div id={`customers-id-p-8-${thread.id}`} data-testid="customers-id-p-8" className="flex flex-wrap items-center gap-2 font-medium">
                              {thread.display_name}
                              {thread.is_primary && (
                                <Badge data-testid="customers-id-Badge-2" id={`customers-id-Badge-2-${thread.id}`} className="customers-id-Badge-2" variant="success">แชทหลัก</Badge>
                              )}
                            </div>
                            <p id={`customers-id-p-9-${thread.id}`} data-testid="customers-id-p-9" className="text-xs text-muted-foreground">
                              {thread.external_ref ?? "ไม่มีเลขอ้างอิง"} ·{" "}
                              {thread.platform}
                            </p>
                          </div>
                          <p id={`customers-id-p-10-${thread.id}`} data-testid="customers-id-p-10" className="text-xs text-muted-foreground">
                            {thread.first_seen_on
                              ? formatShortDate(thread.first_seen_on)
                              : "-"}{" "}
                            ถึง{" "}
                            {thread.last_seen_on
                              ? formatShortDate(thread.last_seen_on)
                              : "-"}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
