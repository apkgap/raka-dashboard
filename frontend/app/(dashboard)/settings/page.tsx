"use client";

import { useAuthStore } from "@/stores/auth";
import type { Role } from "@/types/api";
import { NoAccess } from "@/components/dashboard/no-access";
import { PageHeader } from "@/components/layout/page-header";
import { AccountCard } from "@/components/settings/account-card";
import { ConditionDimensionsCard } from "@/components/settings/condition-dimensions-card";
import { DataQualityCard } from "@/components/settings/data-quality-card";
import { PaymentSettingsCard } from "@/components/settings/payment-settings-card";
import { RolePermissionsCard } from "@/components/settings/role-permissions-card";

const SETTINGS_ROLES: Role[] = ["owner", "admin"];

export default function SettingsPage() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && SETTINGS_ROLES.includes(role);

  if (!allowed) {
    return (
      <div data-testid="settings-div-1" className="space-y-4">
        <PageHeader
          title="ตั้งค่า"
          description="บัญชีและสิทธิ์การใช้งานสำหรับ owner และ admin"
        />
        <NoAccess
          title="ไม่มีสิทธิ์ดูหน้าตั้งค่า"
          description="หน้าตั้งค่าเปิดให้เฉพาะ owner และ admin เท่านั้น"
        />
      </div>
    );
  }

  return (
    <div data-testid="settings-div-2" className="space-y-4">
      <PageHeader
        title="ตั้งค่า"
        description="บัญชีที่ใช้อยู่ สิทธิ์การใช้งาน เงื่อนไขลูกค้า และคุณภาพข้อมูล — ทั้งหมดอ่านอย่างเดียว"
      />
      <PaymentSettingsCard />
      <AccountCard />
      <RolePermissionsCard />
      <ConditionDimensionsCard />
      <DataQualityCard />
    </div>
  );
}