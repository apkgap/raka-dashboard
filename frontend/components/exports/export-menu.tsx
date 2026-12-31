"use client";

import { useState } from "react";
import Link from "next/link";
import {
  RiArrowDownSLine,
  RiDownload2Line,
  RiFileCodeLine,
  RiFileExcel2Line,
  RiLoader4Line,
} from "@remixicon/react";

import {
  downloadExport,
  type ExportFormat,
  type ExportModule,
  type ExportParams,
} from "@/lib/api/exports";
import { useAuthStore } from "@/stores/auth";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const EXPORT_ROLES = ["owner", "admin", "manager"];

export function ExportMenu({
  module,
  params,
  label = "ส่งออก",
  className,
}: {
  module: ExportModule;
  params?: ExportParams;
  label?: string;
  className?: string;
}) {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && EXPORT_ROLES.includes(role);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!allowed) {
    return null;
  }

  async function handleDownload(format: ExportFormat) {
    setBusy(format);
    setError(null);
    try {
      await downloadExport(module, format, params);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ส่งออกไฟล์ไม่สำเร็จ");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={`export-menu-${module}`}
          data-testid={`export-menu-${module}`}
          type="button"
          variant="outline"
          size="sm"
          disabled={busy !== null}
          className={className ?? "h-9 gap-1.5"}
        >
          {busy ? (
            <RiLoader4Line className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <RiDownload2Line className="h-4 w-4" aria-hidden />
          )}
          <span>{label}</span>
          <RiArrowDownSLine className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 space-y-1 p-1.5">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => handleDownload("xlsx")}
          className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-foreground transition-colors hover:bg-accent disabled:opacity-60"
        >
          <RiFileExcel2Line className="h-4 w-4 shrink-0 text-[#284231] dark:text-[#8FB098]" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-medium leading-tight">Excel (.xlsx)</p>
            <p className="text-[11px] text-muted-foreground">หลายชีต + สรุปยอดรวม</p>
          </div>
        </button>

        <button
          type="button"
          disabled={busy !== null}
          onClick={() => handleDownload("json")}
          className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-foreground transition-colors hover:bg-accent disabled:opacity-60"
        >
          <RiFileCodeLine className="h-4 w-4 shrink-0 text-[#8C6D37] dark:text-[#C9A461]" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-medium leading-tight">JSON (.json)</p>
            <p className="text-[11px] text-muted-foreground">พร้อมตัวกรองและ totals</p>
          </div>
        </button>

        <div className="my-1 border-t border-border/60" />

        <Link
          href="/exports"
          onClick={() => setOpen(false)}
          className="block rounded-md px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          ไปที่ศูนย์ส่งออกข้อมูลทั้งหมด →
        </Link>

        {error ? (
          <p className="px-2.5 py-1 text-xs text-destructive">{error}</p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
