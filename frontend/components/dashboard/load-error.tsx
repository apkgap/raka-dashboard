"use client";
import { ApiError } from "@/lib/api/client";
import { errorCode } from "@/lib/error-pages";
import { ErrorPage } from "@/components/layout/error-page";
export function isNotReady(error: Error | null): boolean {
  return (
    error instanceof ApiError && (error.status === 404 || error.status === 501)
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
  const code = errorCode(error);
  return (
    <ErrorPage
      compact
      code={code}
      retry={onRetry}
      title={code === "404" ? "ไม่พบข้อมูล" : undefined}
      detail={
        code === "404"
          ? notReadyPath
            ? "ไม่พบข้อมูลที่ขอ หรือบริการนี้ยังไม่เปิดใช้งาน"
            : "รายการนี้อาจถูกลบ หรือไม่อยู่ในระบบแล้ว"
          : code === "unknown" && error.message.startsWith("รหัส")
            ? error.message
            : undefined
      }
    />
  );
}
