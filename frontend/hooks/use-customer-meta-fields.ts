"use client";

import { useCallback, useEffect, useState } from "react";

import { getCustomerMetaFields } from "@/lib/api/customers";
import type { CustomerMetaField } from "@/types/api";

export function useCustomerMetaFields(enabled: boolean) {
  const [fields, setFields] = useState<CustomerMetaField[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const controller = new AbortController();
    setLoading(true);

    getCustomerMetaFields(controller.signal)
      .then((items) => {
        if (controller.signal.aborted) {
          return;
        }
        setFields(items);
        setError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setFields([]);
        setError(
          err instanceof Error
            ? err
            : new Error("ไม่สามารถโหลดฟิลด์ข้อมูลเพิ่มเติมได้"),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [enabled, reloadKey]);

  const reload = useCallback(() => {
    setReloadKey((value) => value + 1);
  }, []);

  return { fields, loading, error, reload };
}