"use client";

import { useState } from "react";
import Link from "next/link";
import { RiArrowRightLine, RiGitMergeLine } from "@remixicon/react";

import { ApiError } from "@/lib/api/client";
import { mergeCustomers } from "@/lib/api/customers";
import type { CustomerMergeResponse } from "@/types/api";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EntitySheet } from "@/components/ui/entity-sheet";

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
    <>
      <Button data-testid="customers-merge-sheet-Button-1" id="customers-merge-sheet-Button-1" className="customers-merge-sheet-Button-1"
        variant="outline"
        size="sm"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <RiGitMergeLine data-testid="customers-merge-sheet-RiGitMergeLine-1" id="customers-merge-sheet-RiGitMergeLine-1" className="h-4 w-4" />
        รวมลูกค้า
      </Button>
      <EntitySheet
        open={open}
        onOpenChange={handleOpenChange}
        title="รวมลูกค้า"
        description={`รวม "${fromName}" (id ${fromId}) เข้ากับลูกค้าปลายทาง ประวัติแชทและรายการปิดการขายจะถูกย้ายไปที่ปลายทาง และรายการต้นทางจะถูกซ่อนจากระบบ`}
        size="md"
        destructive
        busy={saving}
        footer={{
          cancelLabel: result ? "ปิด" : "ยกเลิก",
          primary: result
            ? undefined
            : {
                label: "รวมลูกค้า",
                busyLabel: "กำลังรวม...",
                onClick: handleMerge,
                disabled: !targetValid,
              },
        }}
      >
          {!result && (
            <>
              <div id="customers-merge-sheet-div-2" data-testid="customers-merge-sheet-div-2" className="space-y-1.5">
                <Label data-testid="customers-merge-sheet-Label-1" id="customers-merge-sheet-Label-1" className="customers-merge-sheet-Label-1" htmlFor="merge-target-id">
                  รหัสลูกค้าปลายทาง (id)
                </Label>
                <Input data-testid="customers-merge-sheet-Input-1" className="customers-merge-sheet-Input-1"
                  id="merge-target-id"
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={targetId}
                  onChange={(event) => setTargetId(event.target.value)}
                  placeholder="เช่น 5"
                />
                <p id="customers-merge-sheet-p-1" data-testid="customers-merge-sheet-p-1" className="text-xs text-muted-foreground">
                  ระบบจะปฏิเสธถ้าลูกค้าต้นทางยังมีออเดอร์อยู่
                  หรือถ้าระบุรหัสเดียวกัน
                </p>
              </div>

              {error && (
                <Alert data-testid="customers-merge-sheet-Alert-1" id="customers-merge-sheet-Alert-1" className="customers-merge-sheet-Alert-1" variant="destructive">
                  <AlertTitle data-testid="customers-merge-sheet-AlertTitle-1" id="customers-merge-sheet-AlertTitle-1" className="customers-merge-sheet-AlertTitle-1">รวมลูกค้าไม่สำเร็จ</AlertTitle>
                  <AlertDescription data-testid="customers-merge-sheet-AlertDescription-1" id="customers-merge-sheet-AlertDescription-1" className="customers-merge-sheet-AlertDescription-1">{error}</AlertDescription>
                </Alert>
              )}
            </>
          )}

          {result && (
            <Alert data-testid="customers-merge-sheet-Alert-2" id="customers-merge-sheet-Alert-2" className="customers-merge-sheet-Alert-2">
              <AlertTitle data-testid="customers-merge-sheet-AlertTitle-2" id="customers-merge-sheet-AlertTitle-2" className="customers-merge-sheet-AlertTitle-2">รวมลูกค้าสำเร็จ</AlertTitle>
              <AlertDescription data-testid="customers-merge-sheet-AlertDescription-2" id="customers-merge-sheet-AlertDescription-2" className="space-y-2">
                <p id="customers-merge-sheet-p-2" className="customers-merge-sheet-p-2" data-testid="customers-merge-sheet-p-2">
                  ย้ายแชท {result.moved_threads} รายการ และรายการปิดการขาย{" "}
                  {result.moved_dispositions} รายการ
                </p>
                <Button data-testid="customers-merge-sheet-Button-2" id="customers-merge-sheet-Button-2" className="customers-merge-sheet-Button-2" asChild variant="outline" size="sm">
                  <Link data-testid="customers-merge-sheet-Link-1" id="customers-merge-sheet-Link-1" className="customers-merge-sheet-Link-1" href={`/customers/${parsedTarget}`}>
                    ไปที่ลูกค้าปลายทาง
                    <RiArrowRightLine data-testid="customers-merge-sheet-RiArrowRightLine-1" id="customers-merge-sheet-RiArrowRightLine-1" className="h-4 w-4" />
                  </Link>
                </Button>
              </AlertDescription>
            </Alert>
          )}
      </EntitySheet>
    </>
  );
}
