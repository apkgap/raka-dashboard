import { ApiError } from "@/lib/api/client";
import { isNotReady } from "@/components/dashboard/load-error";

/** The message a rejected request should show inside its own block. */
export function reasonText(reason: unknown): string {
  if (reason instanceof Error && reason.message) {
    return reason.message;
  }
  return "ไม่ได้รับข้อมูลจากเซิร์ฟเวอร์";
}

/**
 * A matrix dimension the API has not learned yet answers `400 invalid_code`
 * with the list of dimensions it does support (and would answer 404 once the
 * route itself is missing). Either way the block says "endpoint ยังไม่พร้อม"
 * instead of pretending the slice is empty.
 */
export function isMatrixDimensionPending(error: unknown): boolean {
  if (error instanceof ApiError) {
    if (error.status === 400 && error.code === "invalid_code") {
      return true;
    }
    return isNotReady(error);
  }
  return false;
}

/** The inline sentence a block shows while its endpoint is still being built. */
export function pendingMessage(path: string): string {
  return `endpoint ยังไม่พร้อม: ${path}`;
}