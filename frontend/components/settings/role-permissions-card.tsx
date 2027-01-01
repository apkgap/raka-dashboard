"use client";

import type { Role } from "@/types/api";
import { ROLE_LABELS, ROLE_ORDER } from "@/components/settings/role-labels";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type PermissionRow = {
  role: Role;
  read: boolean;
  write: boolean;
  del: boolean;
  cost: boolean;
  screens: string;
};

const PERMISSIONS: Record<Role, PermissionRow> = {
  owner: {
    role: "owner",
    read: true,
    write: true,
    del: true,
    cost: true,
    screens: "ทุกหน้า รวมลบข้อมูล ต้นทุน/กำไร ตั้งค่า และเครื่องมือ",
  },
  admin: {
    role: "admin",
    read: true,
    write: true,
    del: false,
    cost: false,
    screens: "ทุกหน้า (ยกเว้นลบข้อมูลและต้นทุน/กำไร)",
  },
  manager: {
    role: "manager",
    read: true,
    write: true,
    del: false,
    cost: false,
    screens: "สินค้า ออเดอร์ สมาชิก QR และรายงาน (ไม่เห็นต้นทุน/กำไร ลบไม่ได้)",
  },
  viewer: {
    role: "viewer",
    read: true,
    write: false,
    del: false,
    cost: false,
    screens: "ดูสินค้าและราคาขายได้อย่างเดียว (เข้าดูสมาชิก/ต้นทุน/กำไรไม่ได้)",
  },
  staff: {
    role: "staff",
    read: false,
    write: false,
    del: false,
    cost: false,
    screens: "เข้าได้เฉพาะหน้าสร้าง QR รับเงินเท่านั้น",
  },
};

function PermissionMark({ allowed }: { allowed: boolean }) {
  return allowed ? (
    <Badge data-testid="settings-role-permissions-card-Badge-1" id="settings-role-permissions-card-Badge-1" className="settings-role-permissions-card-Badge-1" variant="success">ได้</Badge>
  ) : (
    <Badge data-testid="settings-role-permissions-card-Badge-2" id="settings-role-permissions-card-Badge-2" variant="outline" className="text-muted-foreground">
      ไม่ได้
    </Badge>
  );
}

