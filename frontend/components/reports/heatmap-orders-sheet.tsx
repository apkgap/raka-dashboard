"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RiExternalLinkLine } from "@remixicon/react";

import { getOrders } from "@/lib/api/orders";
import { formatCount, formatShortDate, formatTHB } from "@/lib/format";
import type { OrderListResponse } from "@/types/api";
import type { HeatmapCellSelection } from "@/components/charts/heatmap-card";
import { LoadError } from "@/components/dashboard/load-error";
import { OrderStatusBadge } from "@/components/dashboard/order-status";
import { Button } from "@/components/ui/button";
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

export function HeatmapOrdersSheet({
  selection,
  onClose,
}: {
  selection: HeatmapCellSelection | null;
  onClose: () => void;
}) {
  const [scope, setScope] = useState<"period" | "week">("period");
  const [data, setData] = useState<OrderListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    setScope("period");
  }, [selection?.key, selection?.from, selection?.to]);

  const hasWeek = Boolean(
    selection?.weekFrom &&
      selection?.weekTo &&
      (selection.weekFrom !== selection.from ||
        selection.weekTo !== selection.to),
  );
  const activeFrom =
    scope === "week" && selection?.weekFrom
      ? selection.weekFrom
      : selection?.from;
  const activeTo =
    scope === "week" && selection?.weekTo ? selection.weekTo : selection?.to;

  useEffect(() => {
    if (!selection || !activeFrom || !activeTo) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getOrders(
      {
        from: activeFrom,
        to: activeTo,
        channel: selection.channel,
        price_grade: selection.priceGrade,
        talk_grade: selection.talkGrade,
        query: selection.query,
        page: 1,
        limit: selection.weekday !== undefined ? 100 : 50,
      },
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) {
          return;
        }
        if (selection.weekday !== undefined) {
          const filtered = result.items.filter((order) => {
            const day = new Date(`${order.sale_day}T00:00:00`).getDay();
            return (day + 6) % 7 === selection.weekday;
          });
          setData({
            ...result,
            items: filtered,
            total: filtered.length,
          });
        } else {
          setData(result);
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err
              : new Error("โหลดรายการออเดอร์ไม่สำเร็จ"),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [selection, activeFrom, activeTo]);

  const title =
    scope === "week" && activeFrom && activeTo
      ? `ออเดอร์สัปดาห์ ${formatShortDate(activeFrom)} – ${formatShortDate(activeTo)}`
      : selection?.weekday !== undefined
        ? `ออเดอร์ทุกวัน${selection.label}`
        : selection
          ? `ออเดอร์ ${selection.label}`
          : "รายการออเดอร์";

  const ordersParams = new URLSearchParams();
  if (activeFrom && activeTo) {
    ordersParams.set("from", activeFrom);
    ordersParams.set("to", activeTo);
  }
  if (selection?.channel) ordersParams.set("channel", selection.channel);
  if (selection?.priceGrade) ordersParams.set("price_grade", selection.priceGrade);
  if (selection?.talkGrade) ordersParams.set("talk_grade", selection.talkGrade);
  if (selection?.query) ordersParams.set("query", selection.query);
  const ordersHref = ordersParams.toString()
    ? `/orders?${ordersParams.toString()}`
    : "/orders";

  return (
    <EntitySheet
      open={selection !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title={title}
      description={
        activeFrom && activeTo
          ? activeFrom === activeTo
            ? `วันที่ ${formatShortDate(activeFrom)} · แสดงเฉพาะออเดอร์ในวันนั้น (กดที่เลขออเดอร์เพื่อดูรายละเอียด)`
            : `ช่วง ${formatShortDate(activeFrom)} – ${formatShortDate(activeTo)} · รวมออเดอร์ตามช่วงวันที่เลือกในหน้าหลัก (กดที่เลขออเดอร์เพื่อดูรายละเอียด)`
          : "แสดงรายการออเดอร์ตามตัวกรองที่เลือก (กดที่เลขออเดอร์เพื่อดูรายละเอียด)"
      }
      size="lg"
      desktopCentered
      footer={{
        secondary: (
          <Button asChild variant="outline" className="w-full sm:w-auto">
            <Link href={ordersHref}>
              <RiExternalLinkLine className="h-4 w-4" />
              เปิดในหน้ารายการออเดอร์
            </Link>
          </Button>
        ),
        cancelLabel: "ปิดหน้าต่าง",
      }}
    >
      {hasWeek && selection && (
        <div data-testid="reports-heatmap-orders-sheet-div-1" id="reports-heatmap-orders-sheet-div-1" className="flex flex-wrap items-center gap-2">
          <Button data-testid="reports-heatmap-orders-sheet-Button-1" id="reports-heatmap-orders-sheet-Button-1" className="reports-heatmap-orders-sheet-Button-1"
            type="button"
            size="sm"
            variant={scope === "period" ? "default" : "outline"}
            onClick={() => setScope("period")}
          >
            เฉพาะวันนี้ ({selection.label})
          </Button>
          <Button data-testid="reports-heatmap-orders-sheet-Button-2" id="reports-heatmap-orders-sheet-Button-2" className="reports-heatmap-orders-sheet-Button-2"
            type="button"
            size="sm"
            variant={scope === "week" ? "default" : "outline"}
            onClick={() => setScope("week")}
          >
            ทั้งสัปดาห์ ({formatShortDate(selection.weekFrom ?? "")} –{" "}
            {formatShortDate(selection.weekTo ?? "")})
          </Button>
        </div>
      )}

      {error && (
        <LoadError error={error} notReadyPath="/api/v1/orders" />
      )}

      {loading ? (
        <div data-testid="reports-heatmap-orders-sheet-div-2" id="reports-heatmap-orders-sheet-div-2" className="space-y-2">
          <Skeleton data-testid="reports-heatmap-orders-sheet-Skeleton-1" id="reports-heatmap-orders-sheet-Skeleton-1" className="h-9 w-full" />
          <Skeleton data-testid="reports-heatmap-orders-sheet-Skeleton-2" id="reports-heatmap-orders-sheet-Skeleton-2" className="h-9 w-full" />
          <Skeleton data-testid="reports-heatmap-orders-sheet-Skeleton-3" id="reports-heatmap-orders-sheet-Skeleton-3" className="h-9 w-full" />
        </div>
      ) : data && data.items.length === 0 ? (
        <p data-testid="reports-heatmap-orders-sheet-p-1" id="reports-heatmap-orders-sheet-p-1" className="py-8 text-center text-sm text-muted-foreground">
          ไม่พบรายการออเดอร์ในช่วงเวลานี้
        </p>
      ) : data ? (
        <div data-testid="reports-heatmap-orders-sheet-div-3" id="reports-heatmap-orders-sheet-div-3" className="space-y-2">
          <p data-testid="reports-heatmap-orders-sheet-p-2" id="reports-heatmap-orders-sheet-p-2" className="text-xs text-muted-foreground">
            แสดง {formatCount(data.items.length)} จาก{" "}
            {formatCount(data.total)} รายการ
          </p>
          <Table data-testid="reports-heatmap-orders-sheet-Table-1" id="reports-heatmap-orders-sheet-Table-1" className="reports-heatmap-orders-sheet-Table-1">
            <TableHeader data-testid="reports-heatmap-orders-sheet-TableHeader-1" id="reports-heatmap-orders-sheet-TableHeader-1" className="reports-heatmap-orders-sheet-TableHeader-1">
              <TableRow data-testid="reports-heatmap-orders-sheet-TableRow-1" id="reports-heatmap-orders-sheet-TableRow-1" className="reports-heatmap-orders-sheet-TableRow-1">
                <TableHead data-testid="reports-heatmap-orders-sheet-TableHead-1" id="reports-heatmap-orders-sheet-TableHead-1" className="reports-heatmap-orders-sheet-TableHead-1">เลขออเดอร์</TableHead>
                <TableHead data-testid="reports-heatmap-orders-sheet-TableHead-2" id="reports-heatmap-orders-sheet-TableHead-2" className="reports-heatmap-orders-sheet-TableHead-2">วันที่</TableHead>
                <TableHead data-testid="reports-heatmap-orders-sheet-TableHead-3" id="reports-heatmap-orders-sheet-TableHead-3" className="reports-heatmap-orders-sheet-TableHead-3">ลูกค้า</TableHead>
                <TableHead data-testid="reports-heatmap-orders-sheet-TableHead-4" id="reports-heatmap-orders-sheet-TableHead-4" className="reports-heatmap-orders-sheet-TableHead-4">สถานะ</TableHead>
                <TableHead data-testid="reports-heatmap-orders-sheet-TableHead-5" id="reports-heatmap-orders-sheet-TableHead-5" className="text-right">ยอดขาย</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody data-testid="reports-heatmap-orders-sheet-TableBody-1" id="reports-heatmap-orders-sheet-TableBody-1" className="reports-heatmap-orders-sheet-TableBody-1">
              {data.items.map((order) => (
                <TableRow data-testid="reports-heatmap-orders-sheet-TableRow-2" id={`reports-heatmap-orders-sheet-TableRow-2-${order.id}`} className="reports-heatmap-orders-sheet-TableRow-2" key={order.id}>
                  <TableCell data-testid="reports-heatmap-orders-sheet-TableCell-1" id={`reports-heatmap-orders-sheet-TableCell-1-${order.id}`} className="whitespace-nowrap font-medium">
                    <Link data-testid="reports-heatmap-orders-sheet-Link-1" id={`reports-heatmap-orders-sheet-Link-1-${order.id}`}
                      href={`/orders/${order.order_no}`}
                      className="text-primary underline-offset-4 hover:underline"
                    >
                      {order.order_no}
                    </Link>
                  </TableCell>
                  <TableCell data-testid="reports-heatmap-orders-sheet-TableCell-2" id={`reports-heatmap-orders-sheet-TableCell-2-${order.id}`} className="whitespace-nowrap text-muted-foreground">
                    {formatShortDate(order.sale_day)}
                  </TableCell>
                  <TableCell data-testid="reports-heatmap-orders-sheet-TableCell-3" id={`reports-heatmap-orders-sheet-TableCell-3-${order.id}`} className="max-w-[180px] truncate">
                    {order.customer_name}
                  </TableCell>
                  <TableCell data-testid="reports-heatmap-orders-sheet-TableCell-4" id={`reports-heatmap-orders-sheet-TableCell-4-${order.id}`} className="reports-heatmap-orders-sheet-TableCell-4">
                    <OrderStatusBadge status={order.status} />
                  </TableCell>
                  <TableCell data-testid="reports-heatmap-orders-sheet-TableCell-5" id={`reports-heatmap-orders-sheet-TableCell-5-${order.id}`} className="whitespace-nowrap text-right tabular-nums">
                    {formatTHB(order.revenue_satang)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
    </EntitySheet>
  );
}
