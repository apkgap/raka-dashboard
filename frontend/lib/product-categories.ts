// One category vocabulary for the whole catalog.
//
// The workbook named categories in Thai ("เมาส์ (ATK)") while the enrichment
// fragments used English codes, so the same group appeared twice in a chart.
// The database now stores only these codes; this is the single place that turns
// a code back into Thai for the screen.

export const PRODUCT_CATEGORY_LABELS: Record<string, string> = {
  mouse: "เมาส์",
  keyboard: "คีย์บอร์ด",
  keycap: "คีย์แคป",
  headset: "หูฟัง",
  mousepad: "แผ่นรองเมาส์ / สาย",
  accessory: "จอ / สาย / อุปกรณ์เสริม",
};

export const PRODUCT_CATEGORY_CODES = Object.keys(PRODUCT_CATEGORY_LABELS);

export function productCategoryLabel(value: string | null | undefined): string {
  if (!value) {
    return "ไม่ระบุหมวดหมู่";
  }
  return PRODUCT_CATEGORY_LABELS[value] ?? value;
}
