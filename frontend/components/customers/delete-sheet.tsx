"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

import { deleteCustomer } from "@/lib/api/customers";
import { deleteCustomerErrorMessage } from "@/components/customers/customer-errors";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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

export function DeleteCustomerSheet({
  customerId,
  customerName,
  ordersCount,
  disabled,
}: {
  customerId: number;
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
      await deleteCustomer(customerId);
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
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>
        <Button
          variant="destructive"
          size="sm"
          disabled={disabled}
          title={
            disabled
              ? "การลบลูกค้าเปิดให้ owner, admin และ manager เท่านั้น"
              : undefined
          }
        >
          <Trash2 className="h-4 w-4" />
          ลบลูกค้า
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="flex flex-col">
        <SheetHeader>
          <SheetTitle>ยืนยันการลบลูกค้า</SheetTitle>
          <SheetDescription>
            จะลบ &quot;{customerName}&quot; (id {customerId})
            ออกจากรายชื่อลูกค้า ข้อมูลติดต่อและข้อมูลเพิ่มเติมจะไม่แสดงอีก
          </SheetDescription>
        </SheetHeader>

        <div data-testid="customers-delete-sheet-div-1" className="flex-1 space-y-4 overflow-y-auto py-4">
          <Alert variant="warning">
            <AlertTitle>ลบแล้วกู้คืนจากหน้าเว็บไม่ได้</AlertTitle>
            <AlertDescription>
              ระบบเก็บประวัติการลบไว้ใน audit log
              ถ้าต้องการเพียงรวมรายการซ้ำ ให้ใช้ &quot;รวมลูกค้า&quot; แทน
            </AlertDescription>
          </Alert>

          {ordersCount > 0 && (
            <p data-testid="customers-delete-sheet-p-1" className="text-sm text-muted-foreground">
              ลูกค้ารายนี้มีออเดอร์ {ordersCount} รายการ
              ระบบจะปฏิเสธการลบเพราะประวัติการขายต้องมีเจ้าของเสมอ
            </p>
          )}

          {error && (
            <Alert variant="destructive">
              <AlertTitle>ลบลูกค้าไม่สำเร็จ</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>

        <SheetFooter className="gap-2">
          <SheetClose asChild>
            <Button variant="outline">ยกเลิก</Button>
          </SheetClose>
          <Button
            variant="destructive"
            onClick={handleDelete}
            disabled={saving}
          >
            {saving ? "กำลังลบ..." : "ยืนยันการลบ"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}