"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RiErrorWarningLine, RiArchiveLine, RiArrowRightLine, RiRefreshLine } from "@remixicon/react";

import { getWorkbookSheet, getWorkbookSheets } from "@/lib/api/workbook";
import { ApiError } from "@/lib/api/client";
import { formatCount } from "@/lib/format";
import { useAuthStore } from "@/stores/auth";
import type {
  Role,
  WorkbookSheetDetail,
  WorkbookSheetsResponse,
} from "@/types/api";
import { PageHeader } from "@/components/layout/page-header";
import { ReconciliationPanel } from "@/components/workbook/reconciliation-panel";
import { WorkbookSheetList } from "@/components/workbook/workbook-sheet-list";
import { WorkbookTable } from "@/components/workbook/workbook-table";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const ALLOWED_ROLES: Role[] = ["owner", "admin", "manager", "viewer"];
const DEFAULT_LIMIT = 25;

function toError(error: unknown, fallback: string): Error {
  return error instanceof Error ? error : new Error(fallback);
}

function isNotReady(error: Error | null): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 404 || error.status === 501)
  );
}

function LoadError({
  error,
  onRetry,
}: {
  error: Error;
  onRetry: () => void;
}) {
  const notReady = isNotReady(error);

  return (
    <Alert variant={notReady ? "warning" : "destructive"}>
      <RiErrorWarningLine className="h-4 w-4" />
      <AlertTitle>
        {notReady ? "Endpoint ยังไม่พร้อม" : "โหลดข้อมูลไม่สำเร็จ"}
      </AlertTitle>
      <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span id="workbook-span-1" className="workbook-span-1" data-testid="workbook-span-1">
          {notReady
            ? "หน้า UI พร้อมแล้ว แต่ Go API ยังไม่เปิด /api/v1/workbook/sheets"
            : error.message}
        </span>
        <Button
          variant="outline"
          size="sm"
          className="w-fit"
          onClick={onRetry}
        >
          ลองใหม่
        </Button>
      </AlertDescription>
    </Alert>
  );
}

function NoAccess() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>ไม่มีสิทธิ์ดูข้อมูลย้อนหลัง</CardTitle>
        <CardDescription>
          ข้อมูลย้อนหลังเปิดให้ owner, admin, manager และ viewer เท่านั้น
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild>
          <Link data-testid="workbook-Link-1" id="workbook-Link-1" className="workbook-Link-1" href="/orders/new">
            ไปที่สร้างออเดอร์ (POS)
            <RiArrowRightLine className="h-4 w-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

