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
    <Card>
      <CardHeader>
        <CardTitle>กระทบยอดกับ Excel</CardTitle>
        <CardDescription>
          ผลตรวจสอบตัวเลขระหว่างสมุดงานเดิมกับฐานข้อมูล อยู่ในแผง
          &quot;ตรวจสอบความตรงกับสมุดงาน&quot; ของหน้าข้อมูลย้อนหลัง
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div data-testid="tools-reconciliation-card-div-1" className="space-y-2 text-sm text-muted-foreground">
          <p data-testid="tools-reconciliation-card-p-1">
            <code data-testid="tools-reconciliation-card-code-1" className="font-mono">legacy_profit_satang</code>{" "}
            คือกำไรที่พิมพ์ไว้ในไฟล์ Excel (ค่าที่กรอกมือ) ระบบเก็บไว้เพื่อกระทบยอดกับต้นฉบับเท่านั้น
          </p>
          <p data-testid="tools-reconciliation-card-p-2">
            <code data-testid="tools-reconciliation-card-code-2" className="font-mono">profit_satang</code>{" "}
            คือกำไรที่ระบบคำนวณเองจากยอดขาย + ค่าส่งที่เก็บได้ − ต้นทุน − ค่าส่งจริง
            − ค่าธรรมเนียม
          </p>
        </div>

        <Alert>
          <RiFileCheckLine className="h-4 w-4" />
          <AlertTitle>กระทบยอดกับคอลัมน์ legacy</AlertTitle>
          <AlertDescription>
            15 จาก 217 แถวในไฟล์มีกำไรที่ไม่ตรงกับสูตรใด ๆ จึงกระทบยอดกับ{" "}
            <code data-testid="tools-reconciliation-card-code-3" className="font-mono">legacy_profit_satang</code>{" "}
            ไม่ใช่ <code data-testid="tools-reconciliation-card-code-4" className="font-mono">profit_satang</code> —
            ผลของรอบนำเข้าล่าสุดมาจาก{" "}
            <code data-testid="tools-reconciliation-card-code-5" className="font-mono">GET /api/v1/workbook/reconciliations</code>
          </AlertDescription>
        </Alert>

        <Button asChild variant="outline" size="sm" className="w-fit">
          <Link href="/workbook">
            เปิดแผงกระทบยอดในหน้าข้อมูลย้อนหลัง
            <RiArrowRightLine className="h-4 w-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}