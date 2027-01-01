"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

import { useAuthStore } from "@/stores/auth";
import type { Role } from "@/types/api";
import { NoAccess } from "@/components/dashboard/no-access";
import { PageHeader } from "@/components/layout/page-header";
import { AccountCard } from "@/components/settings/account-card";
import { AssistantSettingsCard } from "@/components/settings/assistant-settings-card";
import { ConditionDimensionsCard } from "@/components/settings/condition-dimensions-card";
import { DataQualityCard } from "@/components/settings/data-quality-card";
import { PaymentSettingsCard } from "@/components/settings/payment-settings-card";
import { RolePermissionsCard } from "@/components/settings/role-permissions-card";
import { TelegramSettingsCard } from "@/components/settings/telegram-settings-card";
import { WarrantySettingsCard } from "@/components/settings/warranty-settings-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const SETTINGS_ROLES: Role[] = ["owner", "admin"];

const SETTINGS_TABS = [
  { id: "payment", label: "รับชำระเงิน" },
  { id: "account", label: "บัญชีและสิทธิ์" },
  { id: "assistant", label: "ผู้ช่วย AI" },
  { id: "telegram", label: "Telegram" },
  { id: "warranty", label: "การรับประกัน" },
  { id: "conditions", label: "เงื่อนไขลูกค้า" },
  { id: "quality", label: "คุณภาพข้อมูล" },
] as const;

type SettingsTab = (typeof SETTINGS_TABS)[number]["id"];

function isSettingsTab(value: string | null): value is SettingsTab {
  return SETTINGS_TABS.some((tab) => tab.id === value);
}

function SettingsPageInner() {
  const searchParams = useSearchParams();
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && SETTINGS_ROLES.includes(role);
  const [tab, setTab] = useState<SettingsTab>("payment");

  // The tab lives in the URL so a refresh, shared link, or sidebar submenu click opens the same block.
  useEffect(() => {
    const requested = searchParams.get("tab");
    if (isSettingsTab(requested)) {
      setTab(requested);
    }
  }, [searchParams]);

  function selectTab(next: string) {
    if (!isSettingsTab(next)) {
      return;
    }
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url.toString());
  }

  if (!allowed) {
    return (
      <div id="settings-div-1" data-testid="settings-div-1" className="space-y-4">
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
    <div id="settings-div-2" data-testid="settings-div-2" className="space-y-4">
      <PageHeader
        title="ตั้งค่า"
        description="เลือกหัวข้อที่ต้องการดู — แต่ละแท็บโหลดเฉพาะข้อมูลของตัวเอง"
      />

      <Tabs value={tab} onValueChange={selectTab}>
        <TabsList data-testid="settings-TabsList-1" id="settings-TabsList-1" className="flex h-auto w-full flex-wrap justify-start gap-1">
          {SETTINGS_TABS.map((entry) => (
            <TabsTrigger data-testid="settings-TabsTrigger-1" id={`settings-TabsTrigger-1-${entry.id}`} key={entry.id} value={entry.id} className="text-xs">
              {entry.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent data-testid="settings-TabsContent-1" id="settings-TabsContent-1" value="payment" className="space-y-4">
          <PaymentSettingsCard />
        </TabsContent>
        <TabsContent data-testid="settings-TabsContent-2" id="settings-TabsContent-2" value="account" className="space-y-4">
          <AccountCard />
          <RolePermissionsCard />
        </TabsContent>
        <TabsContent data-testid="settings-TabsContent-assistant" id="settings-TabsContent-assistant" value="assistant" className="space-y-4">
          <AssistantSettingsCard />
        </TabsContent>
        <TabsContent data-testid="settings-TabsContent-telegram" id="settings-TabsContent-telegram" value="telegram" className="space-y-4">
          <TelegramSettingsCard />
        </TabsContent>
        <TabsContent data-testid="settings-TabsContent-warranty" id="settings-TabsContent-warranty" value="warranty" className="space-y-4">
          <WarrantySettingsCard />
        </TabsContent>
        <TabsContent data-testid="settings-TabsContent-3" id="settings-TabsContent-3" value="conditions" className="space-y-4">
          <ConditionDimensionsCard />
        </TabsContent>
        <TabsContent data-testid="settings-TabsContent-4" id="settings-TabsContent-4" value="quality" className="space-y-4">
          <DataQualityCard />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <SettingsPageInner />
    </Suspense>
  );
}