export default function WorkbookPage() {
  const role = useAuthStore((state) => state.user?.role);
  const allowed = !!role && ALLOWED_ROLES.includes(role);

  const [sheets, setSheets] = useState<WorkbookSheetsResponse | null>(null);
  const [sheetsLoading, setSheetsLoading] = useState(true);
  const [sheetsError, setSheetsError] = useState<Error | null>(null);
  const [sheetsReloadKey, setSheetsReloadKey] = useState(0);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<WorkbookSheetDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<Error | null>(null);
  const [detailReloadKey, setDetailReloadKey] = useState(0);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_LIMIT);

  useEffect(() => {
    if (!allowed) {
      return;
    }

    const controller = new AbortController();
    setSheetsLoading(true);
    setSheetsError(null);

    getWorkbookSheets(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) {
          return;
        }
        setSheets(data);
        setSelectedId((current) => {
          if (current && data.sheets.some((sheet) => sheet.id === current)) {
            return current;
          }
          return data.sheets[0]?.id ?? null;
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setSheetsError(
          toError(error, "ไม่สามารถโหลดรายการแท็บของสมุดงานได้"),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSheetsLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [allowed, sheetsReloadKey]);

  useEffect(() => {
    if (!allowed || !selectedId) {
      setDetail(null);
      setDetailLoading(false);
      return;
    }

    const controller = new AbortController();
    setDetailLoading(true);
    setDetailError(null);

    getWorkbookSheet(selectedId, page, limit, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) {
          return;
        }

        const lastPage = Math.max(1, Math.ceil(data.total / data.limit));
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }

        setDetail(data);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setDetail(null);
        setDetailError(
          toError(error, "ไม่สามารถโหลดข้อมูลของแท็บนี้ได้"),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setDetailLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [allowed, detailReloadKey, limit, page, selectedId]);

  const selectedSheet =
    sheets?.sheets.find((sheet) => sheet.id === selectedId) ?? null;

  function handleSelectSheet(id: string) {
    if (id === selectedId) {
      return;
    }
    setSelectedId(id);
    setPage(1);
    setDetail(null);
    setDetailError(null);
  }

  function handleLimitChange(nextLimit: number) {
    setLimit(nextLimit);
    setPage(1);
    setDetail(null);
  }

  function handleRefresh() {
    setSheetsReloadKey((value) => value + 1);
    setDetailReloadKey((value) => value + 1);
  }

  if (!role || !allowed) {
    return (
      <div id="workbook-div-1" data-testid="workbook-div-1" className="space-y-4">
        <PageHeader
          title="ข้อมูลย้อนหลัง"
          description="คลังข้อมูลย้อนหลังจากสมุดงานเดิมสำหรับ owner, admin, manager และ viewer"
        />
        <NoAccess />
      </div>
    );
  }

  const refreshing = sheetsLoading || detailLoading;

  return (
    <div id="workbook-div-2" data-testid="workbook-div-2" className="space-y-4">
      <PageHeader
        title="ข้อมูลย้อนหลัง"
        description="เรียกดูข้อมูลทุกแท็บของสมุดงานเดิม แบบอ่านอย่างเดียว"
        actions={
          <>
            <Badge variant="outline" className="hidden sm:inline-flex">
              อ่านอย่างเดียว
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={refreshing}
            >
              <RiRefreshLine
                className={refreshing ? "h-4 w-4 animate-spin" : "h-4 w-4"}
              />
              รีเฟรช
            </Button>
          </>
        }
      />

      <Alert>
        <RiArchiveLine className="h-4 w-4" />
        <AlertTitle>ข้อมูลย้อนหลัง (RiArchiveLine snapshot)</AlertTitle>
        <AlertDescription>
          ข้อมูลชุดนี้เป็นสำเนาของสมุดงานเดิมเพื่อการอ้างอิง ไม่ใช่ข้อมูลจริงที่
          แก้ไขได้ และแท็บที่เป็นแดชบอร์ดภาพจะแสดงเป็นแถวข้อมูลตามที่บันทึกไว้
        </AlertDescription>
      </Alert>

      <ReconciliationPanel reloadKey={sheetsReloadKey} />

      <Card>
        <CardHeader>
          <CardTitle>แท็บทั้งหมดในสมุดงาน</CardTitle>
          <CardDescription>
            {sheetsLoading
              ? "กำลังโหลดรายการแท็บ..."
              : sheets?.source_name
                ? `แหล่งข้อมูล: ${sheets.source_name}`
                : "รายการแท็บจากสมุดงานเดิม"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {sheetsError && (
            <LoadError
              error={sheetsError}
              onRetry={() => setSheetsReloadKey((value) => value + 1)}
            />
          )}

          {(!sheetsError || sheets) && (
            <WorkbookSheetList
              sheets={sheets?.sheets ?? []}
              activeId={selectedId}
              loading={sheetsLoading}
              onSelect={handleSelectSheet}
            />
          )}

          {!sheetsLoading && !sheetsError && (sheets?.sheets.length ?? 0) > 0 && (
            <p id="workbook-p-1" data-testid="workbook-p-1" className="text-xs text-muted-foreground">
              เลือกแท็บเพื่อดูข้อมูลย้อนหลัง รองรับทุกแท็บในสมุดงานเดิม
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div id="workbook-div-3" data-testid="workbook-div-3" className="flex flex-wrap items-center gap-2">
            <CardTitle>{selectedSheet?.label ?? "ข้อมูลในแท็บ"}</CardTitle>
            {selectedSheet && (
              <Badge data-testid="workbook-Badge-1" id="workbook-Badge-1" className="workbook-Badge-1" variant="outline">
                {formatCount(selectedSheet.rows_count)} แถว
              </Badge>
            )}
            <Badge data-testid="workbook-Badge-2" id="workbook-Badge-2" className="workbook-Badge-2" variant="secondary">ข้อมูลย้อนหลัง</Badge>
          </div>
          <CardDescription>
            ข้อมูลจากแท็บที่เลือก เป็นสำเนาอ่านอย่างเดียวจากสมุดงานเดิม
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {detailError && (
            <LoadError
              error={detailError}
              onRetry={() => setDetailReloadKey((value) => value + 1)}
            />
          )}

          {(!detailError || detail) && (
            <WorkbookTable
              detail={detail}
              loading={detailLoading}
              limit={limit}
              onLimitChange={handleLimitChange}
              onPageChange={setPage}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}