"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { RiRefreshLine } from "@remixicon/react";

import { getDimensions } from "@/lib/api/dimensions";
import { getOrder } from "@/lib/api/orders";
import {
  formatCount,
  formatDateTime,
  formatShortDate,
  formatTHB,
} from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type { Dimensions, OrderDetailResponse } from "@/types/api";
import { LoadError } from "@/components/dashboard/load-error";
import { NoAccess } from "@/components/dashboard/no-access";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/dashboard/order-status";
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
  const orderId = Number(params.id);
  const validId = Number.isInteger(orderId) && orderId > 0;

  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && READ_ROLES.includes(role);

  const [dimensions, setDimensions] = useState<Dimensions | null>(null);
  const [detail, setDetail] = useState<OrderDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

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

    getOrder(orderId, controller.signal)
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
  }, [allowed, orderId, reloadKey, validId]);

  if (!allowed) {
    return (
      <div data-testid="orders-id-div-1" className="space-y-4">
        <PageHeader title="รายละเอียดออเดอร์" description="ออเดอร์ 360 องศา" />
        <NoAccess
          title="ไม่มีสิทธิ์ดูรายละเอียดออเดอร์"
          description="ต้นทุนและกำไรในหน้านี้เปิดให้ owner, admin, manager และ viewer"
        />
      </div>
    );
  }

  if (!validId) {
    return (
      <div data-testid="orders-id-div-2" className="space-y-4">
        <PageHeader title="รายละเอียดออเดอร์" description="ออเดอร์ 360 องศา" />
        <LoadError error={new Error("รหัสออเดอร์ไม่ถูกต้อง")} />
        <Button asChild variant="outline">
          <Link href="/orders">กลับไปรายการออเดอร์</Link>
        </Button>
      </div>
    );
  }

  const order = detail?.order ?? null;

  const gradeRows = order
    ? [
        {
          label: "เกรดราคา",
          code: order.price_grade_code,
          name: dimensions?.price_grades.find(
            (grade) => grade.code === order.price_grade_code,
          )?.label_th,
        },
        {
          label: "เกรดการคุย",
          code: order.talk_grade_code,
          name: dimensions?.talk_grades.find(
            (grade) => grade.code === order.talk_grade_code,
          )?.label_th,
        },
        {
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
          { label: "ต้นทุนสินค้า", value: order.cost_satang },
          { label: "ชำระแล้ว", value: order.paid_satang },
          { label: "คงค้าง", value: order.due_total_satang },
          { label: "กำไร", value: order.profit_satang },
          { label: "กำไรเดิมจากสมุดงาน", value: order.legacy_profit_satang },
          { label: "ราคาป้ายรวม", value: order.list_price_total_satang },
        ]
      : [];

  return (
    <div data-testid="orders-id-div-3" className="space-y-4">
      <PageHeader
        title={order?.order_no ?? "รายละเอียดออเดอร์"}
        description={
          order
            ? `วันที่ขาย ${formatShortDate(order.sale_day)} · ${order.customer_name}`
            : "ออเดอร์ 360 องศา: การเงิน สินค้า และการชำระเงิน"
        }
        actions={
          <>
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
        <div data-testid="orders-id-div-4" className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      )}

      {order && detail && (
        <>
          <Card>
            <CardHeader>
              <div data-testid="orders-id-div-5" className="flex flex-wrap items-center gap-2">
                <CardTitle>{order.order_no}</CardTitle>
                <OrderStatusBadge status={order.status} />
                <PaymentStatusBadge status={order.payment_status} />
                {order.external_ref && (
                  <Badge variant="outline">อ้างอิง: {order.external_ref}</Badge>
                )}
              </div>
              <CardDescription>
                วันที่ขาย {formatShortDate(order.sale_day)} ·{" "}
                <Link
                  href={`/customers/${order.customer_id}`}
                  className="underline underline-offset-4"
                >
                  {order.customer_name}
                </Link>
                {order.chat_name ? ` · แชท ${order.chat_name}` : ""}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div data-testid="orders-id-div-6" className="space-y-1">
                <p data-testid="orders-id-p-1" className="text-xs text-muted-foreground">ช่องทางส่ง</p>
                <p data-testid="orders-id-p-2" className="text-sm font-medium">
                  {order.delivery_channel_label ?? "-"}
                </p>
                {order.preferred_channel_label &&
                  order.preferred_channel_label !==
                    order.delivery_channel_label && (
                    <p data-testid="orders-id-p-3" className="text-xs text-muted-foreground">
                      ลูกค้าขอ {order.preferred_channel_label}
                    </p>
                  )}
              </div>
              <div data-testid="orders-id-div-7" className="space-y-1">
                <p data-testid="orders-id-p-4" className="text-xs text-muted-foreground">วิธีชำระ</p>
                <p data-testid="orders-id-p-5" className="text-sm font-medium">
                  {order.payment_method_label ?? "-"}
                </p>
              </div>
              <div data-testid="orders-id-div-8" className="space-y-1">
                <p data-testid="orders-id-p-6" className="text-xs text-muted-foreground">เลขพัสดุ</p>
                <p data-testid="orders-id-p-7" className="text-sm font-medium">
                  {order.tracking_no ?? "ยังไม่มีเลขพัสดุ"}
                </p>
              </div>
              <div data-testid="orders-id-div-9" className="space-y-1">
                <p data-testid="orders-id-p-8" className="text-xs text-muted-foreground">แหล่งที่มา</p>
                <p data-testid="orders-id-p-9" className="text-sm font-medium">
                  {order.source_label ?? "-"}
                </p>
              </div>
              {order.settlement_note && (
                <div data-testid="orders-id-div-10" className="space-y-1 sm:col-span-2 xl:col-span-4">
                  <p data-testid="orders-id-p-10" className="text-xs text-muted-foreground">
                    หมายเหตุการชำระ
                  </p>
                  <p data-testid="orders-id-p-11" className="text-sm">{order.settlement_note}</p>
                </div>
              )}
              {order.notes && (
                <div data-testid="orders-id-div-11" className="space-y-1 sm:col-span-2 xl:col-span-4">
                  <p data-testid="orders-id-p-12" className="text-xs text-muted-foreground">หมายเหตุ</p>
                  <p data-testid="orders-id-p-13" className="text-sm">{order.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <div data-testid="orders-id-div-12" className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>สรุปตัวเลขการเงิน</CardTitle>
                <CardDescription>
                  ตัวเลขเป็นหน่วยบาท ตาม snapshot ของออเดอร์
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>รายการ</TableHead>
                      <TableHead className="text-right">จำนวน</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {moneyRows.map((row) => (
                      <TableRow key={row.label}>
                        <TableCell className="text-muted-foreground">
                          {row.label}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums">
                          {money(row.value)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>เงื่อนไข ณ วันขาย</CardTitle>
                <CardDescription>
                  เกรดที่บันทึกไว้กับออเดอร์ตอนสร้างรายการ
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {gradeRows.map((grade) => (
                  <div data-testid="orders-id-div-13"
                    key={grade.label}
                    className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-sm last:border-b-0 last:pb-0"
                  >
                    <span data-testid="orders-id-span-1" className="text-muted-foreground">{grade.label}</span>
                    {grade.code ? (
                      <span data-testid="orders-id-span-2" className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono">
                          {grade.code}
                        </Badge>
                        <span data-testid="orders-id-span-3">{grade.name ?? "-"}</span>
                      </span>
                    ) : (
                      <span data-testid="orders-id-span-4" className="text-muted-foreground">ไม่ระบุ</span>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <div data-testid="orders-id-div-14" className="flex flex-wrap items-center gap-2">
                <CardTitle>รายการสินค้า</CardTitle>
                <Badge variant="outline">
                  {formatCount(detail.items.length)} รายการ
                </Badge>
              </div>
              <CardDescription>
                ราคาต่อหน่วยและต้นทุนถูกบันทึกไว้ ณ วันที่ขาย
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>สินค้า</TableHead>
                    <TableHead className="text-right">จำนวน</TableHead>
                    <TableHead className="text-right">ราคาต่อหน่วย</TableHead>
                    <TableHead className="text-right">ยอดรวม</TableHead>
                    <TableHead className="text-right">ต้นทุน</TableHead>
                    <TableHead className="hidden md:table-cell">
                      แหล่งต้นทุน
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detail.items.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="h-24 text-center text-sm text-muted-foreground"
                      >
                        ไม่มีรายการสินค้าในออเดอร์นี้
                      </TableCell>
                    </TableRow>
                  )}
                  {detail.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <p data-testid="orders-id-p-14" className="max-w-[240px] truncate font-medium">{item.name}</p>
                        <p data-testid="orders-id-p-15" className="text-xs text-muted-foreground">
                          {item.sku ?? "ไม่มี SKU"}
                        </p>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCount(item.qty)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        {formatTHB(item.unit_price_satang)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        {formatTHB(item.line_price_satang)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        {formatTHB(item.line_cost_satang)}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground md:table-cell">
                        {costSourceLabels[item.cost_source] ?? item.cost_source}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div data-testid="orders-id-div-15" className="flex flex-wrap items-center gap-2">
                <CardTitle>การชำระเงิน</CardTitle>
                <Badge variant="outline">
                  {formatCount(detail.payments.length)} รายการ
                </Badge>
              </div>
              <CardDescription>ประวัติรับชำระและคืนเงินของออเดอร์นี้</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>วันที่</TableHead>
                    <TableHead>ทิศทาง</TableHead>
                    <TableHead>วิธี</TableHead>
                    <TableHead className="text-right">จำนวน</TableHead>
                    <TableHead className="hidden md:table-cell">
                      อ้างอิง
                    </TableHead>
                    <TableHead className="hidden lg:table-cell">
                      หมายเหตุ
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detail.payments.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="h-24 text-center text-sm text-muted-foreground"
                      >
                        ยังไม่มีการชำระเงิน
                      </TableCell>
                    </TableRow>
                  )}
                  {detail.payments.map((payment) => (
                    <TableRow key={payment.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {payment.paid_at ? formatDateTime(payment.paid_at) : "-"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            payment.direction === "in" ? "success" : "destructive"
                          }
                        >
                          {payment.direction === "in" ? "รับเงิน" : "จ่ายคืน"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {paymentMethodLabels[payment.method] ?? payment.method}
                        {payment.payment_method_label && (
                          <span data-testid="orders-id-span-5" className="text-xs text-muted-foreground">
                            {" · "}
                            {payment.payment_method_label}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        {formatTHB(payment.amount_satang)}
                      </TableCell>
                      <TableCell className="hidden max-w-[200px] truncate text-muted-foreground md:table-cell">
                        {payment.reference ?? "-"}
                      </TableCell>
                      <TableCell className="hidden max-w-[220px] truncate text-muted-foreground lg:table-cell">
                        {payment.note ?? "-"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}