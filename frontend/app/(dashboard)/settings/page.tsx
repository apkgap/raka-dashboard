"use client";

import { Suspense } from "react";
import {
  RiWallet3Line,
  RiUserSettingsLine,
  RiSparkling2Line,
  RiTelegramLine,
  RiLineLine,
  RiShieldCheckLine,
  RiFileList3Line,
  RiDatabase2Line,
  RiArrowDownSLine,
} from "@remixicon/react";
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
import { LineSettingsCard } from "@/components/settings/line-settings-card";
import { WarrantySettingsCard } from "@/components/settings/warranty-settings-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const SETTINGS_ROLES: Role[] = ["owner", "admin"];

const SETTINGS_TABS = [
  {
    id: "payment",
    label: "รับชำระเงิน",
    icon: RiWallet3Line,
    description: "จัดการช่องทางรับเงินของร้าน",
  },
  {
    id: "account",
    label: "บัญชีและสิทธิ์",
    icon: RiUserSettingsLine,
    description: "ตรวจสอบข้อมูลบัญชีและสิทธิ์ของแต่ละบทบาท",
  },
  {
    id: "assistant",
    label: "ผู้ช่วย AI",
    icon: RiSparkling2Line,
    description: "เลือกผู้ให้บริการและตั้งค่าการทำงานของไอต้า",
  },
  {
    id: "telegram",
    label: "Telegram",
    icon: RiTelegramLine,
    description: "จัดการการแจ้งเตือนและเวลาส่งสรุปยอดขาย",
  },
  {
    id: "line",
    label: "LINE",
    icon: RiLineLine,
    description: "ส่งแจ้งเตือนและสรุปยอดขายเข้า LINE OA / กลุ่ม",
  },
  {
    id: "warranty",
    label: "การรับประกัน",
    icon: RiShieldCheckLine,
    description: "แก้ไขเงื่อนไขและส่งออกเอกสารการรับประกัน",
  },
  {
    id: "conditions",
    label: "เงื่อนไขลูกค้า",
    icon: RiFileList3Line,
    description: "กำหนดเกณฑ์สำหรับจัดกลุ่มลูกค้า",
  },
  {
    id: "quality",
    label: "คุณภาพข้อมูล",
    icon: RiDatabase2Line,
    description: "ตรวจสอบข้อมูลที่ต้องแก้ไขในระบบ",
  },
] as const;

type SettingsTab = (typeof SETTINGS_TABS)[number]["id"];

function isSettingsTab(value: string | null): value is SettingsTab {
  return SETTINGS_TABS.some((tab) => tab.id === value);
}

function SettingsPageInner() {
  const searchParams = useSearchParams();
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && SETTINGS_ROLES.includes(role);
  const active =
    SETTINGS_TABS.find((item) => item.id === searchParams.get("tab")) ??
    SETTINGS_TABS[0];
  const tab = active.id;

  function selectTab(next: string) {
    if (!isSettingsTab(next)) {
      return;
    }

    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url.toString());
  }

  if (!allowed) {
    return (
      <div
        id="settings-div-1"
        data-testid="settings-div-1"
        className="min-w-0 space-y-4 [overflow-wrap:anywhere] [&>.bg-card]:shadow-none"
      >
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
    <div id="settings-div-2" data-testid="settings-div-2">
      <Tabs
        value={tab}
        onValueChange={selectTab}
        orientation="vertical"
        activationMode="manual"
        className="grid min-w-0 gap-5 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-6 xl:grid-cols-[15rem_minmax(0,1fr)]"
      >
        <aside className="hidden border-r pr-4 lg:block xl:pr-5">
          <div className="sticky top-20">
            <h2 className="mb-5 text-xl font-semibold">การตั้งค่า</h2>
            <TabsList
              id="settings-TabsList-1"
              data-testid="settings-TabsList-1"
              aria-label="หมวดการตั้งค่า"
              className="flex w-full flex-col items-stretch gap-1.5 bg-transparent p-0 text-foreground"
            >
              {SETTINGS_TABS.map(({ icon: Icon, id, label }) => (
                <TabsTrigger
                  key={id}
                  data-testid="settings-TabsTrigger-1"
                  value={id}
                  className="justify-start gap-3 rounded-lg px-3 py-3 text-base font-medium hover:bg-muted data-[state=active]:bg-[#1f3123] data-[state=active]:font-medium data-[state=active]:text-[#f0e3c2] dark:data-[state=active]:bg-[#324831]"
                >
                  <Icon className="size-5" aria-hidden />
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </aside>
        <div className="min-w-0 space-y-4">
          <div className="relative lg:hidden">
            <active.icon
              aria-hidden
              className="pointer-events-none absolute left-3 top-3 size-5"
            />
            <select
              aria-label="หมวดการตั้งค่า"
              value={tab}
              onChange={(e) => selectTab(e.target.value)}
              className="h-11 w-full appearance-none rounded-lg border bg-card px-11 font-medium focus-visible:ring-2 focus-visible:ring-ring"
            >
              {SETTINGS_TABS.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
            <RiArrowDownSLine
              aria-hidden
              className="pointer-events-none absolute right-3 top-3 size-5"
            />
          </div>
          {tab !== "payment" && (
            <header>
              <h1 className="text-xl font-semibold sm:text-2xl">
                {active.label}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {active.description}
              </p>
            </header>
          )}
          <TabsContent
            data-testid="settings-TabsContent-1"
            value="payment"
            className="min-w-0 space-y-4 [overflow-wrap:anywhere] [&>.bg-card]:shadow-none"
          >
            <PaymentSettingsCard />
          </TabsContent>
          <TabsContent
            data-testid="settings-TabsContent-2"
            value="account"
            className="min-w-0 space-y-4 [overflow-wrap:anywhere] [&>.bg-card]:shadow-none"
          >
            <AccountCard />
            <RolePermissionsCard />
          </TabsContent>
          <TabsContent
            data-testid="settings-TabsContent-assistant"
            value="assistant"
            className="min-w-0 space-y-4 [overflow-wrap:anywhere] [&>.bg-card]:shadow-none"
          >
            <AssistantSettingsCard />
          </TabsContent>
          <TabsContent
            data-testid="settings-TabsContent-telegram"
            value="telegram"
            className="min-w-0 space-y-4 [overflow-wrap:anywhere] [&>.bg-card]:shadow-none"
          >
            <TelegramSettingsCard />
          </TabsContent>
          <TabsContent
            data-testid="settings-TabsContent-line"
            value="line"
            className="min-w-0 space-y-4 [overflow-wrap:anywhere] [&>.bg-card]:shadow-none"
          >
            <LineSettingsCard />
          </TabsContent>
          <TabsContent
            data-testid="settings-TabsContent-warranty"
            value="warranty"
            className="min-w-0 space-y-4 [overflow-wrap:anywhere] [&>.bg-card]:shadow-none"
          >
            <WarrantySettingsCard />
          </TabsContent>
          <TabsContent
            data-testid="settings-TabsContent-3"
            value="conditions"
            className="min-w-0 space-y-4 [overflow-wrap:anywhere] [&>.bg-card]:shadow-none"
          >
            <ConditionDimensionsCard />
          </TabsContent>
          <TabsContent
            data-testid="settings-TabsContent-4"
            value="quality"
            className="min-w-0 space-y-4 [overflow-wrap:anywhere] [&>.bg-card]:shadow-none"
          >
            <DataQualityCard />
          </TabsContent>
        </div>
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
