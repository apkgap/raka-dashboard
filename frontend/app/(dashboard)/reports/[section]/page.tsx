import { notFound, redirect } from "next/navigation";

import { ReportsSectionView } from "@/components/reports/section-view";
import { isReportsTabId, resolveSubTab } from "@/components/reports/sections";

const LEGACY_REDIRECTS: Record<string, string> = {
  conditions: "/reports/customers?view=conditions",
  time: "/reports/sales?view=time",
};

/**
 * One report section per URL (`/reports/sales`) with its sub-topic in
 * `?view=` (`/reports/sales?view=time`). Both are real routes, so links,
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
  const legacyTarget = LEGACY_REDIRECTS[section];
  if (legacyTarget) {
    redirect(legacyTarget);
  }
  if (!isReportsTabId(section)) {
    notFound();
  }

  const { view } = await searchParams;
  if (section === "sales" && view === "products") {
    redirect("/reports/products");
  }
  const activeView = resolveSubTab(section, view);

  return <ReportsSectionView section={section} view={activeView.id} />;
}