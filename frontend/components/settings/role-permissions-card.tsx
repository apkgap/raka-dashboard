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
  cost: boolean;
  screens: string;
};

// Derived from the route groups in docs/api-contract.md §Access:
// read = owner/admin/manager/viewer, write = owner/admin/manager.
// The screens column follows components/layout/nav-items.ts.
const PERMISSIONS: Record<Role, PermissionRow> = {
  owner: {
    role: "owner",
    read: true,
    write: true,
    cost: true,
    screens: "ทุกหน้า รวมหน้าตั้งค่าและเครื่องมือ",
  },
  admin: {
    role: "admin",
    read: true,
    write: true,
    cost: true,
    screens: "ทุกหน้า รวมหน้าตั้งค่าและเครื่องมือ",
  },
  manager: {
    role: "manager",
    read: true,
    write: true,
    cost: true,
    screens: "ทุกหน้ายกเว้นหน้าตั้งค่าและเครื่องมือ",
  },
  viewer: {
    role: "viewer",
    read: true,
    write: false,
    cost: true,
    screens: "อ่านรายงานและข้อมูลได้อย่างเดียว",
  },
  staff: {
    role: "staff",
    read: false,
    write: false,
    cost: false,
    screens: "ไม่มีหน้าไหนเรียก API ชุดนี้ได้ (ได้ 403)",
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
          ห้าบทบาทในระบบและสิ่งที่แต่ละบทบาททำได้ — แยกตาม route group ของ API
          ไม่ใช่การตั้งค่าที่แก้ได้จากหน้าจอ
        </CardDescription>
      </CardHeader>
      <CardContent data-testid="settings-role-permissions-card-CardContent-1" id="settings-role-permissions-card-CardContent-1" className="space-y-3">
        <Table data-testid="settings-role-permissions-card-Table-1" id="settings-role-permissions-card-Table-1" className="settings-role-permissions-card-Table-1">
          <TableHeader data-testid="settings-role-permissions-card-TableHeader-1" id="settings-role-permissions-card-TableHeader-1" className="settings-role-permissions-card-TableHeader-1">
            <TableRow data-testid="settings-role-permissions-card-TableRow-1" id="settings-role-permissions-card-TableRow-1" className="settings-role-permissions-card-TableRow-1">
              <TableHead data-testid="settings-role-permissions-card-TableHead-1" id="settings-role-permissions-card-TableHead-1" className="settings-role-permissions-card-TableHead-1">บทบาท</TableHead>
              <TableHead data-testid="settings-role-permissions-card-TableHead-2" id="settings-role-permissions-card-TableHead-2" className="settings-role-permissions-card-TableHead-2">อ่านข้อมูล</TableHead>
              <TableHead data-testid="settings-role-permissions-card-TableHead-3" id="settings-role-permissions-card-TableHead-3" className="settings-role-permissions-card-TableHead-3">เพิ่ม / แก้ไข</TableHead>
              <TableHead data-testid="settings-role-permissions-card-TableHead-4" id="settings-role-permissions-card-TableHead-4" className="settings-role-permissions-card-TableHead-4">เห็นต้นทุน / กำไร</TableHead>
              <TableHead data-testid="settings-role-permissions-card-TableHead-5" id="settings-role-permissions-card-TableHead-5" className="settings-role-permissions-card-TableHead-5">หน้าจอที่เปิดให้</TableHead>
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
                <TableCell data-testid="settings-role-permissions-card-TableCell-2" id={`settings-role-permissions-card-TableCell-2-${row.role}`} className="settings-role-permissions-card-TableCell-2">
                  <PermissionMark allowed={row.read} />
                </TableCell>
                <TableCell data-testid="settings-role-permissions-card-TableCell-3" id={`settings-role-permissions-card-TableCell-3-${row.role}`} className="settings-role-permissions-card-TableCell-3">
                  <PermissionMark allowed={row.write} />
                </TableCell>
                <TableCell data-testid="settings-role-permissions-card-TableCell-4" id={`settings-role-permissions-card-TableCell-4-${row.role}`} className="settings-role-permissions-card-TableCell-4">
                  <PermissionMark allowed={row.cost} />
                </TableCell>
                <TableCell data-testid="settings-role-permissions-card-TableCell-5" id={`settings-role-permissions-card-TableCell-5-${row.role}`} className="text-muted-foreground">
                  {row.screens}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <div id="settings-role-permissions-card-div-1" data-testid="settings-role-permissions-card-div-1" className="space-y-1 text-xs text-muted-foreground">
          <p id="settings-role-permissions-card-p-1" className="settings-role-permissions-card-p-1" data-testid="settings-role-permissions-card-p-1">
            ที่มา: <code id="settings-role-permissions-card-code-1" data-testid="settings-role-permissions-card-code-1" className="font-mono">docs/api-contract.md</code> §Access
            — read = owner, admin, manager, viewer; write = owner, admin, manager
          </p>
          <p id="settings-role-permissions-card-p-2" className="settings-role-permissions-card-p-2" data-testid="settings-role-permissions-card-p-2">
            staff อยู่นอกทั้งสองกลุ่มโดยตั้งใจ เพราะ payload ของ API ชุดนี้มีต้นทุน
            และกำไรอยู่ในตัว
          </p>
        </div>
      </CardContent>
    </Card>
  );
}