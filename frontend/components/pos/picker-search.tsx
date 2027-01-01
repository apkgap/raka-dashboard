"use client";

import { useEffect, useState } from "react";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  RiSearchLine,
  RiRefreshLine,
  RiUserSearchLine,
  RiErrorWarningLine,
} from "@remixicon/react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function usePickerSearch<T>(
  query: string,
  fetchItems: (query: string, signal: AbortSignal) => Promise<{ items: T[] }>,
) {
  const [attempt, setAttempt] = useState(0);
  const term = query.trim();
  const debounced = useDebouncedValue(term);
  const [response, setResponse] = useState<{
    term: string;
    items: T[];
    error?: boolean;
  } | null>(null);

  useEffect(() => {
    if (!term || term !== debounced) {
      setResponse(null);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    fetchItems(term, signal)
      .then(({ items }) => {
        if (!signal.aborted) setResponse({ term, items });
      })
      .catch(() => {
        if (!signal.aborted)
          setResponse({
            term,
            items: [],
            error: true,
          });
      });
    return () => controller.abort();
  }, [term, debounced, fetchItems, attempt]);

  const current = term && term === response?.term ? response : null;
  return {
    searching: !!term,
    loading: !!term && !current,
    results: current?.items ?? [],
    error: !!current?.error,
    retry: () => {
      setResponse(null);
      setAttempt((value) => value + 1);
    },
  };
}

export function PickerSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="divide-y rounded-lg border">
      <span className="sr-only">{label}</span>
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          aria-hidden
          className="flex items-center gap-3 px-3 py-2"
        >
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className={index === 1 ? "h-3 w-1/2" : "h-3 w-1/3"} />
            <Skeleton className="h-2 w-1/4" />
          </div>
          <Skeleton className="h-5 w-14" />
        </div>
      ))}
    </div>
  );
}

export function PickerNotice({
  kind,
  failed,
  onAction,
}: {
  kind: "customer" | "product";
  failed: boolean;
  onAction: () => void;
}) {
  const customer = kind === "customer";
  const subject = customer ? "ลูกค้า" : "สินค้า";
  const Icon = failed
    ? RiErrorWarningLine
    : customer
      ? RiUserSearchLine
      : RiSearchLine;
  return (
    <div
      id={`pos-${kind}-notice`}
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-muted/30 px-3 py-3"
    >
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-full border bg-card ${failed ? "text-destructive" : "text-primary"}`}
      >
        <Icon aria-hidden className="size-5" />
      </span>
      <div className="min-w-[9rem] flex-1" role={failed ? "alert" : "status"}>
        <p className="text-sm font-semibold">
          {failed
            ? `ค้นหา${subject}ไม่สำเร็จ`
            : `ไม่พบ${subject}ที่ตรงกับคำค้น`}
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
          {failed
            ? "ลองค้นหาอีกครั้งด้วยคำเดิม"
            : customer
              ? "ลองใช้ชื่อบางส่วน หรือเช็กเบอร์โทรอีกครั้ง"
              : "ลองค้นหาด้วยชื่อหรือ SKU ของสินค้าที่เปิดขาย"}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="ml-auto h-9 gap-1.5 bg-card"
        onClick={onAction}
      >
        {failed && <RiRefreshLine aria-hidden className="size-4" />}
        {failed ? "ลองอีกครั้ง" : "ล้างคำค้น"}
      </Button>
    </div>
  );
}
