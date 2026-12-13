"use client";

import Link from "next/link";
import { RiArrowRightLine } from "@remixicon/react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function NoAccess({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <Card data-testid="dashboard-no-access-Card-1" id="dashboard-no-access-Card-1" className="dashboard-no-access-Card-1">
      <CardHeader data-testid="dashboard-no-access-CardHeader-1" id="dashboard-no-access-CardHeader-1" className="dashboard-no-access-CardHeader-1">
        <CardTitle data-testid="dashboard-no-access-CardTitle-1" id="dashboard-no-access-CardTitle-1" className="dashboard-no-access-CardTitle-1">{title}</CardTitle>
        <CardDescription data-testid="dashboard-no-access-CardDescription-1" id="dashboard-no-access-CardDescription-1" className="dashboard-no-access-CardDescription-1">{description}</CardDescription>
      </CardHeader>
      <CardContent data-testid="dashboard-no-access-CardContent-1" id="dashboard-no-access-CardContent-1" className="dashboard-no-access-CardContent-1">
        <Button data-testid="dashboard-no-access-Button-1" id="dashboard-no-access-Button-1" className="dashboard-no-access-Button-1" asChild>
          <Link data-testid="dashboard-no-access-Link-1" id="dashboard-no-access-Link-1" className="dashboard-no-access-Link-1" href="/orders/new">
            ไปที่สร้างออเดอร์ (POS)
            <RiArrowRightLine data-testid="dashboard-no-access-RiArrowRightLine-1" id="dashboard-no-access-RiArrowRightLine-1" className="h-4 w-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}