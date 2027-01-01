"use client";
import { ErrorPage } from "@/components/layout/error-page";
import { errorCode } from "@/lib/error-pages";
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  const code = errorCode(error);
  return <ErrorPage code={code === "unknown" ? "500" : code} retry={reset} />;
}
