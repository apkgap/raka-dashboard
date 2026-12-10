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

export function lineIsBelowCost(line: PosLine): boolean {
  if (line.product.cost_source === "unknown") {
    return false;
  }
  const unit = lineUnitSatang(line);
  if (unit === null) {
    return false;
  }
  return unit < line.product.cost_satang;
}