"use client";

import { useEffect, useState, type ReactNode } from "react";


import { getCustomers } from "@/lib/api/customers";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { formatCount, formatShortDate, formatTHB } from "@/lib/format";
import type { CustomerListItem } from "@/types/api";
import { ConditionChips } from "@/components/customers/condition-chips";
import { CustomerFlagBadge } from "@/components/customers/customer-flag";
import { MembershipTierBadge } from "@/components/customers/membership-badge";
import type { MembershipTierCode } from "@/types/analytics";
import { SearchInput } from "@/components/dashboard/search-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const RESULT_LIMIT = 8;

export function PosCustomerPicker({
  value,
  onChange,
  disabled,
  action,
}: {
  value: CustomerListItem | null;
  onChange: (customer: CustomerListItem | null) => void;
  disabled?: boolean;
  /** Rendered next to the search box, for the "add customer" trigger. */
  action?: ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CustomerListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const debouncedQuery = useDebouncedValue(query);
  const searching = debouncedQuery.trim() !== "";

  useEffect(() => {
    if (disabled || value || !searching) {
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getCustomers(
      {
        query: debouncedQuery.trim(),
        sort: "recent",
        page: 1,
        limit: RESULT_LIMIT,
      },
      controller.signal,
    )
      .then((response) => {
        if (!controller.signal.aborted) {
          setResults(response.items);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setResults([]);
        setError(
          err instanceof Error ? err.message : "ค้นหาลูกค้าไม่สำเร็จ",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [debouncedQuery, disabled, searching, value]);

  if (value) {
    const blacklisted =
      value.flag?.toLowerCase() === "blacklist" ||
      value.talk_grade_code?.toUpperCase() === "F";
    const tier: MembershipTierCode = blacklisted
      ? "member"
      : value.revenue_satang >= 1_000_000 || value.orders_count >= 5
        ? "vip"
        : value.revenue_satang >= 500_000 || value.orders_count >= 3
          ? "gold"
          : value.revenue_satang >= 100_000 || value.orders_count >= 2
            ? "silver"
            : "member";

    const conditions = [
      {
        label: "เกรดราคา",
        value: value.price_grade_label,
        code: value.price_grade_code,
      },
      {
        label: "เกรดการคุย",
        value: value.talk_grade_label,
        code: value.talk_grade_code,
      },
      {
        label: "ความเร่งด่วน",
        value: value.urgency_grade_label,
        code: value.urgency_grade_code,
      },
    ];

    return (
      <div id="pos-customer-picker-div-1" data-testid="pos-customer-picker-div-1" className="space-y-3">
        <div id="pos-customer-picker-div-2" data-testid="pos-customer-picker-div-2" className="flex items-center gap-2">
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-[#dce5d2] font-semibold text-[#1f3826] dark:bg-[#324635] dark:text-[#f0e3c2]">{value.name.trim().slice(0,1)}</span>
          <div id="pos-customer-picker-div-3" data-testid="pos-customer-picker-div-3" className="min-w-0 flex-1 space-y-1 break-words">
            <div id="pos-customer-picker-div-4" data-testid="pos-customer-picker-div-4" className="flex flex-wrap items-center gap-2">

              <span id="pos-customer-picker-span-1" data-testid="pos-customer-picker-span-1" className="font-medium [overflow-wrap:anywhere]">{value.name}</span>
              <MembershipTierBadge tier={tier} />
              <CustomerFlagBadge flag={value.flag} />
            </div>
            <p id="pos-customer-picker-p-1" data-testid="pos-customer-picker-p-1" className="text-xs text-muted-foreground max-sm:hidden">
              {value.phone ?? "ไม่มีเบอร์โทร"} · {formatCount(value.orders_count)}{" "}
              ออเดอร์ · {formatTHB(value.revenue_satang)}
              {value.last_purchase_on
                ? ` · ซื้อล่าสุด ${formatShortDate(value.last_purchase_on)}`
                : ""}
            </p>
          </div>
          <div id="pos-customer-picker-div-6" data-testid="pos-customer-picker-div-6" className="flex shrink-0 flex-wrap items-center gap-2">
            <div className="hidden sm:block">{action}</div>
            <Button data-testid="pos-customer-picker-Button-1" id="pos-customer-picker-Button-1" className="pos-customer-picker-Button-1"
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => {
                onChange(null);
                setQuery("");
              }}
            >
              เปลี่ยนลูกค้า
            </Button>
          </div>
        </div>

        {value.phone && <p className="text-xs text-muted-foreground sm:hidden">{value.phone} · {formatCount(value.orders_count)} ออเดอร์ · {formatTHB(value.revenue_satang)}</p>}
        {conditions.some(c => c.code || c.value) && <ConditionChips conditions={conditions} />}
      </div>
    );
  }

  return (
    <div id="pos-customer-picker-div-5" data-testid="pos-customer-picker-div-5" className="space-y-2">
      <div id="pos-customer-picker-div-7" data-testid="pos-customer-picker-div-7" className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <div id="pos-customer-picker-div-8" data-testid="pos-customer-picker-div-8" className="min-w-0 flex-1">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="ค้นหาชื่อหรือเบอร์โทรลูกค้า"
            ariaLabel="ค้นหาลูกค้าสำหรับออเดอร์นี้"
          />
        </div>
        <div id="pos-customer-picker-div-9" data-testid="pos-customer-picker-div-9" className="flex w-full sm:w-auto sm:shrink-0 [&>*]:w-full sm:[&>*]:w-auto">
          {action}
        </div>
      </div>

      {!searching && (
        <p id="pos-customer-picker-p-2" data-testid="pos-customer-picker-p-2" className="text-xs text-muted-foreground">
          พิมพ์ชื่อหรือเบอร์โทรเพื่อค้นหา ต้องเลือกลูกค้าก่อนบันทึกออเดอร์
        </p>
      )}

      {loading && (
        <p id="pos-customer-picker-p-3" data-testid="pos-customer-picker-p-3" className="text-xs text-muted-foreground">กำลังค้นหา...</p>
      )}

      {error && <p id="pos-customer-picker-p-4" data-testid="pos-customer-picker-p-4" className="text-xs text-destructive">{error}</p>}

      {searching && !loading && !error && results.length === 0 && (
        <p id="pos-customer-picker-p-5" data-testid="pos-customer-picker-p-5" className="text-xs text-muted-foreground">
          ไม่พบลูกค้าที่ตรงกับคำค้น
        </p>
      )}

      {results.length > 0 && (
        <ul id="pos-customer-picker-ul-1" data-testid="pos-customer-picker-ul-1" className="divide-y overflow-hidden rounded-md border">
          {results.map((customer) => (
            <li id={`pos-customer-picker-li-1-${customer.id}`} className="pos-customer-picker-li-1" data-testid="pos-customer-picker-li-1" key={customer.id}>
              <button id={`pos-customer-picker-button-1-${customer.id}`} data-testid="pos-customer-picker-button-1"
                type="button"
                disabled={disabled}
                onClick={() => {
                  onChange(customer);
                  setQuery("");
                }}
                className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span id={`pos-customer-picker-span-2-${customer.id}`} data-testid="pos-customer-picker-span-2" className="min-w-0 space-y-0.5">
                  <span id={`pos-customer-picker-span-3-${customer.id}`} data-testid="pos-customer-picker-span-3" className="flex flex-wrap items-center gap-2">
                    <span id={`pos-customer-picker-span-4-${customer.id}`} data-testid="pos-customer-picker-span-4" className="font-medium">{customer.name}</span>
                    <CustomerFlagBadge flag={customer.flag} />
                  </span>
                  <span id={`pos-customer-picker-span-5-${customer.id}`} data-testid="pos-customer-picker-span-5" className="block text-xs text-muted-foreground">
                    {customer.phone ?? "ไม่มีเบอร์โทร"}
                  </span>
                </span>
                <Badge data-testid="pos-customer-picker-Badge-1" id={`pos-customer-picker-Badge-1-${customer.id}`} variant="outline" className="whitespace-nowrap">
                  {formatCount(customer.orders_count)} ออเดอร์
                </Badge>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}