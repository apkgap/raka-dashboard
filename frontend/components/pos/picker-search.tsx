"use client";

import { useEffect, useState } from "react";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { Skeleton } from "@/components/ui/skeleton";

export function usePickerSearch<T>(
  query: string,
  fetchItems: (query: string, signal: AbortSignal) => Promise<{ items: T[] }>,
) {
  const term = query.trim();
  const debounced = useDebouncedValue(term);
  const [response, setResponse] = useState<{
    term: string;
    items: T[];
    error?: string;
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
      .catch((error: unknown) => {
        if (!signal.aborted)
          setResponse({
            term,
            items: [],
            error: error instanceof Error ? error.message : "ค้นหาไม่สำเร็จ",
          });
      });
    return () => controller.abort();
  }, [term, debounced, fetchItems]);

  const current = term && term === response?.term ? response : null;
  return {
    searching: !!term,
    loading: !!term && !current,
    results: current?.items ?? [],
    error: current?.error,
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
