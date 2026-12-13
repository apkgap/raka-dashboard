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
    <Card>
      <CardHeader>
        <div data-testid="settings-account-card-div-1" className="flex flex-wrap items-center gap-2">
          <CardTitle>บัญชีที่ใช้อยู่</CardTitle>
          <Badge variant="outline">อ่านอย่างเดียว</Badge>
        </div>
        <CardDescription>
          ข้อมูลจาก session ปัจจุบัน (GET /api/v1/auth/me)
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div data-testid="settings-account-card-div-2" className="grid gap-4 sm:grid-cols-2">
          <div data-testid="settings-account-card-div-3" className="space-y-1">
            <p data-testid="settings-account-card-p-1" className="text-xs text-muted-foreground">อีเมล</p>
            <p data-testid="settings-account-card-p-2" className="break-all font-medium">{user?.email ?? "-"}</p>
          </div>
          <div data-testid="settings-account-card-div-4" className="space-y-1">
            <p data-testid="settings-account-card-p-3" className="text-xs text-muted-foreground">บทบาท</p>
            <div data-testid="settings-account-card-div-6" className="flex flex-wrap items-center gap-2 font-medium">
              {user ? ROLE_LABELS[user.role] : "-"}
              {user && (
                <Badge variant="secondary" className="font-mono text-xs">
                  {user.role}
                </Badge>
              )}
            </div>
          </div>
        </div>

        <Separator />

        <div data-testid="settings-account-card-div-5" className="space-y-2 text-sm text-muted-foreground">
          <p data-testid="settings-account-card-p-5">
            บทบาทของบัญชีนี้เป็นตัวตัดสินสิทธิ์ทั้งแอป ตั้งแต่เมนู หน้าจอ
            ไปจนถึง endpoint ฝั่ง API
          </p>
          <div data-testid="settings-account-card-div-7">
            บัญชี{" "}
            <Badge variant="secondary" className="font-mono text-xs">
              staff
            </Badge>{" "}
            ไม่อยู่ในกลุ่มอ่านหรือเขียนของ API ชุดนี้ จึงไม่เห็นต้นทุน
            (cost) และกำไร (profit) — ตัวเลขทั้งสองอยู่ใน payload ของ API
            ชุดนั้นทุก endpoint
          </div>
        </div>

        <Alert>
          <RiInformationLine className="h-4 w-4" />
          <AlertTitle>ยังไม่มีหน้าจัดการผู้ใช้</AlertTitle>
          <AlertDescription className="space-y-2">
            <p data-testid="settings-account-card-p-7">
              Go API ยังไม่มี endpoint สำหรับสร้างผู้ใช้ เปลี่ยน role
              หรือรีเซ็ตรหัสผ่าน หน้านี้จึงไม่แสดงฟอร์มที่กดแล้วไม่เกิดอะไรขึ้น
            </p>
            <p data-testid="settings-account-card-p-8">
              เพิ่มผู้ใช้ได้ด้วยคำสั่งบนเครื่องที่รัน backend (รันจากโฟลเดอร์{" "}
              <code data-testid="settings-account-card-code-1" className="font-mono text-xs">backend/</code>):
            </p>
            <pre data-testid="settings-account-card-pre-1" className="overflow-x-auto rounded-md bg-muted p-3">
              <code data-testid="settings-account-card-code-2" className="font-mono text-xs">{CREATE_USER_COMMAND}</code>
            </pre>
            <p data-testid="settings-account-card-p-9" className="text-xs">
              role ที่รับ: owner, admin, manager, staff, viewer — รหัสผ่านต้อง
              ยาวอย่างน้อย 8 ตัวอักษร
            </p>
          </AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  );
}