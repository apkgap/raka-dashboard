"use client";

import { useRef, useState, type CSSProperties } from "react";
import {
  formatBahtInput,
  formatCount,
  formatTHB,
  parseBahtInput,
} from "@/lib/format";
import styles from "./pos-range.module.css";

type RangeProps = {
  id: string;
  label: string;
  value: string;
  /** Integer satang for money, whole units for quantity. */
  limit: number;
  onChange: (next: string) => void;
  quantity?: boolean;
  disabled?: boolean;
  fixedLimit?: boolean;
};

export function PosRange({
  id,
  label,
  value,
  limit,
  onChange,
  quantity = false,
  disabled,
  fixedLimit,
}: RangeProps) {
  const dragging = useRef(false);
  const min = quantity ? 1 : 0;
  const parsed = quantity ? Number(value) : parseBahtInput(value);
  const current =
    parsed !== null && Number.isSafeInteger(parsed) ? parsed : min;
  // Typed values may exceed the suggested range. Keep its scale stable during a drag.
  const base = Math.max(min + 1, limit);
  const [expanded, setExpanded] = useState(base);
  const max = fixedLimit
    ? base
    : Math.max(
        expanded,
        current <= base
          ? base
          : base * Math.pow(2, Math.ceil(Math.log2(current / base))),
      );
  const position = Math.min(max, Math.max(min, current));
  const progress = ((position - min) / (max - min)) * 100;
  const display = (n: number) =>
    quantity ? formatCount(n) + " ชิ้น" : formatTHB(n);

  return (
    <input
      id={id + "-range"}
      data-testid="pos-range"
      className={styles.track}
      aria-label={"เลื่อนปรับ" + label}
      aria-valuetext={value.trim() === "" ? "ยังไม่ได้ระบุ" : display(position)}
      title={display(min) + " – " + display(max)}
      type="range"
      min={min}
      max={max}
      step={1}
      value={position}
      disabled={disabled || (fixedLimit && limit <= min)}
      style={{ "--pos-progress": progress + "%" } as CSSProperties}
      onPointerDown={() => {
        setExpanded(max);
        dragging.current = true;
      }}
      onPointerUp={() => {
        dragging.current = false;
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
      onKeyDown={() => {
        setExpanded(max);
        dragging.current = false;
      }}
      onChange={(event) => {
        const raw = event.currentTarget.valueAsNumber;
        // Snap pointer gestures to baht, keeping the exact upper endpoint and keyboard satang steps.
        const amount =
          dragging.current && max >= 10000 && raw !== max
            ? Math.min(max, Math.round(raw / 100) * 100)
            : raw;
        onChange(quantity ? String(raw) : formatBahtInput(amount));
      }}
    />
  );
}
export function PosLineControl({
  id,
  label,
  value,
  limit,
  onChange,
  quantity,
  error,
  name,
  placeholder,
}: RangeProps & { name: string; error?: string; placeholder?: string }) {
  const min = quantity ? 1 : 0;
  const current = quantity ? Number(value) : parseBahtInput(value);
  const adjust = (direction: number) => {
    const next = Math.max(
      min,
      (current ?? min) + direction * (quantity ? 1 : 100),
    );
    onChange(quantity ? String(next) : formatBahtInput(next));
  };
  const [cleared, setCleared] = useState(false);
  const title = label + "ของ " + name;
  return (
    <div className="min-w-0 pt-2 sm:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-1 sm:flex-col sm:items-stretch">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <div className="flex h-10 items-stretch overflow-hidden rounded-lg border border-input bg-transparent tabular-nums focus-within:outline focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring">
          <button
            type="button"
            className="w-9 shrink-0 border-r text-lg hover:bg-muted disabled:opacity-40"
            aria-label={"ลด" + title}
            onClick={() => adjust(-1)}
            disabled={current === null || current <= min}
          >
            −
          </button>
          <input
            id={id}
            type="number"
            min={min}
            step={quantity ? 1 : 0.01}
            inputMode={quantity ? "numeric" : "decimal"}
            aria-label={title}
            aria-invalid={!!error}
            value={cleared ? "" : value}
            placeholder={placeholder}
            onFocus={(e) => e.target.select()}
            onBlur={() => setCleared(false)}
            onChange={(e) => {
              const blank = !!quantity && e.target.value === "";
              setCleared(blank);
              if (!blank) onChange(e.target.value);
            }}
            className="min-w-0 w-20 flex-1 appearance-none bg-transparent text-center text-base font-medium outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <button
            type="button"
            className="w-9 shrink-0 border-l text-lg hover:bg-muted"
            aria-label={"เพิ่ม" + title}
            onClick={() => adjust(1)}
          >
            +
          </button>
        </div>
      </div>
      <PosRange
        id={id}
        label={title}
        limit={limit}
        value={value}
        onChange={onChange}
        quantity={quantity}
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
