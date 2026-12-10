"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, GitMerge } from "lucide-react";

import { ApiError } from "@/lib/api/client";
import { mergeCustomers } from "@/lib/api/customers";
import type { CustomerMergeResponse } from "@/types/api";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

function mergeErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "merge_has_orders":
        return "ลูกค้าต้นทางมีออเดอร์อยู่ จึงรวมไม่ได้ ให้ย้ายออเดอร์ก่อนหรือรวมจากอีกฝั่ง";
      case "merge_same_customer":
        return "ลูกค้าต้นทางและปลายทางเป็นรายเดียวกัน";
      case "customer_not_found":
        return "ไม่พบลูกค้าปลายทางตามรหัสที่ระบุ";
      default:
        return error.message;
    }
  }
  return error instanceof Error ? error.message : "รวมลูกค้าไม่สำเร็จ";
}

export function MergeCustomerSheet({
  fromId,
  fromName,
  disabled,
}: {
  fromId: number;
  fromName: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [targetId, setTargetId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CustomerMergeResponse | null>(null);

  const parsedTarget = Number(targetId);
  const targetValid =
    Number.isInteger(parsedTarget) &&
    parsedTarget > 0 &&
    parsedTarget !== fromId;

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setError(null);
      setResult(null);
      setTargetId("");
    }
  }

  async function handleMerge() {
    if (!targetValid) {
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const merged = await mergeCustomers(fromId, parsedTarget);
      setResult(merged);
    } catch (err: unknown) {
      setError(mergeErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" disabled={disabled}>
          <GitMerge className="h-4 w-4" />
          รวมลูกค้า
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="flex flex-col">
        <SheetHeader>
          <SheetTitle>รวมลูกค้า</SheetTitle>
          <SheetDescription>
            รวม &quot;{fromName}&quot; (id {fromId}) เข้ากับลูกค้าปลายทาง
            ประวัติแชทและรายการปิดการขายจะถูกย้ายไปที่ปลายทาง
            และรายการต้นทางจะถูกซ่อนจากระบบ
          </SheetDescription>
        </SheetHeader>

        <div data-testid="customers-merge-sheet-div-1" className="flex-1 space-y-4 overflow-y-auto py-4">
          {!result && (
            <>
              <div data-testid="customers-merge-sheet-div-2" className="space-y-1.5">
                <Label htmlFor="merge-target-id">
                  รหัสลูกค้าปลายทาง (id)
                </Label>
                <Input
                  id="merge-target-id"
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={targetId}
                  onChange={(event) => setTargetId(event.target.value)}
                  placeholder="เช่น 5"
                />
                <p data-testid="customers-merge-sheet-p-1" className="text-xs text-muted-foreground">
                  ระบบจะปฏิเสธถ้าลูกค้าต้นทางยังมีออเดอร์อยู่
                  หรือถ้าระบุรหัสเดียวกัน
                </p>
              </div>

              {error && (
                <Alert variant="destructive">
                  <AlertTitle>รวมลูกค้าไม่สำเร็จ</AlertTitle>
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
            </>
          )}

          {result && (
            <Alert>
              <AlertTitle>รวมลูกค้าสำเร็จ</AlertTitle>
              <AlertDescription className="space-y-2">
                <p data-testid="customers-merge-sheet-p-2">
                  ย้ายแชท {result.moved_threads} รายการ และรายการปิดการขาย{" "}
                  {result.moved_dispositions} รายการ
                </p>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/customers/${parsedTarget}`}>
                    ไปที่ลูกค้าปลายทาง
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </div>

        <SheetFooter className="gap-2">
          <SheetClose asChild>
            <Button variant="outline">ปิด</Button>
          </SheetClose>
          <Button
            variant="destructive"
            onClick={handleMerge}
            disabled={!targetValid || saving || !!result}
          >
            {saving ? "กำลังรวม..." : "ยืนยันการรวมลูกค้า"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}