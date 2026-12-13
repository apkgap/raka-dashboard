"use client";

import Link from "next/link";
import { RiArrowRightLine, RiFileCheckLine } from "@remixicon/react";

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

export function ReconciliationCard() {
  return (
    <Card data-testid="tools-reconciliation-card-Card-1" id="tools-reconciliation-card-Card-1" className="tools-reconciliation-card-Card-1">
      <CardHeader data-testid="tools-reconciliation-card-CardHeader-1" id="tools-reconciliation-card-CardHeader-1" className="tools-reconciliation-card-CardHeader-1">
        <CardTitle data-testid="tools-reconciliation-card-CardTitle-1" id="tools-reconciliation-card-CardTitle-1" className="tools-reconciliation-card-CardTitle-1">กระทบยอดกับ Excel</CardTitle>
        <CardDescription data-testid="tools-reconciliation-card-CardDescription-1" id="tools-reconciliation-card-CardDescription-1" className="tools-reconciliation-card-CardDescription-1">
          ผลตรวจสอบตัวเลขระหว่างสมุดงานเดิมกับฐานข้อมูล อยู่ในแผง
          &quot;ตรวจสอบความตรงกับสมุดงาน&quot; ของหน้าข้อมูลย้อนหลัง
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="tools-reconciliation-card-CardContent-1" id="tools-reconciliation-card-CardContent-1" className="space-y-4">
        <div id="tools-reconciliation-card-div-1" data-testid="tools-reconciliation-card-div-1" className="space-y-2 text-sm text-muted-foreground">
          <p id="tools-reconciliation-card-p-1" className="tools-reconciliation-card-p-1" data-testid="tools-reconciliation-card-p-1">
            <code id="tools-reconciliation-card-code-1" data-testid="tools-reconciliation-card-code-1" className="font-mono">legacy_profit_satang</code>{" "}
            คือกำไรที่พิมพ์ไว้ในไฟล์ Excel (ค่าที่กรอกมือ) ระบบเก็บไว้เพื่อกระทบยอดกับต้นฉบับเท่านั้น
          </p>
          <p id="tools-reconciliation-card-p-2" className="tools-reconciliation-card-p-2" data-testid="tools-reconciliation-card-p-2">
            <code id="tools-reconciliation-card-code-2" data-testid="tools-reconciliation-card-code-2" className="font-mono">profit_satang</code>{" "}
            คือกำไรที่ระบบคำนวณเองจากยอดขาย + ค่าส่งที่เก็บได้ − ต้นทุน − ค่าส่งจริง
            − ค่าธรรมเนียม
          </p>
        </div>

        <Alert data-testid="tools-reconciliation-card-Alert-1" id="tools-reconciliation-card-Alert-1" className="tools-reconciliation-card-Alert-1">
          <RiFileCheckLine data-testid="tools-reconciliation-card-RiFileCheckLine-1" id="tools-reconciliation-card-RiFileCheckLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="tools-reconciliation-card-AlertTitle-1" id="tools-reconciliation-card-AlertTitle-1" className="tools-reconciliation-card-AlertTitle-1">กระทบยอดกับคอลัมน์ legacy</AlertTitle>
          <AlertDescription data-testid="tools-reconciliation-card-AlertDescription-1" id="tools-reconciliation-card-AlertDescription-1" className="tools-reconciliation-card-AlertDescription-1">
            15 จาก 217 แถวในไฟล์มีกำไรที่ไม่ตรงกับสูตรใด ๆ จึงกระทบยอดกับ{" "}
            <code id="tools-reconciliation-card-code-3" data-testid="tools-reconciliation-card-code-3" className="font-mono">legacy_profit_satang</code>{" "}
            ไม่ใช่ <code id="tools-reconciliation-card-code-4" data-testid="tools-reconciliation-card-code-4" className="font-mono">profit_satang</code> —
            ผลของรอบนำเข้าล่าสุดมาจาก{" "}
            <code id="tools-reconciliation-card-code-5" data-testid="tools-reconciliation-card-code-5" className="font-mono">GET /api/v1/workbook/reconciliations</code>
          </AlertDescription>
        </Alert>

        <Button data-testid="tools-reconciliation-card-Button-1" id="tools-reconciliation-card-Button-1" asChild variant="outline" size="sm" className="w-fit">
          <Link data-testid="tools-reconciliation-card-Link-1" id="tools-reconciliation-card-Link-1" className="tools-reconciliation-card-Link-1" href="/workbook">
            เปิดแผงกระทบยอดในหน้าข้อมูลย้อนหลัง
            <RiArrowRightLine data-testid="tools-reconciliation-card-RiArrowRightLine-1" id="tools-reconciliation-card-RiArrowRightLine-1" className="h-4 w-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}