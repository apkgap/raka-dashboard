"use client";

import { RiErrorWarningLine } from "@remixicon/react";

import { ApiError } from "@/lib/api/client";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function isNotReady(error: Error | null): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 404 || error.status === 501)
  );
}

export function LoadError({
  error,
  onRetry,
  notReadyPath,
}: {
  error: Error;
  onRetry?: () => void;
  notReadyPath?: string;
}) {
  const notReady = isNotReady(error);

  return (
    <Alert data-testid="dashboard-load-error-Alert-1" id="dashboard-load-error-Alert-1" className="dashboard-load-error-Alert-1" variant={notReady ? "warning" : "destructive"}>
      <RiErrorWarningLine data-testid="dashboard-load-error-RiErrorWarningLine-1" id="dashboard-load-error-RiErrorWarningLine-1" className="h-4 w-4" />
      <AlertTitle data-testid="dashboard-load-error-AlertTitle-1" id="dashboard-load-error-AlertTitle-1" className="dashboard-load-error-AlertTitle-1">
        {notReady ? "Endpoint ยังไม่พร้อม" : "โหลดข้อมูลไม่สำเร็จ"}
      </AlertTitle>
      <AlertDescription data-testid="dashboard-load-error-AlertDescription-1" id="dashboard-load-error-AlertDescription-1" className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span id="dashboard-load-error-span-1" className="dashboard-load-error-span-1" data-testid="dashboard-load-error-span-1">
          {notReady
            ? `หน้า UI พร้อมแล้ว แต่ Go API ยังไม่เปิด ${notReadyPath ?? "endpoint นี้"}`
            : error.message}
        </span>
        {onRetry && (
          <Button data-testid="dashboard-load-error-Button-1" id="dashboard-load-error-Button-1"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={onRetry}
          >
            ลองใหม่
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}