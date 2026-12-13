"use client";

import { useAuthStore } from "@/stores/auth";
import type { Role } from "@/types/api";
import { NoAccess } from "@/components/dashboard/no-access";
import { PageHeader } from "@/components/layout/page-header";
import { CatalogManifestCard } from "@/components/tools/catalog-manifest-card";
import { ExcelImportCard } from "@/components/tools/excel-import-card";
import { ProductImagesCard } from "@/components/tools/product-images-card";
import { ReconciliationCard } from "@/components/tools/reconciliation-card";

const TOOLS_ROLES: Role[] = ["owner", "admin"];

export default function ToolsPage() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && TOOLS_ROLES.includes(role);

  if (!allowed) {
    return (
      <div id="tools-div-1" data-testid="tools-div-1" className="space-y-4">
        <PageHeader
          title="เครื่องมือ"
          description="คำสั่งนำเข้าและจุดตรวจสอบข้อมูลสำหรับ owner และ admin"
        />
        <NoAccess
          title="ไม่มีสิทธิ์ใช้เครื่องมือ"
          description="หน้าเครื่องมือเปิดให้เฉพาะ owner และ admin เท่านั้น"
        />
      </div>
    );
  }

  return (
    <div id="tools-div-2" data-testid="tools-div-2" className="space-y-4">
      <PageHeader
        title="เครื่องมือ"
        description="งานที่ต้องรันบนเครื่อง server และจุดตรวจสอบข้อมูล — หน้านี้แสดงคำสั่งจริงแทนปุ่มที่กดแล้วไม่เกิดอะไรขึ้น"
      />
      <ExcelImportCard />
      <CatalogManifestCard />
      <ProductImagesCard />
      <ReconciliationCard />
    </div>
  );
}