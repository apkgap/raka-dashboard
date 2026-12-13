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
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild>
          <Link href="/orders/new">
            ไปที่สร้างออเดอร์ (POS)
            <RiArrowRightLine className="h-4 w-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}