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
    <Badge variant="success">ได้</Badge>
  ) : (
    <Badge variant="outline" className="text-muted-foreground">
      ไม่ได้
    </Badge>
  );
}

export function RolePermissionsCard() {
  const rows = ROLE_ORDER.map((role) => PERMISSIONS[role]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>สิทธิ์การใช้งาน</CardTitle>
        <CardDescription>
          ห้าบทบาทในระบบและสิ่งที่แต่ละบทบาททำได้ — แยกตาม route group ของ API
          ไม่ใช่การตั้งค่าที่แก้ได้จากหน้าจอ
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>บทบาท</TableHead>
              <TableHead>อ่านข้อมูล</TableHead>
              <TableHead>เพิ่ม / แก้ไข</TableHead>
              <TableHead>เห็นต้นทุน / กำไร</TableHead>
              <TableHead>หน้าจอที่เปิดให้</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.role}>
                <TableCell className="whitespace-nowrap">
                  <span data-testid="settings-role-permissions-card-span-1" className="font-medium">{ROLE_LABELS[row.role]}</span>
                  <span data-testid="settings-role-permissions-card-span-2" className="ml-2 font-mono text-[10px] text-muted-foreground">
                    {row.role}
                  </span>
                </TableCell>
                <TableCell>
                  <PermissionMark allowed={row.read} />
                </TableCell>
                <TableCell>
                  <PermissionMark allowed={row.write} />
                </TableCell>
                <TableCell>
                  <PermissionMark allowed={row.cost} />
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {row.screens}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <div data-testid="settings-role-permissions-card-div-1" className="space-y-1 text-xs text-muted-foreground">
          <p data-testid="settings-role-permissions-card-p-1">
            ที่มา: <code data-testid="settings-role-permissions-card-code-1" className="font-mono">docs/api-contract.md</code> §Access
            — read = owner, admin, manager, viewer; write = owner, admin, manager
          </p>
          <p data-testid="settings-role-permissions-card-p-2">
            staff อยู่นอกทั้งสองกลุ่มโดยตั้งใจ เพราะ payload ของ API ชุดนี้มีต้นทุน
            และกำไรอยู่ในตัว
          </p>
        </div>
      </CardContent>
    </Card>
  );
}