import { redirect } from "next/navigation";

import { isReportsTabId } from "@/components/reports/tab-shell";

/**
 * Reports moved to one route per section. `/reports` is only a redirect: it
 * keeps `?tab=` links from the old layout working (`/reports?tab=sales` →
 * `/reports/sales`) and everything else lands on ภาพรวม.
 */
export default async function ReportsIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  redirect(
    isReportsTabId(tab ?? null) ? `/reports/${tab}` : "/reports/overview",
  );
}