import { daysAgo, toDateInput } from "@/lib/format";

export type RangePreset = "7d" | "30d" | "month" | "year" | "all" | "custom";

export const rangePresetLabels: Record<RangePreset, string> = {
  "7d": "7 วันล่าสุด",
  "30d": "30 วันล่าสุด",
  month: "เดือนนี้",
  year: "ปีนี้",
  all: "ตลอดกาล",
  custom: "กำหนดเอง",
};

export type DateRange = {
  from: string;
  to: string;
};

export function resolveRange(
  preset: RangePreset,
  customFrom: string,
  customTo: string,
): DateRange {
  const today = new Date();

  switch (preset) {
    case "7d":
      return { from: toDateInput(daysAgo(6)), to: toDateInput(today) };
    case "month":
      return {
        from: toDateInput(new Date(today.getFullYear(), today.getMonth(), 1)),
        to: toDateInput(today),
      };
    case "year":
      return {
        from: toDateInput(new Date(today.getFullYear(), 0, 1)),
        to: toDateInput(today),
      };
    case "all":
      return { from: "", to: "" };
    case "custom":
      return { from: customFrom, to: customTo };
    case "30d":
    default:
      return { from: toDateInput(daysAgo(29)), to: toDateInput(today) };
  }
}

export function isRangeInvalid(
  preset: RangePreset,
  customFrom: string,
  customTo: string,
): boolean {
  return preset === "custom" && (!customFrom || !customTo || customFrom > customTo);
}