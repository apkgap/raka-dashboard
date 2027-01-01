import { parseBahtInput } from "@/lib/format";

import type { PosLine } from "@/components/pos/pos-types";

/**
 * Empty means zero for the order-level money inputs, and an unparsable value
 * keeps returning null so the form can block the submit.
 */
export function bahtOrZero(value: string): number | null {
  if (value.trim() === "") {
    return 0;
  }
  return parseBahtInput(value);
}

export function lineUnitSatang(line: PosLine): number | null {
  return parseBahtInput(line.priceBaht);
}

export function lineTotalSatang(line: PosLine): number | null {
  const unit = lineUnitSatang(line);
  return unit === null ? null : unit * line.qty;
}

/**
 * The unit cost the line will be saved with. A typed value wins, otherwise the
 * catalogue cost is the fallback — except when the catalogue does not know the
 * cost, in which case null means "unknown" rather than zero.
 */
export function lineCostSatang(line: PosLine): number | null {
  if (line.costBaht.trim() !== "") {
    return parseBahtInput(line.costBaht);
  }
  if (line.product.cost_source === "unknown") {
    return null;
  }
  return line.product.cost_satang;
}

export function lineMarginSatang(line: PosLine): number | null {
  const unit = lineUnitSatang(line);
  const cost = lineCostSatang(line);
  if (unit === null || cost === null) {
    return null;
  }
  return unit - cost;
}

export function lineIsBelowCost(line: PosLine): boolean {
  const unit = lineUnitSatang(line);
  const cost = lineCostSatang(line);
  if (unit === null || cost === null) {
    return false;
  }
  return unit < cost;
}
const posCurrency = new Intl.NumberFormat("th-TH", {
  style: "currency",
  currency: "THB",
});

export function formatPosAmount(satang: number): string {
  return posCurrency.format(satang / 100);
}
