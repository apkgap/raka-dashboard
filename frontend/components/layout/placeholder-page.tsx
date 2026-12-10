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
    <div data-testid="layout-placeholder-page-div-1" className="space-y-4">
      <PageHeader
        title={title}
        description={description}
        actions={<Badge variant="outline">{phase}</Badge>}
      />

      <Card>
        <CardHeader>
          <CardTitle>หน้านี้อยู่ในแผนพัฒนา</CardTitle>
          <CardDescription>
            {note ??
              "โครงหน้าและเมนูพร้อมแล้ว ส่วนข้อมูลจริงจะเชื่อมกับ Go API ในเฟสถัดไป"}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/">กลับไปภาพรวม</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href="/orders/new">สร้างออเดอร์ (POS)</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}