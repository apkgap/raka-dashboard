"use client";

import Link from "next/link";
import { RiAlertLine, RiCheckboxCircleLine, RiInboxUnarchiveLine } from "@remixicon/react";

import { formatTHB } from "@/lib/format";
import type { CreateOrderResponse } from "@/types/api";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { OrderStatusBadge } from "@/components/dashboard/order-status";

export function PosOrderResult({
  result,
  onNewOrder,
}: {
  result: CreateOrderResponse;
  onNewOrder: () => void;
}) {
  // POST /orders answers with the GET /orders/{id} payload under `order`.
  const detail = result.order;
  const order = detail.order;

  return (
    <div id="pos-order-result-div-1" data-testid="pos-order-result-div-1" className="space-y-4">
      <Alert data-testid="pos-order-result-Alert-1" id="pos-order-result-Alert-1" className="pos-order-result-Alert-1">
        <RiCheckboxCircleLine data-testid="pos-order-result-RiCheckboxCircleLine-1" id="pos-order-result-RiCheckboxCircleLine-1" className="h-4 w-4" />
        <AlertTitle data-testid="pos-order-result-AlertTitle-1" id="pos-order-result-AlertTitle-1" className="pos-order-result-AlertTitle-1">บันทึกออเดอร์แล้ว</AlertTitle>
        <AlertDescription data-testid="pos-order-result-AlertDescription-1" id="pos-order-result-AlertDescription-1" className="pos-order-result-AlertDescription-1">
          ระบบสร้างเลขออเดอร์และคำนวณยอดขายให้เรียบร้อยแล้ว
        </AlertDescription>
      </Alert>

      {result.summary?.below_cost && (
        <Alert data-testid="pos-order-result-Alert-2" id="pos-order-result-Alert-2" className="pos-order-result-Alert-2" variant="warning">
          <RiAlertLine data-testid="pos-order-result-RiAlertLine-1" id="pos-order-result-RiAlertLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="pos-order-result-AlertTitle-2" id="pos-order-result-AlertTitle-2" className="pos-order-result-AlertTitle-2">มีรายการที่ตั้งราคาต่ำกว่าต้นทุน</AlertTitle>
          <AlertDescription data-testid="pos-order-result-AlertDescription-2" id="pos-order-result-AlertDescription-2" className="pos-order-result-AlertDescription-2">
            ระบบบันทึกออเดอร์ให้แล้ว แต่มีสินค้าอย่างน้อยหนึ่งรายการที่ราคาขายต่ำกว่าต้นทุน
            ณ วันขาย (below_cost: true) กำไรของออเดอร์นี้จึงอาจติดลบ
          </AlertDescription>
        </Alert>
      )}

      {!result.stock_deducted && (
        <Alert data-testid="pos-order-result-Alert-3" id="pos-order-result-Alert-3" className="pos-order-result-Alert-3" variant="warning">
          <RiInboxUnarchiveLine data-testid="pos-order-result-RiInboxUnarchiveLine-1" id="pos-order-result-RiInboxUnarchiveLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="pos-order-result-AlertTitle-3" id="pos-order-result-AlertTitle-3" className="pos-order-result-AlertTitle-3">ยังไม่ตัดสต็อก</AlertTitle>
          <AlertDescription data-testid="pos-order-result-AlertDescription-3" id="pos-order-result-AlertDescription-3" className="pos-order-result-AlertDescription-3">
            ออเดอร์นี้บันทึกโดยไม่ตัดสต็อกสินค้า (stock_deducted: false)
            เพราะระบบตัดสต็อกยังไม่เปิดใช้งานรอบนี้ กรุณาปรับสต็อกเองที่หน้าสินค้า
            ถ้าต้องการให้ตัวเลขคงเหลือตรง
          </AlertDescription>
        </Alert>
      )}

      <Card data-testid="pos-order-result-Card-1" id="pos-order-result-Card-1" className="pos-order-result-Card-1">
        <CardHeader data-testid="pos-order-result-CardHeader-1" id="pos-order-result-CardHeader-1" className="pos-order-result-CardHeader-1">
          <div id="pos-order-result-div-2" data-testid="pos-order-result-div-2" className="flex flex-wrap items-center gap-2">
            <CardTitle data-testid="pos-order-result-CardTitle-1" id="pos-order-result-CardTitle-1" className="text-2xl">{order.order_no}</CardTitle>
            <OrderStatusBadge status={order.status} />
            <Badge data-testid="pos-order-result-Badge-1" id="pos-order-result-Badge-1" className="pos-order-result-Badge-1" variant="outline">{order.customer_name}</Badge>
          </div>
          <CardDescription data-testid="pos-order-result-CardDescription-1" id="pos-order-result-CardDescription-1" className="pos-order-result-CardDescription-1">
            เลขออเดอร์นี้ใช้ค้นหาในหน้ารายการออเดอร์ และอ้างอิงเวลาติดต่อลูกค้า
          </CardDescription>
        </CardHeader>
        <CardContent data-testid="pos-order-result-CardContent-1" id="pos-order-result-CardContent-1" className="space-y-4">
          <dl id="pos-order-result-dl-1" data-testid="pos-order-result-dl-1" className="grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
            <div id="pos-order-result-div-3" data-testid="pos-order-result-div-3" className="space-y-1">
              <dt id="pos-order-result-dt-1" data-testid="pos-order-result-dt-1" className="text-xs text-muted-foreground">ยอดขาย</dt>
              <dd id="pos-order-result-dd-1" data-testid="pos-order-result-dd-1" className="font-medium tabular-nums">
                {formatTHB(order.revenue_satang)}
              </dd>
            </div>
            <div id="pos-order-result-div-4" data-testid="pos-order-result-div-4" className="space-y-1">
              <dt id="pos-order-result-dt-2" data-testid="pos-order-result-dt-2" className="text-xs text-muted-foreground">ชำระแล้ว</dt>
              <dd id="pos-order-result-dd-2" data-testid="pos-order-result-dd-2" className="font-medium tabular-nums">
                {formatTHB(order.paid_satang)}
              </dd>
            </div>
            <div id="pos-order-result-div-5" data-testid="pos-order-result-div-5" className="space-y-1">
              <dt id="pos-order-result-dt-3" data-testid="pos-order-result-dt-3" className="text-xs text-muted-foreground">คงค้าง</dt>
              <dd id="pos-order-result-dd-3" data-testid="pos-order-result-dd-3" className="font-medium tabular-nums">
                {formatTHB(order.due_total_satang)}
              </dd>
            </div>
            <div id="pos-order-result-div-6" data-testid="pos-order-result-div-6" className="space-y-1">
              <dt id="pos-order-result-dt-4" data-testid="pos-order-result-dt-4" className="text-xs text-muted-foreground">จำนวนสินค้า</dt>
              <dd id="pos-order-result-dd-4" data-testid="pos-order-result-dd-4" className="font-medium tabular-nums">
                {order.qty_total} ชิ้น
              </dd>
            </div>
          </dl>

          <div id="pos-order-result-div-7" data-testid="pos-order-result-div-7" className="flex flex-wrap gap-2">
            <Button data-testid="pos-order-result-Button-1" id="pos-order-result-Button-1" className="pos-order-result-Button-1" asChild>
              <Link data-testid="pos-order-result-Link-1" id="pos-order-result-Link-1" className="pos-order-result-Link-1" href={`/orders/${order.order_no}`}>เปิดรายละเอียดออเดอร์</Link>
            </Button>
            <Button data-testid="pos-order-result-Button-2" id="pos-order-result-Button-2" className="pos-order-result-Button-2" variant="outline" onClick={onNewOrder}>
              สร้างออเดอร์ใหม่
            </Button>
            <Button data-testid="pos-order-result-Button-3" id="pos-order-result-Button-3" className="pos-order-result-Button-3" asChild variant="ghost">
              <Link data-testid="pos-order-result-Link-2" id="pos-order-result-Link-2" className="pos-order-result-Link-2" href="/orders">ไปที่รายการออเดอร์</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}