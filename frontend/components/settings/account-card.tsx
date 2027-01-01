"use client";

import { RiInformationLine } from "@remixicon/react";

import { useAuthStore } from "@/stores/auth";
import { ROLE_LABELS } from "@/components/settings/role-labels";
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
import { Separator } from "@/components/ui/separator";

const CREATE_USER_COMMAND =
  "go run ./cmd/createuser -email owner@example.com -password 'รหัสผ่านอย่างน้อย8ตัว' -role manager";

export function AccountCard() {
  const user = useAuthStore((state) => state.user);

  return (
    <Card data-testid="settings-account-card-Card-1" id="settings-account-card-Card-1" className="settings-account-card-Card-1">
      <CardHeader data-testid="settings-account-card-CardHeader-1" id="settings-account-card-CardHeader-1" className="settings-account-card-CardHeader-1">
        <div id="settings-account-card-div-1" data-testid="settings-account-card-div-1" className="flex flex-wrap items-center gap-2">
          <CardTitle data-testid="settings-account-card-CardTitle-1" id="settings-account-card-CardTitle-1" className="settings-account-card-CardTitle-1">บัญชีที่ใช้อยู่</CardTitle>
          <Badge data-testid="settings-account-card-Badge-1" id="settings-account-card-Badge-1" className="settings-account-card-Badge-1" variant="outline">อ่านอย่างเดียว</Badge>
        </div>
        <CardDescription data-testid="settings-account-card-CardDescription-1" id="settings-account-card-CardDescription-1" className="settings-account-card-CardDescription-1">
          ข้อมูลของบัญชีที่กำลังเข้าสู่ระบบ
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="settings-account-card-CardContent-1" id="settings-account-card-CardContent-1" className="space-y-4">
        <div id="settings-account-card-div-2" data-testid="settings-account-card-div-2" className="grid gap-4 sm:grid-cols-2">
          <div id="settings-account-card-div-3" data-testid="settings-account-card-div-3" className="space-y-1">
            <p id="settings-account-card-p-1" data-testid="settings-account-card-p-1" className="text-xs text-muted-foreground">อีเมล</p>
            <p id="settings-account-card-p-2" data-testid="settings-account-card-p-2" className="break-all font-medium">{user?.email ?? "-"}</p>
          </div>
          <div id="settings-account-card-div-4" data-testid="settings-account-card-div-4" className="space-y-1">
            <p id="settings-account-card-p-3" data-testid="settings-account-card-p-3" className="text-xs text-muted-foreground">บทบาท</p>
            <div id="settings-account-card-div-6" data-testid="settings-account-card-div-6" className="flex flex-wrap items-center gap-2 font-medium">
              {user ? ROLE_LABELS[user.role] : "-"}
              {user && (
                <Badge data-testid="settings-account-card-Badge-2" id="settings-account-card-Badge-2" variant="secondary" className="font-mono text-xs">
                  {user.role}
                </Badge>
              )}
            </div>
          </div>
        </div>

        <Separator data-testid="settings-account-card-Separator-1" id="settings-account-card-Separator-1" className="settings-account-card-Separator-1" />

        <div id="settings-account-card-div-5" data-testid="settings-account-card-div-5" className="space-y-2 text-sm text-muted-foreground">
          <p id="settings-account-card-p-5" className="settings-account-card-p-5" data-testid="settings-account-card-p-5">
            บทบาทกำหนดเมนูที่มองเห็นและรายการที่แก้ไขได้
          </p>
          <div id="settings-account-card-div-7" className="settings-account-card-div-7" data-testid="settings-account-card-div-7">
            <p id="settings-account-card-p-6" className="settings-account-card-p-6" data-testid="settings-account-card-p-6">
              <strong data-testid="settings-account-card-strong-1" id="settings-account-card-strong-1" className="settings-account-card-strong-1">ต้นทุนและกำไรเห็นได้เฉพาะ owner</strong> — API ตัดฟิลด์
              ต้นทุน/กำไร/มาร์จินออกจากทุก response ให้บทบาทอื่น (พร้อม header
              <code id="settings-account-card-code-3" className="settings-account-card-code-3" data-testid="settings-account-card-code-3"> X-Margin-Redacted</code>)
              หน้าจอจึงซ่อนคอลัมน์และการ์ดที่เกี่ยวข้อง ไม่ใช่แค่ซ่อนด้วย CSS
            </p>
          </div>
        </div>

        <details className="space-y-3"><summary className="cursor-pointer text-sm font-medium">วิธีเพิ่มผู้ใช้สำหรับผู้ดูแลระบบ</summary>
        <Alert data-testid="settings-account-card-Alert-1" id="settings-account-card-Alert-1" className="settings-account-card-Alert-1">
          <RiInformationLine data-testid="settings-account-card-RiInformationLine-1" id="settings-account-card-RiInformationLine-1" className="h-4 w-4" />
          <AlertTitle data-testid="settings-account-card-AlertTitle-1" id="settings-account-card-AlertTitle-1" className="settings-account-card-AlertTitle-1">ยังไม่มีหน้าจัดการผู้ใช้</AlertTitle>
          <AlertDescription data-testid="settings-account-card-AlertDescription-1" id="settings-account-card-AlertDescription-1" className="space-y-2">
            <p id="settings-account-card-p-7" className="settings-account-card-p-7" data-testid="settings-account-card-p-7">
              ติดต่อผู้ดูแลระบบเพื่อสร้างบัญชี เปลี่ยนบทบาท หรือรีเซ็ตรหัสผ่าน
            </p>
            <p id="settings-account-card-p-8" className="settings-account-card-p-8" data-testid="settings-account-card-p-8">
              เพิ่มผู้ใช้ได้ด้วยคำสั่งบนเครื่องที่รัน backend (รันจากโฟลเดอร์{" "}
              <code id="settings-account-card-code-1" data-testid="settings-account-card-code-1" className="font-mono text-xs">backend/</code>):
            </p>
            <pre id="settings-account-card-pre-1" data-testid="settings-account-card-pre-1" className="overflow-x-auto rounded-md bg-muted p-3">
              <code id="settings-account-card-code-2" data-testid="settings-account-card-code-2" className="font-mono text-xs">{CREATE_USER_COMMAND}</code>
            </pre>
            <p id="settings-account-card-p-9" data-testid="settings-account-card-p-9" className="text-xs">
              role ที่รับ: owner, admin, manager, staff, viewer — รหัสผ่านต้อง
              ยาวอย่างน้อย 8 ตัวอักษร
            </p>
          </AlertDescription>
        </Alert>
        </details>
      </CardContent>
    </Card>
  );
}