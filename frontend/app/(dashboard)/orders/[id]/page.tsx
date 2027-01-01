"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { RiEditLine, RiExternalLinkLine, RiFileList3Line, RiQrCodeLine, RiRefreshLine, RiRobot2Line } from "@remixicon/react";

import { getDimensions } from "@/lib/api/dimensions";
import { getOrder } from "@/lib/api/orders";
import {
  formatCount,
  formatDateTime,
  formatShortDate,
  formatTHB,
} from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import { useCanSeeMargin } from "@/hooks/use-can-see-margin";
import type { Dimensions, OrderDetailResponse } from "@/types/api";
import { GradeScaleRow, OverallGradeBadge, type GradeKind } from "@/components/dashboard/grade-badges";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/dashboard/order-status";
import { PageHeader } from "@/components/layout/page-header";
import { OrderAttachmentsCard } from "@/components/orders/order-attachments-card";
import { OrderEditSheet } from "@/components/orders/order-edit-sheet";
import { OrderReceiptSheet } from "@/components/orders/order-receipt-sheet";
import { OrderSlipSheet } from "@/components/orders/order-slip-sheet";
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

const READ_ROLES = ["owner", "admin", "manager"];
const WRITE_ROLES = ["owner", "admin", "manager"];

const paymentMethodLabels: Record<string, string> = {
  cash: "เงินสด",
  transfer: "โอนเงิน",
  deposit: "มัดจำ",
  installment: "ผ่อนชำระ",
  legacy: "ยกมาจากสมุดงาน",
  other: "อื่นๆ",
};

const costSourceLabels: Record<string, string> = {
  snapshot: "บันทึก ณ วันขาย",
  legacy_allocated: "เฉลี่ยจากสมุดงาน",
  legacy_total: "รวมจากสมุดงาน",
  manual: "กำหนดเอง",
};

function toError(error: unknown, fallback: string): Error {
  return error instanceof Error ? error : new Error(fallback);
}

