"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RiDeleteBinLine } from "@remixicon/react";

import { deleteCustomer } from "@/lib/api/customers";
import { deleteCustomerErrorMessage } from "@/components/customers/customer-errors";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EntitySheet } from "@/components/ui/entity-sheet";

export function DeleteCustomerSheet({
  customerSlug,
  customerName,
  ordersCount,
  disabled,
}: {
  customerSlug: string;
  customerName: string;
  ordersCount: number;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setError(null);
    }
  }

  async function handleDelete() {
    setSaving(true);
    setError(null);

    try {
      await deleteCustomer(customerSlug);
      setOpen(false);
      router.push("/customers");
      router.refresh();
    } catch (err: unknown) {
      setError(deleteCustomerErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button data-testid="customers-delete-sheet-Button-1" id="customers-delete-sheet-Button-1" className="customers-delete-sheet-Button-1"
        variant="destructive"
        size="sm"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        title={
          disabled
            ? "การลบลูกค้าเปิดให้ owner, admin และ manager เท่านั้น"
            : undefined
        }
      >
        <RiDeleteBinLine data-testid="customers-delete-sheet-RiDeleteBinLine-1" id="customers-delete-sheet-RiDeleteBinLine-1" className="h-4 w-4" />
        ลบลูกค้า
      </Button>
      <EntitySheet
        open={open}
        onOpenChange={handleOpenChange}
        title="ยืนยันการลบลูกค้า"
        description={`จะลบ "${customerName}" (${customerSlug}) ออกจากรายชื่อลูกค้า ข้อมูลติดต่อและข้อมูลเพิ่มเติมจะไม่แสดงอีก`}
        size="md"
        destructive
        busy={saving}
        footer={{
          cancelLabel: "ยกเลิก",
          primary: {
            label: "ลบลูกค้า",
            busyLabel: "กำลังลบ...",
            onClick: handleDelete,
          },
        }}
      >
          <Alert data-testid="customers-delete-sheet-Alert-1" id="customers-delete-sheet-Alert-1" className="customers-delete-sheet-Alert-1" variant="warning">
            <AlertTitle data-testid="customers-delete-sheet-AlertTitle-1" id="customers-delete-sheet-AlertTitle-1" className="customers-delete-sheet-AlertTitle-1">ลบแล้วกู้คืนจากหน้าเว็บไม่ได้</AlertTitle>
            <AlertDescription data-testid="customers-delete-sheet-AlertDescription-1" id="customers-delete-sheet-AlertDescription-1" className="customers-delete-sheet-AlertDescription-1">
              ระบบเก็บประวัติการลบไว้ใน audit log
              ถ้าต้องการเพียงรวมรายการซ้ำ ให้ใช้ &quot;รวมลูกค้า&quot; แทน
            </AlertDescription>
          </Alert>

          {ordersCount > 0 && (
            <p id="customers-delete-sheet-p-1" data-testid="customers-delete-sheet-p-1" className="text-sm text-muted-foreground">
              ลูกค้ารายนี้มีออเดอร์ {ordersCount} รายการ
              ระบบจะปฏิเสธการลบเพราะประวัติการขายต้องมีเจ้าของเสมอ
            </p>
          )}

          {error && (
            <Alert data-testid="customers-delete-sheet-Alert-2" id="customers-delete-sheet-Alert-2" className="customers-delete-sheet-Alert-2" variant="destructive">
              <AlertTitle data-testid="customers-delete-sheet-AlertTitle-2" id="customers-delete-sheet-AlertTitle-2" className="customers-delete-sheet-AlertTitle-2">ลบลูกค้าไม่สำเร็จ</AlertTitle>
              <AlertDescription data-testid="customers-delete-sheet-AlertDescription-2" id="customers-delete-sheet-AlertDescription-2" className="customers-delete-sheet-AlertDescription-2">{error}</AlertDescription>
            </Alert>
          )}
      </EntitySheet>
    </>
  );
}
