"use client";

import { useState, type ReactNode } from "react";

import { getCustomers } from "@/lib/api/customers";
import { PickerSkeleton, usePickerSearch } from "./picker-search";
import { formatShortDate } from "@/lib/format";
import type { CustomerListItem } from "@/types/api";

import { CustomerFlagBadge } from "@/components/customers/customer-flag";
import { MembershipTierBadge } from "@/components/customers/membership-badge";
import type { MembershipTierCode } from "@/types/analytics";
import { SearchInput } from "@/components/dashboard/search-input";

import { Button } from "@/components/ui/button";

const RESULT_LIMIT = 8;
function searchItems(query: string, signal: AbortSignal) {
  return getCustomers(
    { query, sort: "recent", page: 1, limit: RESULT_LIMIT },
    signal,
  );
}

function CustomerIdentity({ value }: { value: CustomerListItem }) {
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

  return (
    <>
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full bg-[#dce5d2] font-semibold text-[#1f3826] dark:bg-[#324635] dark:text-[#f0e3c2]"
      >
        {value.name.trim().slice(0, 1)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold [overflow-wrap:anywhere]">
            {value.name}
          </span>
          <MembershipTierBadge tier={tier} />
          <CustomerFlagBadge flag={value.flag} showUnverified />
        </span>
        <span className="block text-xs text-muted-foreground">
          {value.last_purchase_on
            ? "ซื้อล่าสุด " + formatShortDate(value.last_purchase_on)
            : "ยังไม่มีประวัติการซื้อ"}
        </span>
      </span>
    </>
  );
}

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
  const { searching, loading, error, results } = usePickerSearch(
    disabled || value ? "" : query,
    searchItems,
  );

  if (value) {
    return (
      <div
        id="pos-customer-picker-div-1"
        data-testid="pos-customer-picker-div-1"
        className="flex items-center gap-2"
      >
        <CustomerIdentity value={value} />
        <div
          id="pos-customer-picker-div-6"
          data-testid="pos-customer-picker-div-6"
          className="flex shrink-0 flex-wrap items-center gap-2"
        >
          <div className="hidden sm:block">{action}</div>
          <Button
            data-testid="pos-customer-picker-Button-1"
            id="pos-customer-picker-Button-1"
            className="pos-customer-picker-Button-1"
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
    );
  }

  return (
    <div
      id="pos-customer-picker-div-5"
      data-testid="pos-customer-picker-div-5"
      className="space-y-2"
    >
      <div
        id="pos-customer-picker-div-7"
        data-testid="pos-customer-picker-div-7"
        className="flex flex-col gap-2 sm:flex-row sm:items-start"
      >
        <div
          id="pos-customer-picker-div-8"
          data-testid="pos-customer-picker-div-8"
          className="min-w-0 flex-1"
        >
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="ค้นหาชื่อหรือเบอร์โทรลูกค้า"
            ariaLabel="ค้นหาลูกค้าสำหรับออเดอร์นี้"
          />
        </div>
        <div
          id="pos-customer-picker-div-9"
          data-testid="pos-customer-picker-div-9"
          className="flex w-full sm:w-auto sm:shrink-0 [&>*]:w-full sm:[&>*]:w-auto"
        >
          {action}
        </div>
      </div>

      {loading && <PickerSkeleton label="กำลังค้นหาลูกค้า" />}
      {error && (
        <p
          id="pos-customer-picker-p-4"
          data-testid="pos-customer-picker-p-4"
          className="text-xs text-destructive"
        >
          {error}
        </p>
      )}

      {searching && !loading && !error && results.length === 0 && (
        <p
          id="pos-customer-picker-p-5"
          data-testid="pos-customer-picker-p-5"
          className="text-xs text-muted-foreground"
        >
          ไม่พบลูกค้าที่ตรงกับคำค้น
        </p>
      )}

      {results.length > 0 && (
        <ul
          id="pos-customer-picker-ul-1"
          data-testid="pos-customer-picker-ul-1"
          className="max-h-[min(36dvh,18rem)] divide-y overflow-y-auto overscroll-contain rounded-lg border"
        >
          {results.map((customer) => (
            <li
              id={`pos-customer-picker-li-1-${customer.id}`}
              className="pos-customer-picker-li-1"
              data-testid="pos-customer-picker-li-1"
              key={customer.id}
            >
              <button
                id={`pos-customer-picker-button-1-${customer.id}`}
                data-testid="pos-customer-picker-button-1"
                type="button"
                disabled={disabled}
                onClick={() => {
                  onChange(customer);
                  setQuery("");
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <CustomerIdentity value={customer} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