function money(value: number | null | undefined): string {
  return value === null || value === undefined ? "-" : formatTHB(value);
}

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderRef = decodeURIComponent(params.id ?? "").trim();
  const validId = orderRef.length > 0 && !/^\d+$/.test(orderRef);

  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && READ_ROLES.includes(role);
  const canWrite = !!role && WRITE_ROLES.includes(role);
  const canSeeMargin = useCanSeeMargin();

  const [dimensions, setDimensions] = useState<Dimensions | null>(null);
  const [detail, setDetail] = useState<OrderDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [slipOpen, setSlipOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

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

    getOrder(orderRef, controller.signal)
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
        setError(toError(err, "ไม่สามารถโหลดข้อมูลออเดอร์ได้"));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [allowed, orderRef, reloadKey, validId]);

  if (!allowed) {
    return (
      <div id="orders-id-div-1" data-testid="orders-id-div-1" className="space-y-4">
        <PageHeader title="รายละเอียดออเดอร์" description="ออเดอร์ 360 องศา" />
        <NoAccess
          title="ไม่มีสิทธิ์ดูรายละเอียดออเดอร์"
          description="ต้นทุนและกำไรในหน้านี้เปิดให้เฉพาะ owner"
        />
      </div>
    );
  }

  if (!validId) {
    return (
      <div id="orders-id-div-2" data-testid="orders-id-div-2" className="space-y-4">
        <PageHeader title="รายละเอียดออเดอร์" description="ออเดอร์ 360 องศา" />
        <LoadError error={new Error("รหัสออเดอร์ไม่ถูกต้อง")} />
        <Button data-testid="orders-id-Button-1" id="orders-id-Button-1" className="orders-id-Button-1" asChild variant="outline">
          <Link data-testid="orders-id-Link-1" id="orders-id-Link-1" className="orders-id-Link-1" href="/orders">กลับไปรายการออเดอร์</Link>
        </Button>
      </div>
    );
  }

  const order = detail?.order ?? null;

  const gradeRows: {
    kind: GradeKind;
    label: string;
    code: string | null;
    name: string | undefined;
  }[] = order
      ? [
        {
          kind: "price",
          label: "เกรดราคา",
          code: order.price_grade_code,
          name: dimensions?.price_grades.find(
            (grade) => grade.code === order.price_grade_code,
          )?.label_th,
        },
        {
          kind: "talk",
          label: "เกรดการคุย",
          code: order.talk_grade_code,
          name: dimensions?.talk_grades.find(
            (grade) => grade.code === order.talk_grade_code,
          )?.label_th,
        },
        {
          kind: "urgency",
          label: "เกรดความเร่งด่วน",
          code: order.urgency_grade_code,
          name: dimensions?.urgency_grades.find(
            (grade) => grade.code === order.urgency_grade_code,
          )?.label_th,
        },
      ]
      : [];

  const bargained = order ? order.revenue_satang : null;

  const moneyRows =
    order && bargained !== null
      ? [
        { label: "ยอดรวมสินค้า (ก่อนต่อรอง)", value: order.items_subtotal_satang },
        { label: "ยอดต่อรอง (ยอดขายจริง)", value: bargained },
        { label: "ค่าส่งที่เก็บลูกค้า", value: order.shipping_paid_satang },
        { label: "ค่าส่งจริง", value: order.shipping_actual_satang },
        { label: "ค่าธรรมเนียม", value: order.fees_satang },
        ...(canSeeMargin
          ? [{ label: "ต้นทุนสินค้า", value: order.cost_satang }]
          : []),
        { label: "ชำระแล้ว", value: order.paid_satang },
        { label: "คงค้าง", value: order.due_total_satang },
        ...(canSeeMargin
          ? [
            { label: "กำไร", value: order.profit_satang },
            { label: "กำไรเดิมจากสมุดงาน", value: order.legacy_profit_satang },
          ]
          : []),
        { label: "ราคาป้ายรวม", value: order.list_price_total_satang },
      ]
      : [];

  return (
    <div id="orders-id-div-3" data-testid="orders-id-div-3" className="space-y-4">
      <PageHeader
        title={order?.order_no ?? "รายละเอียดออเดอร์"}
        description={
          order
            ? `วันที่ขาย ${formatShortDate(order.sale_day)} · ${order.customer_name}`
            : "ออเดอร์ 360 องศา: การเงิน สินค้า และการชำระเงิน"
        }
        actions={
          <>
            {order?.created_by_ai && (
              <span
                id="orders-id-ai-badge"
                title="สร้างโดยผู้ช่วย AI"
                aria-label="สร้างโดยผู้ช่วย AI"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-primary/30 bg-primary/10 text-primary"
              >
                <RiRobot2Line className="h-3.5 w-3.5" aria-hidden />
              </span>
            )}
            {order?.is_personal && (
              <Badge
                id="orders-id-personal-badge"
                variant="outline"
                className="border-amber-600/40 bg-amber-500/10 px-2 py-0.5 text-xs font-normal text-amber-800 dark:text-amber-300"
              >
                ส่วนตัว
              </Badge>
            )}
            {order?.overall_grade && (
              <OverallGradeBadge
                id="orders-id-header-overall-grade"
                grade={order.overall_grade}
                score={order.overall_score}
                note={order.overall_note}
                priceCode={order.price_grade_code}
                talkCode={order.talk_grade_code}
                urgencyCode={order.urgency_grade_code}
              />
            )}
            {detail && canWrite && (
              <Button
                type="button"
                size="sm"
                onClick={() => setEditOpen(true)}
              >
                <RiEditLine className="h-4 w-4" />
                แก้ไขออเดอร์ / ราคา
              </Button>
            )}
            {detail && (
              <>
                <Button
                  id="orders-id-receipt-btn"
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setReceiptOpen(true)}
                >
                  <RiFileList3Line className="h-4 w-4" />
                  ใบเสร็จ
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSlipOpen(true)}
                >
                  <RiQrCodeLine className="h-4 w-4" />
                  ป้าย QR
                </Button>
              </>
            )}
            <Button asChild variant="ghost" size="sm">
              <Link href="/orders">รายการออเดอร์</Link>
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
          </>
        }
      />

      {error && (
        <LoadError
          error={error}
          notReadyPath="/api/v1/orders/{id}"
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      )}

      {loading && !detail && (
        <div id="orders-id-div-4" data-testid="orders-id-div-4" className="space-y-3">
          <Skeleton data-testid="orders-id-Skeleton-1" id="orders-id-Skeleton-1" className="h-24 w-full" />
          <Skeleton data-testid="orders-id-Skeleton-2" id="orders-id-Skeleton-2" className="h-56 w-full" />
          <Skeleton data-testid="orders-id-Skeleton-3" id="orders-id-Skeleton-3" className="h-40 w-full" />
        </div>
      )}

      {order && detail && (
        <>
          <Card data-testid="orders-id-Card-1" id="orders-id-Card-1" className="orders-id-Card-1">
            <CardHeader data-testid="orders-id-CardHeader-1" id="orders-id-CardHeader-1" className="orders-id-CardHeader-1">
              <div id="orders-id-div-5" data-testid="orders-id-div-5" className="flex flex-wrap items-center gap-2">
                <CardTitle data-testid="orders-id-CardTitle-1" id="orders-id-CardTitle-1" className="orders-id-CardTitle-1">{order.order_no}</CardTitle>
                <OrderStatusBadge status={order.status} />
                <PaymentStatusBadge status={order.payment_status} />
                {order.external_ref && (
                  <Badge data-testid="orders-id-Badge-1" id="orders-id-Badge-1" className="orders-id-Badge-1" variant="outline">อ้างอิง: {order.external_ref}</Badge>
                )}
              </div>
              <CardDescription data-testid="orders-id-CardDescription-1" id="orders-id-CardDescription-1" className="orders-id-CardDescription-1">
                วันที่ขาย {formatShortDate(order.sale_day)} ·{" "}
                <Link data-testid="orders-id-Link-2" id="orders-id-Link-2"
                  href={`/customers/${order.customer_slug}`}
                  className="underline underline-offset-4"
                >
                  {order.customer_name}
                </Link>
                {order.chat_name ? ` · แชท ${order.chat_name}` : ""}
              </CardDescription>
            </CardHeader>
            <CardContent data-testid="orders-id-CardContent-1" id="orders-id-CardContent-1" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div id="orders-id-div-6" data-testid="orders-id-div-6" className="space-y-1">
                <p id="orders-id-p-1" data-testid="orders-id-p-1" className="text-xs text-muted-foreground">ช่องทางส่ง</p>
                <p id="orders-id-p-2" data-testid="orders-id-p-2" className="text-sm font-medium">
                  {order.delivery_channel_label ?? "-"}
                </p>
                {order.preferred_channel_label &&
                  order.preferred_channel_label !==
                  order.delivery_channel_label && (
                    <p id="orders-id-p-3" data-testid="orders-id-p-3" className="text-xs text-muted-foreground">
                      ลูกค้าขอ {order.preferred_channel_label}
                    </p>
                  )}
              </div>
              <div id="orders-id-div-7" data-testid="orders-id-div-7" className="space-y-1">
                <p id="orders-id-p-4" data-testid="orders-id-p-4" className="text-xs text-muted-foreground">วิธีชำระ</p>
                <p id="orders-id-p-5" data-testid="orders-id-p-5" className="text-sm font-medium">
                  {order.payment_method_label ?? "-"}
                </p>
              </div>
              <div id="orders-id-div-8" data-testid="orders-id-div-8" className="space-y-1">
                <p id="orders-id-p-6" data-testid="orders-id-p-6" className="text-xs text-muted-foreground">เลขพัสดุ</p>
                <p id="orders-id-p-7" data-testid="orders-id-p-7" className="text-sm font-medium">
                  {order.tracking_no ?? "ยังไม่มีเลขพัสดุ"}
                </p>
              </div>
              <div id="orders-id-div-9" data-testid="orders-id-div-9" className="space-y-1">
                <p id="orders-id-p-8" data-testid="orders-id-p-8" className="text-xs text-muted-foreground">แหล่งที่มา</p>
                <p id="orders-id-p-9" data-testid="orders-id-p-9" className="text-sm font-medium">
                  {order.source_label ?? "-"}
                </p>
              </div>
              {order.is_installment && (
                <div id="orders-id-installment-wrap" data-testid="orders-id-installment-wrap" className="space-y-1 sm:col-span-2 xl:col-span-4">
                  <p id="orders-id-installment-lbl" data-testid="orders-id-installment-lbl" className="text-xs text-muted-foreground">
                    แผนผ่อนชำระ
                  </p>
                  <p id="orders-id-installment-val" data-testid="orders-id-installment-val" className="text-sm font-medium">
                    ผ่อน {order.installment_interval_value ?? 1}{" "}
                    {order.installment_interval_unit === "day"
                      ? "วัน"
                      : order.installment_interval_unit === "week"
                        ? "อาทิตย์"
                        : "เดือน"}
                    {order.installment_count ? ` · ${order.installment_count} งวด` : ""}
                    {order.installment_due_date ? ` · ครบกำหนด ${formatShortDate(order.installment_due_date)}` : ""}
                  </p>
                </div>
              )}
              {order.shipping_address && (
                <div id="orders-id-shipping-address-wrap" data-testid="orders-id-shipping-address-wrap" className="space-y-1 sm:col-span-2 xl:col-span-4">
                  <p id="orders-id-shipping-address-lbl" data-testid="orders-id-shipping-address-lbl" className="text-xs text-muted-foreground">
                    ที่อยู่จัดส่ง / สถานที่นัดรับ
                  </p>
                  <p id="orders-id-shipping-address-val" data-testid="orders-id-shipping-address-val" className="whitespace-pre-line text-sm font-medium">{order.shipping_address}</p>
                </div>
              )}
              {order.settlement_note && (
                <div id="orders-id-div-10" data-testid="orders-id-div-10" className="space-y-1 sm:col-span-2 xl:col-span-4">
                  <p id="orders-id-p-10" data-testid="orders-id-p-10" className="text-xs text-muted-foreground">
                    หมายเหตุการชำระ
                  </p>
                  <p id="orders-id-p-11" data-testid="orders-id-p-11" className="text-sm">{order.settlement_note}</p>
                </div>
              )}
              {order.notes && (
                <div id="orders-id-div-11" data-testid="orders-id-div-11" className="space-y-1 sm:col-span-2 xl:col-span-4">
                  <p id="orders-id-p-12" data-testid="orders-id-p-12" className="text-xs text-muted-foreground">หมายเหตุ</p>
                  <p id="orders-id-p-13" data-testid="orders-id-p-13" className="text-sm">{order.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <div id="orders-id-div-12" data-testid="orders-id-div-12" className="grid gap-4 lg:grid-cols-2">
            <Card data-testid="orders-id-Card-2" id="orders-id-Card-2" className="orders-id-Card-2">
              <CardHeader data-testid="orders-id-CardHeader-2" id="orders-id-CardHeader-2" className="orders-id-CardHeader-2">
                <CardTitle data-testid="orders-id-CardTitle-2" id="orders-id-CardTitle-2" className="orders-id-CardTitle-2">สรุปตัวเลขการเงิน</CardTitle>
                <CardDescription data-testid="orders-id-CardDescription-2" id="orders-id-CardDescription-2" className="orders-id-CardDescription-2">
                  ตัวเลขเป็นหน่วยบาท ตาม snapshot ของออเดอร์
                </CardDescription>
              </CardHeader>
              <CardContent data-testid="orders-id-CardContent-2" id="orders-id-CardContent-2" className="orders-id-CardContent-2">
                <Table data-testid="orders-id-Table-1" id="orders-id-Table-1" className="orders-id-Table-1">
                  <TableHeader data-testid="orders-id-TableHeader-1" id="orders-id-TableHeader-1" className="orders-id-TableHeader-1">
                    <TableRow data-testid="orders-id-TableRow-1" id="orders-id-TableRow-1" className="orders-id-TableRow-1">
                      <TableHead data-testid="orders-id-TableHead-1" id="orders-id-TableHead-1" className="orders-id-TableHead-1">รายการ</TableHead>
                      <TableHead data-testid="orders-id-TableHead-2" id="orders-id-TableHead-2" className="text-right">จำนวน</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody data-testid="orders-id-TableBody-1" id="orders-id-TableBody-1" className="orders-id-TableBody-1">
                    {moneyRows.map((row) => (
                      <TableRow data-testid="orders-id-TableRow-2" id={`orders-id-TableRow-2-${row.label}`} className="orders-id-TableRow-2" key={row.label}>
                        <TableCell data-testid="orders-id-TableCell-1" id={`orders-id-TableCell-1-${row.label}`} className="text-muted-foreground">
                          {row.label}
                        </TableCell>
                        <TableCell data-testid="orders-id-TableCell-2" id={`orders-id-TableCell-2-${row.label}`} className="whitespace-nowrap text-right tabular-nums">
                          {money(row.value)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card data-testid="orders-id-Card-3" id="orders-id-Card-3" className="orders-id-Card-3">
              <CardHeader data-testid="orders-id-CardHeader-3" id="orders-id-CardHeader-3" className="orders-id-CardHeader-3">
                <CardTitle data-testid="orders-id-CardTitle-3" id="orders-id-CardTitle-3" className="orders-id-CardTitle-3">เงื่อนไข ณ วันขาย</CardTitle>
                <CardDescription data-testid="orders-id-CardDescription-3" id="orders-id-CardDescription-3" className="orders-id-CardDescription-3">
                  เกรดที่บันทึกไว้กับออเดอร์ตอนสร้างรายการ
                </CardDescription>
              </CardHeader>
              <CardContent data-testid="orders-id-CardContent-3" id="orders-id-CardContent-3" className="flex flex-col gap-2.5">
                {gradeRows.map((grade) => (
                  <GradeScaleRow
                    key={grade.kind}
                    id={`orders-id-grade-${grade.kind}`}
                    kind={grade.kind}
                    label={grade.label}
                    value={{ code: grade.code, label: grade.name ?? null }}
                  />
                ))}
              </CardContent>
            </Card>
          </div>

          <Card data-testid="orders-id-Card-4" id="orders-id-Card-4" className="orders-id-Card-4">
            <CardHeader data-testid="orders-id-CardHeader-4" id="orders-id-CardHeader-4" className="orders-id-CardHeader-4">
              <div id="orders-id-div-14" data-testid="orders-id-div-14" className="flex flex-wrap items-center gap-2">
                <CardTitle data-testid="orders-id-CardTitle-4" id="orders-id-CardTitle-4" className="orders-id-CardTitle-4">รายการสินค้า</CardTitle>
                <Badge data-testid="orders-id-Badge-3" id="orders-id-Badge-3" className="orders-id-Badge-3" variant="outline">
                  {formatCount(detail.items.length)} รายการ
                </Badge>
              </div>
              <CardDescription data-testid="orders-id-CardDescription-4" id="orders-id-CardDescription-4" className="orders-id-CardDescription-4">
                ราคาต่อหน่วยและต้นทุนถูกบันทึกไว้ ณ วันที่ขาย {formatShortDate(order.sale_day)} · คลิกชื่อสินค้าเพื่อไปหน้าสินค้าหลัก หรือกดปุ่มแก้ไขเพื่อเปลี่ยนราคา/ต้นทุนเฉพาะบิลนี้
              </CardDescription>
            </CardHeader>
            <CardContent data-testid="orders-id-CardContent-4" id="orders-id-CardContent-4" className="orders-id-CardContent-4">
              <Table data-testid="orders-id-Table-2" id="orders-id-Table-2" className="orders-id-Table-2">
                <TableHeader data-testid="orders-id-TableHeader-2" id="orders-id-TableHeader-2" className="orders-id-TableHeader-2">
                  <TableRow data-testid="orders-id-TableRow-3" id="orders-id-TableRow-3" className="orders-id-TableRow-3">
                    <TableHead data-testid="orders-id-TableHead-3" id="orders-id-TableHead-3" className="orders-id-TableHead-3">สินค้า</TableHead>
                    <TableHead data-testid="orders-id-TableHead-15" id="orders-id-TableHead-15" className="whitespace-nowrap">วันที่ขาย</TableHead>
                    <TableHead data-testid="orders-id-TableHead-4" id="orders-id-TableHead-4" className="text-right">จำนวน</TableHead>
                    <TableHead data-testid="orders-id-TableHead-5" id="orders-id-TableHead-5" className="text-right">ราคาต่อหน่วย</TableHead>
                    <TableHead data-testid="orders-id-TableHead-6" id="orders-id-TableHead-6" className="text-right">ยอดรวม</TableHead>
                    {canSeeMargin ? (
                      <>
                        <TableHead data-testid="orders-id-TableHead-7" id="orders-id-TableHead-7" className="text-right">ต้นทุน</TableHead>
                        <TableHead data-testid="orders-id-TableHead-17" id="orders-id-TableHead-17" className="text-right">กำไร</TableHead>
                        <TableHead data-testid="orders-id-TableHead-8" id="orders-id-TableHead-8" className="hidden md:table-cell">
                          แหล่งต้นทุน
                        </TableHead>
                      </>
                    ) : null}
                    {canWrite ? (
                      <TableHead data-testid="orders-id-TableHead-16" id="orders-id-TableHead-16" className="text-right whitespace-nowrap">จัดการ</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody data-testid="orders-id-TableBody-2" id="orders-id-TableBody-2" className="orders-id-TableBody-2">
                  {detail.items.length === 0 && (
                    <TableRow data-testid="orders-id-TableRow-4" id="orders-id-TableRow-4" className="orders-id-TableRow-4">
                      <TableCell data-testid="orders-id-TableCell-3" id="orders-id-TableCell-3"
                        colSpan={9}
                        className="h-24 text-center text-sm text-muted-foreground"
                      >
                        ไม่มีรายการสินค้าในออเดอร์นี้
                      </TableCell>
                    </TableRow>
                  )}
                  {detail.items.map((item) => (
                    <TableRow data-testid="orders-id-TableRow-5" id={`orders-id-TableRow-5-${item.id}`} className="orders-id-TableRow-5" key={item.id}>
                      <TableCell data-testid="orders-id-TableCell-4" id={`orders-id-TableCell-4-${item.id}`} className="orders-id-TableCell-4">
                        <p id={`orders-id-p-14-${item.id}`} data-testid="orders-id-p-14" className="max-w-[280px] font-medium">
                          {item.product_slug ? (
                            <Link
                              id={`orders-id-Link-3-${item.id}`}
                              data-testid="orders-id-Link-3"
                              href={`/products/${item.product_slug}`}
                              className="inline-flex items-center gap-1 text-[#284231] underline decoration-[#284231]/40 underline-offset-4 hover:text-[#1F3123] dark:text-[#EDE0C4] dark:decoration-[#EDE0C4]/40 dark:hover:text-[#F5ECD4]"
                            >
                              <span id={`orders-id-span-6-${item.id}`} data-testid="orders-id-span-6" className="truncate">{item.name}</span>
                              <RiExternalLinkLine id={`orders-id-RiExternalLinkLine-1-${item.id}`} data-testid="orders-id-RiExternalLinkLine-1" className="h-3.5 w-3.5 shrink-0" />
                            </Link>
                          ) : (
                            <span className="orders-id-span-7" id={`orders-id-span-7-${item.id}`} data-testid="orders-id-span-7">{item.name}</span>
                          )}
                        </p>
                        <p id={`orders-id-p-15-${item.id}`} data-testid="orders-id-p-15" className="text-xs text-muted-foreground">
                          {item.sku ?? "ไม่มี SKU"}
                          {!item.product_id ? " · ยังไม่ได้ผูกสินค้าในแคตตาล็อก" : ""}
                        </p>
                      </TableCell>
                      <TableCell data-testid="orders-id-TableCell-17" id={`orders-id-TableCell-17-${item.id}`} className="whitespace-nowrap text-muted-foreground">
                        {formatShortDate(order.sale_day)}
                      </TableCell>
                      <TableCell data-testid="orders-id-TableCell-5" id={`orders-id-TableCell-5-${item.id}`} className="text-right tabular-nums">
                        {formatCount(item.qty)}
                      </TableCell>
                      <TableCell data-testid="orders-id-TableCell-6" id={`orders-id-TableCell-6-${item.id}`} className="whitespace-nowrap text-right tabular-nums">
                        {formatTHB(item.unit_price_satang)}
                      </TableCell>
                      <TableCell data-testid="orders-id-TableCell-7" id={`orders-id-TableCell-7-${item.id}`} className="whitespace-nowrap text-right tabular-nums">
                        {formatTHB(item.line_price_satang)}
                      </TableCell>
                      {canSeeMargin ? (
                        <TableCell data-testid="orders-id-TableCell-8" id={`orders-id-TableCell-8-${item.id}`} className="whitespace-nowrap text-right tabular-nums">
                          {canWrite ? (
                            <button
                              id={`orders-id-button-1-${item.id}`}
                              data-testid="orders-id-button-1"
                              type="button"
                              onClick={() => setEditOpen(true)}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-[#284231] underline decoration-[#284231]/40 underline-offset-4 hover:bg-[#284231]/10 dark:text-[#C9A461] dark:decoration-[#C9A461]/45"
                              title="คลิกเพื่อแก้ไขราคาและต้นทุน"
                            >
                              {formatTHB(item.line_cost_satang)}
                            </button>
                          ) : (
                            formatTHB(item.line_cost_satang)
                          )}
                        </TableCell>
                      ) : null}
                      {canSeeMargin ? (
                        <TableCell data-testid="orders-id-TableCell-19" id={`orders-id-TableCell-19-${item.id}`} className="whitespace-nowrap text-right font-medium tabular-nums">
                          {(() => {
                            const lineProfit = item.line_price_satang - item.line_cost_satang;
                            return (
                              <span
                                id={`orders-id-span-8-${item.id}`}
                                data-testid="orders-id-span-8"
                                className={
                                  lineProfit > 0
                                    ? "text-[#284231] dark:text-[#8FB098]"
                                    : lineProfit < 0
                                      ? "text-[#8B3A35] dark:text-[#D58C86]"
                                      : "text-muted-foreground"
                                }
                              >
                                {lineProfit > 0 ? `+${formatTHB(lineProfit)}` : formatTHB(lineProfit)}
                              </span>
                            );
                          })()}
                        </TableCell>
                      ) : null}
                      {canSeeMargin ? (
                        <TableCell data-testid="orders-id-TableCell-9" id={`orders-id-TableCell-9-${item.id}`} className="hidden text-muted-foreground md:table-cell">
                          {costSourceLabels[item.cost_source] ?? item.cost_source}
                        </TableCell>
                      ) : null}
                      {canWrite ? (
                        <TableCell data-testid="orders-id-TableCell-18" id={`orders-id-TableCell-18-${item.id}`} className="whitespace-nowrap text-right">
                          <div id={`orders-id-div-16-${item.id}`} data-testid="orders-id-div-16" className="inline-flex items-center gap-1.5">
                            <Button
                              id={`orders-id-Button-2-${item.id}`}
                              data-testid="orders-id-Button-2"
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setEditOpen(true)}
                              className="h-7 gap-1 px-2 text-xs"
                            >
                              <RiEditLine id={`orders-id-RiEditLine-1-${item.id}`} data-testid="orders-id-RiEditLine-1" className="h-3.5 w-3.5" />
                              แก้ไข
                            </Button>
                            {item.product_id && (
                              <Button
                                id={`orders-id-Button-3-${item.id}`}
                                data-testid="orders-id-Button-3"
                                asChild
                                variant="ghost"
                                size="sm"
                                className="h-7 gap-1 px-2 text-xs"
                              >
                                <Link className="orders-id-Link-4" id={`orders-id-Link-4-${item.id}`} data-testid="orders-id-Link-4" href={`/products/${item.product_slug ?? ""}`}>
                                  สินค้า
                                  <RiExternalLinkLine id={`orders-id-RiExternalLinkLine-2-${item.id}`} data-testid="orders-id-RiExternalLinkLine-2" className="h-3 w-3" />
                                </Link>
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card data-testid="orders-id-Card-5" id="orders-id-Card-5" className="orders-id-Card-5">
            <CardHeader data-testid="orders-id-CardHeader-5" id="orders-id-CardHeader-5" className="orders-id-CardHeader-5">
              <div id="orders-id-div-15" data-testid="orders-id-div-15" className="flex flex-wrap items-center gap-2">
                <CardTitle data-testid="orders-id-CardTitle-5" id="orders-id-CardTitle-5" className="orders-id-CardTitle-5">การชำระเงิน</CardTitle>
                <Badge data-testid="orders-id-Badge-4" id="orders-id-Badge-4" className="orders-id-Badge-4" variant="outline">
                  {formatCount(detail.payments.length)} รายการ
                </Badge>
              </div>
              <CardDescription data-testid="orders-id-CardDescription-5" id="orders-id-CardDescription-5" className="orders-id-CardDescription-5">ประวัติรับชำระและคืนเงินของออเดอร์นี้</CardDescription>
            </CardHeader>
            <CardContent data-testid="orders-id-CardContent-5" id="orders-id-CardContent-5" className="orders-id-CardContent-5">
              <Table data-testid="orders-id-Table-3" id="orders-id-Table-3" className="orders-id-Table-3">
                <TableHeader data-testid="orders-id-TableHeader-3" id="orders-id-TableHeader-3" className="orders-id-TableHeader-3">
                  <TableRow data-testid="orders-id-TableRow-6" id="orders-id-TableRow-6" className="orders-id-TableRow-6">
                    <TableHead data-testid="orders-id-TableHead-9" id="orders-id-TableHead-9" className="orders-id-TableHead-9">วันที่</TableHead>
                    <TableHead data-testid="orders-id-TableHead-10" id="orders-id-TableHead-10" className="orders-id-TableHead-10">ทิศทาง</TableHead>
                    <TableHead data-testid="orders-id-TableHead-11" id="orders-id-TableHead-11" className="orders-id-TableHead-11">วิธี</TableHead>
                    <TableHead data-testid="orders-id-TableHead-12" id="orders-id-TableHead-12" className="text-right">จำนวน</TableHead>
                    <TableHead data-testid="orders-id-TableHead-13" id="orders-id-TableHead-13" className="hidden md:table-cell">
                      อ้างอิง
                    </TableHead>
                    <TableHead data-testid="orders-id-TableHead-14" id="orders-id-TableHead-14" className="hidden lg:table-cell">
                      หมายเหตุ
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody data-testid="orders-id-TableBody-3" id="orders-id-TableBody-3" className="orders-id-TableBody-3">
                  {detail.payments.length === 0 && (
                    <TableRow data-testid="orders-id-TableRow-7" id="orders-id-TableRow-7" className="orders-id-TableRow-7">
                      <TableCell data-testid="orders-id-TableCell-10" id="orders-id-TableCell-10"
                        colSpan={6}
                        className="h-24 text-center text-sm text-muted-foreground"
                      >
                        ยังไม่มีการชำระเงิน
                      </TableCell>
                    </TableRow>
                  )}
                  {detail.payments.map((payment) => (
                    <TableRow data-testid="orders-id-TableRow-8" id={`orders-id-TableRow-8-${payment.id}`} className="orders-id-TableRow-8" key={payment.id}>
                      <TableCell data-testid="orders-id-TableCell-11" id={`orders-id-TableCell-11-${payment.id}`} className="whitespace-nowrap text-muted-foreground">
                        {payment.paid_at ? formatDateTime(payment.paid_at) : "-"}
                      </TableCell>
                      <TableCell data-testid="orders-id-TableCell-12" id={`orders-id-TableCell-12-${payment.id}`} className="orders-id-TableCell-12">
                        <Badge data-testid="orders-id-Badge-5" id={`orders-id-Badge-5-${payment.id}`} className="orders-id-Badge-5"
                          variant={
                            payment.direction === "in" ? "success" : "destructive"
                          }
                        >
                          {payment.direction === "in" ? "รับเงิน" : "จ่ายคืน"}
                        </Badge>
                      </TableCell>
                      <TableCell data-testid="orders-id-TableCell-13" id={`orders-id-TableCell-13-${payment.id}`} className="orders-id-TableCell-13">
                        {paymentMethodLabels[payment.method] ?? payment.method}
                        {payment.payment_method_label && (
                          <span id={`orders-id-span-5-${payment.id}`} data-testid="orders-id-span-5" className="text-xs text-muted-foreground">
                            {" · "}
                            {payment.payment_method_label}
                          </span>
                        )}
                      </TableCell>
                      <TableCell data-testid="orders-id-TableCell-14" id={`orders-id-TableCell-14-${payment.id}`} className="whitespace-nowrap text-right tabular-nums">
                        {formatTHB(payment.amount_satang)}
                      </TableCell>
                      <TableCell data-testid="orders-id-TableCell-15" id={`orders-id-TableCell-15-${payment.id}`} className="hidden max-w-[200px] truncate text-muted-foreground md:table-cell">
                        {payment.reference ?? "-"}
                      </TableCell>
                      <TableCell data-testid="orders-id-TableCell-16" id={`orders-id-TableCell-16-${payment.id}`} className="hidden max-w-[220px] truncate text-muted-foreground lg:table-cell">
                        {payment.note ?? "-"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <OrderAttachmentsCard
            orderRef={detail.order.order_no}
            canWrite={canWrite}
          />
        </>
      )}

      {detail && (
        <>
          <OrderReceiptSheet
            open={receiptOpen}
            onOpenChange={setReceiptOpen}
            detail={detail}
            deliveryChannelLabel={detail.order.delivery_channel_label ?? "-"}
          />
          <OrderSlipSheet
            open={slipOpen}
            onOpenChange={setSlipOpen}
            detail={detail}
            deliveryChannelLabel={detail.order.delivery_channel_label ?? "-"}
          />
          {canWrite && (
            <OrderEditSheet
              open={editOpen}
              onOpenChange={setEditOpen}
              detail={detail}
              canSeeMargin={canSeeMargin}
              onUpdated={(next) => setDetail(next)}
            />
          )}
        </>
      )}
    </div>
  );
}
