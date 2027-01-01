"use client";

import { AssistantPanel } from "@/components/assistant/assistant-panel";
import { NoAccess } from "@/components/dashboard/no-access";
import { PageHeader } from "@/components/layout/page-header";
import { useAuthStore } from "@/stores/auth";

const ALLOWED_ROLES = ["owner", "admin", "manager"];

export default function AssistantPage() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && ALLOWED_ROLES.includes(role);

  if (!allowed) {
    return (
      <div id="assistant-denied" className="space-y-4">
        <PageHeader title="ผู้ช่วย AI" description="วางแชทหรือพูดสั่งงานเพื่อสรุปเป็นออเดอร์/สินค้า" />
        <NoAccess
          title="ไม่มีสิทธิ์ใช้งานผู้ช่วย AI"
          description="หน้านี้เปิดให้เฉพาะ owner, admin และ manager เท่านั้น"
        />
      </div>
    );
  }

  return (
    <div id="assistant-page" className="space-y-4">
      <PageHeader
        title="ผู้ช่วย AI (Agentic Chat)"
        description="วางข้อความแชทลูกค้า กดไมค์พูด หรือถามยอดขาย — ทุกคำสั่งบันทึกจะขึ้นการ์ดสรุปให้คุณกดยืนยันก่อนเสมอ"
      />
      <AssistantPanel />
    </div>
  );
}
