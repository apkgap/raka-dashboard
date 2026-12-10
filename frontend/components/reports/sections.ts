// Section definitions live here, not in a "use client" module: the route file
// `app/(dashboard)/reports/[section]/page.tsx` is a Server Component and can
// only import plain data and pure functions. Client components import these
// through `tab-shell.tsx`, which re-exports them.

export type ReportsTabId =
  | "overview"
  | "sales"
  | "channels"
  | "conditions"
  | "customers"
  | "products"
  | "time";

export const REPORTS_SECTIONS: { id: ReportsTabId; label: string }[] = [
  { id: "overview", label: "ภาพรวม" },
  { id: "sales", label: "ยอดขาย" },
  { id: "channels", label: "ช่องทาง" },
  { id: "conditions", label: "เงื่อนไขลูกค้า" },
  { id: "customers", label: "ลูกค้า" },
  { id: "products", label: "สินค้า" },
  { id: "time", label: "เวลา" },
];

export function isReportsTabId(value: string | null): value is ReportsTabId {
  return REPORTS_SECTIONS.some((section) => section.id === value);
}

export function reportsSectionLabel(section: ReportsTabId): string {
  return (
    REPORTS_SECTIONS.find((entry) => entry.id === section)?.label ?? section
  );
}

/**
 * The sub-topics of one section. They are links (`?view=`), not client state,
 * so every sub-topic has a URL and the back button works. A section with a
 * single sub-topic shows no bar at all.
 */
export type ReportsSubTab = { id: string; label: string };

export const REPORTS_SUBTABS: Record<ReportsTabId, ReportsSubTab[]> = {
  overview: [
    { id: "chart", label: "กราฟ" },
    { id: "table", label: "ตาราง" },
  ],
  sales: [
    { id: "trend", label: "ยอดขาย" },
    { id: "products", label: "สินค้า" },
    { id: "table", label: "ตาราง" },
  ],
  channels: [
    { id: "chart", label: "กราฟ" },
    { id: "table", label: "ตาราง" },
  ],
  conditions: [
    { id: "chart", label: "กราฟ" },
    { id: "table", label: "ตาราง" },
  ],
  customers: [
    { id: "stat", label: "สถิติ" },
    { id: "list", label: "รายชื่อ" },
  ],
  products: [
    { id: "chart", label: "กราฟ" },
    { id: "ranking", label: "อันดับ" },
    { id: "table", label: "ตาราง" },
  ],
  time: [{ id: "chart", label: "กราฟ" }],
};

/** Unknown or missing `?view=` falls back to the first sub-topic. */
export function resolveSubTab(
  section: ReportsTabId,
  value: string | null | undefined,
): ReportsSubTab {
  const tabs = REPORTS_SUBTABS[section];
  return tabs.find((tab) => tab.id === value) ?? tabs[0];
}

/** `?view=` of the first sub-topic is left out so the canonical URL stays short. */
export function subTabHref(section: ReportsTabId, tabId: string): string {
  const first = REPORTS_SUBTABS[section][0]?.id;
  return tabId === first
    ? `/reports/${section}`
    : `/reports/${section}?view=${tabId}`;
}