export function RolePermissionsCard() {
  const rows = ROLE_ORDER.map((role) => PERMISSIONS[role]);

  return (
    <Card data-testid="settings-role-permissions-card-Card-1" id="settings-role-permissions-card-Card-1" className="settings-role-permissions-card-Card-1">
      <CardHeader data-testid="settings-role-permissions-card-CardHeader-1" id="settings-role-permissions-card-CardHeader-1" className="settings-role-permissions-card-CardHeader-1">
        <CardTitle data-testid="settings-role-permissions-card-CardTitle-1" id="settings-role-permissions-card-CardTitle-1" className="settings-role-permissions-card-CardTitle-1">สิทธิ์การใช้งาน</CardTitle>
        <CardDescription data-testid="settings-role-permissions-card-CardDescription-1" id="settings-role-permissions-card-CardDescription-1" className="settings-role-permissions-card-CardDescription-1">
          ห้าบทบาทในระบบและสิ่งที่แต่ละบทบาททำได้ — บังคับทั้งฝั่ง API และหน้าจอ
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="settings-role-permissions-card-CardContent-1" id="settings-role-permissions-card-CardContent-1" className="space-y-3">
        {/* Mobile & Tablet card list */}
        <div id="settings-role-permissions-mobile" className="space-y-2.5 md:hidden">
          {rows.map((row) => (
            <div
              id={`settings-role-permissions-card-item-${row.role}`}
              key={row.role}
              className="space-y-2.5 rounded-lg border bg-card p-3.5"
            >
              <div id={`settings-role-permissions-card-head-${row.role}`} className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{ROLE_LABELS[row.role]}</span>
                <span className="font-mono text-xs text-muted-foreground">{row.role}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2.5 py-1.5">
                  <span className="text-muted-foreground">อ่านข้อมูล</span>
                  <PermissionMark allowed={row.read} />
                </div>
                <div className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2.5 py-1.5">
                  <span className="text-muted-foreground">เพิ่ม / แก้ไข</span>
                  <PermissionMark allowed={row.write} />
                </div>
                <div className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2.5 py-1.5">
                  <span className="text-muted-foreground">ลบข้อมูล</span>
                  <PermissionMark allowed={row.del} />
                </div>
                <div className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2.5 py-1.5">
                  <span className="text-muted-foreground">ต้นทุน / กำไร</span>
                  <PermissionMark allowed={row.cost} />
                </div>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {row.screens}
              </p>
            </div>
          ))}
        </div>

        {/* Desktop table */}
        <div id="settings-role-permissions-desktop" className="hidden overflow-x-auto md:block">
          <Table data-testid="settings-role-permissions-card-Table-1" id="settings-role-permissions-card-Table-1" className="settings-role-permissions-card-Table-1">
            <TableHeader data-testid="settings-role-permissions-card-TableHeader-1" id="settings-role-permissions-card-TableHeader-1" className="settings-role-permissions-card-TableHeader-1">
              <TableRow data-testid="settings-role-permissions-card-TableRow-1" id="settings-role-permissions-card-TableRow-1" className="settings-role-permissions-card-TableRow-1">
                <TableHead data-testid="settings-role-permissions-card-TableHead-1" id="settings-role-permissions-card-TableHead-1" className="settings-role-permissions-card-TableHead-1 whitespace-nowrap">บทบาท</TableHead>
                <TableHead data-testid="settings-role-permissions-card-TableHead-2" id="settings-role-permissions-card-TableHead-2" className="settings-role-permissions-card-TableHead-2 whitespace-nowrap">อ่านข้อมูล</TableHead>
                <TableHead data-testid="settings-role-permissions-card-TableHead-3" id="settings-role-permissions-card-TableHead-3" className="settings-role-permissions-card-TableHead-3 whitespace-nowrap">เพิ่ม / แก้ไข</TableHead>
                <TableHead data-testid="settings-role-permissions-card-TableHead-del" id="settings-role-permissions-card-TableHead-del" className="whitespace-nowrap">ลบข้อมูล</TableHead>
                <TableHead data-testid="settings-role-permissions-card-TableHead-4" id="settings-role-permissions-card-TableHead-4" className="settings-role-permissions-card-TableHead-4 whitespace-nowrap">เห็นต้นทุน / กำไร</TableHead>
                <TableHead data-testid="settings-role-permissions-card-TableHead-5" id="settings-role-permissions-card-TableHead-5" className="settings-role-permissions-card-TableHead-5 whitespace-nowrap">หน้าจอที่เปิดให้</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody data-testid="settings-role-permissions-card-TableBody-1" id="settings-role-permissions-card-TableBody-1" className="settings-role-permissions-card-TableBody-1">
              {rows.map((row) => (
                <TableRow data-testid="settings-role-permissions-card-TableRow-2" id={`settings-role-permissions-card-TableRow-2-${row.role}`} className="settings-role-permissions-card-TableRow-2" key={row.role}>
                  <TableCell data-testid="settings-role-permissions-card-TableCell-1" id={`settings-role-permissions-card-TableCell-1-${row.role}`} className="whitespace-nowrap">
                    <span id={`settings-role-permissions-card-span-1-${row.role}`} data-testid="settings-role-permissions-card-span-1" className="font-medium">{ROLE_LABELS[row.role]}</span>
                    <span id={`settings-role-permissions-card-span-2-${row.role}`} data-testid="settings-role-permissions-card-span-2" className="ml-2 font-mono text-xs text-muted-foreground">
                      {row.role}
                    </span>
                  </TableCell>
                  <TableCell data-testid="settings-role-permissions-card-TableCell-2" id={`settings-role-permissions-card-TableCell-2-${row.role}`} className="settings-role-permissions-card-TableCell-2 whitespace-nowrap">
                    <PermissionMark allowed={row.read} />
                  </TableCell>
                  <TableCell data-testid="settings-role-permissions-card-TableCell-3" id={`settings-role-permissions-card-TableCell-3-${row.role}`} className="settings-role-permissions-card-TableCell-3 whitespace-nowrap">
                    <PermissionMark allowed={row.write} />
                  </TableCell>
                  <TableCell data-testid="settings-role-permissions-card-TableCell-del" id={`settings-role-permissions-card-TableCell-del-${row.role}`} className="whitespace-nowrap">
                    <PermissionMark allowed={row.del} />
                  </TableCell>
                  <TableCell data-testid="settings-role-permissions-card-TableCell-4" id={`settings-role-permissions-card-TableCell-4-${row.role}`} className="settings-role-permissions-card-TableCell-4 whitespace-nowrap">
                    <PermissionMark allowed={row.cost} />
                  </TableCell>
                  <TableCell data-testid="settings-role-permissions-card-TableCell-5" id={`settings-role-permissions-card-TableCell-5-${row.role}`} className="text-muted-foreground">
                    {row.screens}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div id="settings-role-permissions-card-div-1" data-testid="settings-role-permissions-card-div-1" className="space-y-1 text-xs text-muted-foreground">
          <p id="settings-role-permissions-card-p-1" className="settings-role-permissions-card-p-1" data-testid="settings-role-permissions-card-p-1">
            ต้นทุนและกำไรถูกตัดออกจาก API ตั้งแต่ฝั่ง server สำหรับทุกบทบาทยกเว้น owner
          </p>
          <p id="settings-role-permissions-card-p-2" className="settings-role-permissions-card-p-2" data-testid="settings-role-permissions-card-p-2">
            การลบข้อมูล (DELETE) เปิดเฉพาะ owner เท่านั้น ส่วน viewer เข้าดูสมาชิกไม่ได้ และ staff ใช้ได้เฉพาะหน้าสร้าง QR รับเงิน
          </p>
        </div>
      </CardContent>
    </Card>
  );
}