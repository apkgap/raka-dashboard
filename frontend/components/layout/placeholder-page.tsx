import Link from "next/link";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function PlaceholderPage({
  title,
  description,
  phase = "Phase 1",
  note,
}: {
  title: string;
  description: string;
  phase?: string;
  note?: string;
}) {
  return (
    <div id="layout-placeholder-page-div-1" data-testid="layout-placeholder-page-div-1" className="space-y-4">
      <PageHeader
        title={title}
        description={description}
        actions={<Badge variant="outline">{phase}</Badge>}
      />

      <Card data-testid="layout-placeholder-page-Card-1" id="layout-placeholder-page-Card-1" className="layout-placeholder-page-Card-1">
        <CardHeader data-testid="layout-placeholder-page-CardHeader-1" id="layout-placeholder-page-CardHeader-1" className="layout-placeholder-page-CardHeader-1">
          <CardTitle data-testid="layout-placeholder-page-CardTitle-1" id="layout-placeholder-page-CardTitle-1" className="layout-placeholder-page-CardTitle-1">หน้านี้อยู่ในแผนพัฒนา</CardTitle>
          <CardDescription data-testid="layout-placeholder-page-CardDescription-1" id="layout-placeholder-page-CardDescription-1" className="layout-placeholder-page-CardDescription-1">
            {note ??
              "โครงหน้าและเมนูพร้อมแล้ว ส่วนข้อมูลจริงจะเชื่อมกับ Go API ในเฟสถัดไป"}
          </CardDescription>
        </CardHeader>
        <CardContent data-testid="layout-placeholder-page-CardContent-1" id="layout-placeholder-page-CardContent-1" className="flex flex-wrap gap-2">
          <Button data-testid="layout-placeholder-page-Button-1" id="layout-placeholder-page-Button-1" className="layout-placeholder-page-Button-1" asChild variant="outline">
            <Link data-testid="layout-placeholder-page-Link-1" id="layout-placeholder-page-Link-1" className="layout-placeholder-page-Link-1" href="/">กลับไปภาพรวม</Link>
          </Button>
          <Button data-testid="layout-placeholder-page-Button-2" id="layout-placeholder-page-Button-2" className="layout-placeholder-page-Button-2" asChild variant="ghost">
            <Link data-testid="layout-placeholder-page-Link-2" id="layout-placeholder-page-Link-2" className="layout-placeholder-page-Link-2" href="/orders/new">สร้างออเดอร์ (POS)</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}