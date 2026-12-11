import type { ProductListItem } from "@/types/api";

export type PosLine = {
  /** Stable key for React; product ids may repeat when the same item is added twice. */
  key: string;
  product: ProductListItem;
  qty: number;
  /** Unit price in baht as typed, seeded from the catalog price. */
  priceBaht: string;
  /**
   * Unit cost in baht as typed. Seeded from the catalogue unless the product
   * cost is unknown, in which case it stays empty until the operator fills it.
   */
  costBaht: string;
  notes: string;
};

export type PosLineFieldErrors = {
  qty?: string;
  unit_price_satang?: string;
  unit_cost_satang?: string;
  notes?: string;
};