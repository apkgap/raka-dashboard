"use client";

import Link from "next/link";
import { RiArrowRightLine, RiHistoryLine, RiTerminalBoxLine } from "@remixicon/react";

import { CommandBlock } from "@/components/tools/command-block";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function ExcelImportCard() {
  return (
    <Card data-testid="tools-excel-import-card-Card-1" id="tools-excel-import-card-Card-1" className="tools-excel-import-card-Card-1">
      <CardHeader data-testid="tools-excel-import-card-CardHeader-1" id="tools-excel-import-card-CardHeader-1" className="tools-excel-import-card-CardHeader-1">
        <div id="tools-excel-import-card-div-1" data-testid="tools-excel-import-card-div-1" className="flex flex-wrap items-center gap-2">
          <CardTitle data-testid="tools-excel-import-card-CardTitle-1" id="tools-excel-import-card-CardTitle-1" className="tools-excel-import-card-CardTitle-1">นำเข้าข้อมูลจาก Excel</CardTitle>
          <Badge data-testid="tools-excel-import-card-Badge-1" id="tools-excel-import-card-Badge-1" className="tools-excel-import-card-Badge-1" variant="outline">รันบนเครื่อง server</Badge>
        </div>
        <CardDescription data-testid="tools-excel-import-card-CardDescription-1" id="tools-excel-import-card-CardDescription-1" className="tools-excel-import-card-CardDescription-1">
          นำเข้า sales_report_fb_chats.xlsx เข้าฐานข้อมูล — ขั้นตอนตาม README
          §18.3 พร้อม argument ที่สคริปต์กำหนด รันจากโฟลเดอร์ <code id="tools-excel-import-card-code-1" data-testid="tools-excel-import-card-code-1" className="font-mono">backend/</code>{" "}
          และใช้ DATABASE_URL ชุดเดียวกับ API
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="tools-excel-import-card-CardContent-1" id="tools-excel-import-card-CardContent-1" className="space-y-4">
        <Alert data-testid="tools-excel-import-card-Alert-1" id="tools-excel-import-card-Alert-1" className="tools-excel-import-card-Alert-1">
          <RiTerminalBoxLine data-testid="tools-excel-import-card-RiTerminalBoxLine-1" id="tools-excel-import-card-RiTerminalBoxLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="tools-excel-import-card-AlertTitle-1" id="tools-excel-import-card-AlertTitle-1" className="tools-excel-import-card-AlertTitle-1">ไม่มีปุ่มนำเข้าในหน้านี้</AlertTitle>
          <AlertDescription data-testid="tools-excel-import-card-AlertDescription-1" id="tools-excel-import-card-AlertDescription-1" className="tools-excel-import-card-AlertDescription-1">
            การนำเข้าเขียนข้อมูลทั้งชุดและต้องอ่าน log เต็ม ๆ ก่อนสรุปผล
            หน้าจอนี้จึงแสดงคำสั่งให้รันใน terminal แทนปุ่มที่กดแล้วไม่รู้ว่าเกิดอะไรขึ้น
            ตัวสคริปต์อ่านไฟล์ Excel อย่างเดียว ไม่แก้ไฟล์ต้นฉบับ
          </AlertDescription>
        </Alert>

        <CommandBlock
          label="1) อัปเดต schema ก่อน"
          command={
            'export DATABASE_URL="postgres://<user>:<password>@localhost:5433/raka?sslmode=disable"\ngo run ./cmd/migrate -command up'
          }
          note="ใช้ค่าเดียวกับที่ API ใช้ต่อฐานข้อมูล (ดู backend/.env ของเครื่องนั้น)"
        />

        <CommandBlock
          label="2) ตรวจยอดในไฟล์ (ไม่ต่อฐานข้อมูล)"
          command="python imports/prepare_sales_workbook.py ../sales_report_fb_chats.xlsx --check"
          note="พิมพ์หนึ่งบรรทัดต่อเมตริก (metric=observed expected=... ok|DIFF) และจบด้วย exit code 1 เมื่อเจอ DIFF"
        />

        <CommandBlock
          label="3) ดูแผนนำเข้า (dry run)"
          command="python imports/prepare_sales_workbook.py ../sales_report_fb_chats.xlsx --dry-run"
          note="พิมพ์แผน staging และเป้ายอดที่ต้องกระทบยอด ไม่เขียนอะไรลงฐานข้อมูล"
        />

        <CommandBlock
          label="4) เขียนสคริปต์ import จริง"
          command={
            "python imports/prepare_sales_workbook.py ../sales_report_fb_chats.xlsx --importer imports/sales_workbook.sql --output ../.tmp/sales_import.sql"
          }
          note="โหมดเขียนจริงต้องมี --importer และ --output ตามที่สคริปต์กำหนด ไฟล์ SQL เก็บไว้นอกไฟล์ที่ commit"
        />

        <CommandBlock
          label="5) รันไฟล์ SQL กับฐานข้อมูล"
          command='psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f ../.tmp/sales_import.sql'
          note="ใช้ใน shell เดียวกับข้อ 1 เพื่อให้ $DATABASE_URL ยังอยู่ — ถ้าเครื่องไม่มี psql ให้รันผ่าน container เช่น docker exec -i <container> psql -U postgres -d raka -v ON_ERROR_STOP=1 < ../.tmp/sales_import.sql"
        />

        <div id="tools-excel-import-card-div-2" data-testid="tools-excel-import-card-div-2" className="space-y-2 text-sm text-muted-foreground">
          <p id="tools-excel-import-card-p-1" className="tools-excel-import-card-p-1" data-testid="tools-excel-import-card-p-1">
            ตัวเลขที่ต้องได้ของแต่ละชีตอยู่ใน README §18.3 และจะถูกบันทึกใน
            workbook_reconciliations ทุกครั้งที่นำเข้าสำเร็จ — ค่าที่พิมพ์ไว้ในไฟล์
            คือตัวที่ใช้กระทบยอด ไม่ใช่ค่าที่ระบบคำนวณใหม่
          </p>
          <p id="tools-excel-import-card-p-2" className="tools-excel-import-card-p-2" data-testid="tools-excel-import-card-p-2">
            ถ้ายอดกระทบยอดไม่ตรงแม้แต่ตัวเดียว transaction ทั้งรอบจะ abort
            และไม่เหลือข้อมูลครึ่งชุด —{" "}
            <code id="tools-excel-import-card-code-2" data-testid="tools-excel-import-card-code-2" className="font-mono">--allow-drift</code>{" "}
            ใช้เฉพาะเมื่อตั้งใจ แล้วระบบจะบันทึกส่วนต่างลง audit_log แทนการหยุด
          </p>
        </div>

        <Button data-testid="tools-excel-import-card-Button-1" id="tools-excel-import-card-Button-1" asChild variant="outline" size="sm" className="w-fit">
          <Link data-testid="tools-excel-import-card-Link-1" id="tools-excel-import-card-Link-1" className="tools-excel-import-card-Link-1" href="/workbook">
            <RiHistoryLine data-testid="tools-excel-import-card-RiHistoryLine-1" id="tools-excel-import-card-RiHistoryLine-1" className="h-4 w-4" />
            เปิดหน้าข้อมูลย้อนหลัง (/workbook)
            <RiArrowRightLine data-testid="tools-excel-import-card-RiArrowRightLine-1" id="tools-excel-import-card-RiArrowRightLine-1" className="h-4 w-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}