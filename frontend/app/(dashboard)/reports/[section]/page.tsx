import { notFound } from "next/navigation";

import { ReportsSectionView } from "@/components/reports/section-view";
import { isReportsTabId, resolveSubTab } from "@/components/reports/tab-shell";

/**
 * One report section per URL (`/reports/sales`) with its sub-topic in
 * `?view=` (`/reports/sales?view=products`). Both are real routes, so links,
 * the sidebar and the back button behave like ordinary navigation.
 */
export default async function ReportsSectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const { section } = await params;
  if (!isReportsTabId(section)) {
    notFound();
  }

  const { view } = await searchParams;
  const activeView = resolveSubTab(section, view);

  return <ReportsSectionView section={section} view={activeView.id} />;
}