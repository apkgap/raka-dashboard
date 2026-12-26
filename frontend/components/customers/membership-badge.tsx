"use client";

import { Badge } from "@/components/ui/badge";
import type { MembershipTierCode } from "@/types/analytics";

const TIER_STYLES: Record<MembershipTierCode, string> = {
  vip: "border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300",
  gold: "border-yellow-500/50 bg-yellow-500/15 text-yellow-700 dark:text-yellow-300",
  silver: "border-slate-400/50 bg-slate-400/15 text-slate-700 dark:text-slate-300",
  member: "border-border bg-muted/50 text-muted-foreground",
};

const TIER_LABELS: Record<MembershipTierCode, string> = {
  vip: "VIP",
  gold: "Gold",
  silver: "Silver",
  member: "Member",
};

export function MembershipTierBadge({ tier }: { tier: MembershipTierCode }) {
  return (
    <Badge data-testid="customers-membership-badge-Badge-1" id="customers-membership-badge-Badge-1" variant="outline" className={TIER_STYLES[tier] ?? TIER_STYLES.member}>
      {TIER_LABELS[tier] ?? tier}
    </Badge>
  );
}

export function MembershipScoreBadge({ score }: { score: number }) {
  const tone =
    score >= 80
      ? "border-emerald-500/50 text-emerald-700 dark:text-emerald-300"
      : score >= 60
        ? "border-sky-500/50 text-sky-700 dark:text-sky-300"
        : score >= 40
          ? "border-amber-500/50 text-amber-700 dark:text-amber-300"
          : "border-destructive/50 text-destructive";

  return (
    <Badge data-testid="customers-membership-badge-Badge-2" id="customers-membership-badge-Badge-2" variant="outline" className={`tabular-nums ${tone}`}>
      {score}/100
    </Badge>
  );
}
