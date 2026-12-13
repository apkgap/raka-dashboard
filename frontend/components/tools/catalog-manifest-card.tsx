"use client";

import { RiSearchEyeLine } from "@remixicon/react";

import { CommandBlock } from "@/components/tools/command-block";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function CatalogManifestCard() {
  return (
    <Card data-testid="tools-catalog-manifest-card-Card-1" id="tools-catalog-manifest-card-Card-1" className="tools-catalog-manifest-card-Card-1">
      <CardHeader data-testid="tools-catalog-manifest-card-CardHeader-1" id="tools-catalog-manifest-card-CardHeader-1" className="tools-catalog-manifest-card-CardHeader-1">
        <div id="tools-catalog-manifest-card-div-1" data-testid="tools-catalog-manifest-card-div-1" className="flex flex-wrap items-center gap-2">
          <CardTitle data-testid="tools-catalog-manifest-card-CardTitle-1" id="tools-catalog-manifest-card-CardTitle-1" className="tools-catalog-manifest-card-CardTitle-1">อัปเดตแคตตาล็อกจาก manifest</CardTitle>
          <Badge data-testid="tools-catalog-manifest-card-Badge-1" id="tools-catalog-manifest-card-Badge-1" className="tools-catalog-manifest-card-Badge-1" variant="outline">รันบนเครื่อง server</Badge>
        </div>
        <CardDescription data-testid="tools-catalog-manifest-card-CardDescription-1" id="tools-catalog-manifest-card-CardDescription-1" className="tools-catalog-manifest-card-CardDescription-1">
          ซิงก์ข้อมูลสินค้าจาก{" "}
          <code id="tools-catalog-manifest-card-code-1" data-testid="tools-catalog-manifest-card-code-1" className="font-mono">data/products/enrichment-merged.json</code>{" "}
          เข้าตาราง products — รันจากโฟลเดอร์{" "}
          <code id="tools-catalog-manifest-card-code-2" data-testid="tools-catalog-manifest-card-code-2" className="font-mono">backend/</code>
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="tools-catalog-manifest-card-CardContent-1" id="tools-catalog-manifest-card-CardContent-1" className="space-y-4">
        <Alert data-testid="tools-catalog-manifest-card-Alert-1" id="tools-catalog-manifest-card-Alert-1" className="tools-catalog-manifest-card-Alert-1">
          <RiSearchEyeLine data-testid="tools-catalog-manifest-card-RiSearchEyeLine-1" id="tools-catalog-manifest-card-RiSearchEyeLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="tools-catalog-manifest-card-AlertTitle-1" id="tools-catalog-manifest-card-AlertTitle-1" className="tools-catalog-manifest-card-AlertTitle-1">สินค้าที่ไม่มีในแคตตาล็อกต้องใส่ -create</AlertTitle>
          <AlertDescription data-testid="tools-catalog-manifest-card-AlertDescription-1" id="tools-catalog-manifest-card-AlertDescription-1" className="tools-catalog-manifest-card-AlertDescription-1">
            ถ้าไม่ใส่ <code id="tools-catalog-manifest-card-code-3" data-testid="tools-catalog-manifest-card-code-3" className="font-mono">-create</code>{" "}
            ตัว import จะบล็อกสินค้าที่ไม่มี catalog match และจบด้วย exit code 1
            โดยไม่เขียนข้อมูล — ใช้ <code id="tools-catalog-manifest-card-code-4" data-testid="tools-catalog-manifest-card-code-4" className="font-mono">-apply -create</code>{" "}
            เมื่อต้องการให้สร้างสินค้าใหม่ให้ด้วย
          </AlertDescription>
        </Alert>

        <CommandBlock
          label="1) ตรวจก่อน (dry run)"
          command="go run ./cmd/import-products -manifest data/products/enrichment-merged.json"
          note="อ่านแคตตาล็อกเทียบกับ manifest แล้วพิมพ์ JSON report — ไม่เขียนอะไรลงฐานข้อมูล"
        />

        <CommandBlock
          label="2) อัปเดตเฉพาะสินค้าที่มีอยู่"
          command="go run ./cmd/import-products -manifest data/products/enrichment-merged.json -apply"
          note="อัปเดตเฉพาะคอลัมน์ที่ต่างจริง ใน transaction เดียว"
        />

        <CommandBlock
          label="3) อัปเดตและสร้างสินค้าใหม่"
          command="go run ./cmd/import-products -manifest data/products/enrichment-merged.json -apply -create"
          note="ต้องมี -create สำหรับสินค้าที่ไม่มี catalog match"
        />

        <div id="tools-catalog-manifest-card-div-2" data-testid="tools-catalog-manifest-card-div-2" className="space-y-2 text-sm text-muted-foreground">
          <p id="tools-catalog-manifest-card-p-1" className="tools-catalog-manifest-card-p-1" data-testid="tools-catalog-manifest-card-p-1">
            SKU ที่ตรงกันชนะเสมอและไม่ถูกเขียนทับ ถ้าไม่มี SKU ตัวจับคู่คือ
            brand + model แบบ normalize — ถ้าตรงมากกว่าหนึ่งตัว ทั้งรอบจะถูกบล็อก
            ไม่เลือกให้เอง
          </p>
          <p id="tools-catalog-manifest-card-p-2" className="tools-catalog-manifest-card-p-2" data-testid="tools-catalog-manifest-card-p-2">
            importer ไม่แตะ stock_qty และไม่สร้าง stock_movements
            การเปลี่ยนแปลงทุกครั้งถูกบันทึกใน audit_log (action=
            <code id="tools-catalog-manifest-card-code-5" data-testid="tools-catalog-manifest-card-code-5" className="font-mono">product.import</code>) — exit code 1
            หมายถึงมีสินค้าถูกบล็อกหรือรอบนั้นถูก rollback
          </p>
        </div>
      </CardContent>
    </Card>
  );
}