"use client";

import type { MembershipTierCode } from "@/types/analytics";

const TIER_STYLES: Record<MembershipTierCode, string> = {
  vip: "border-[#1F3123] bg-[#1F3123] text-[#F0E3C2] dark:border-amber-500/50 dark:bg-amber-500/15 dark:text-amber-300",
  gold: "border-[#9B6E29] bg-[#9B6E29] text-[#FCF7EE] dark:border-yellow-500/50 dark:bg-yellow-500/15 dark:text-yellow-300",
  silver: "border-[#6D675E] bg-[#6D675E] text-[#F6F4EF] dark:border-slate-400/50 dark:bg-slate-400/15 dark:text-slate-300",
  member: "border-border bg-muted text-muted-foreground dark:bg-muted/50",
};

const TIER_LABELS: Record<MembershipTierCode, string> = {
  vip: "VIP",
  gold: "Gold",
  silver: "Silver",
  member: "Member",
};

export function MembershipTierBadge({ tier }: { tier: MembershipTierCode }) {
  return (
    <span
      data-testid="customers-membership-badge-Badge-1"
      id="customers-membership-badge-Badge-1"
      className={`inline-flex items-center whitespace-nowrap rounded-md border px-2.5 py-0.5 text-xs font-light transition-colors ${TIER_STYLES[tier] ?? TIER_STYLES.member}`}
    >
      {TIER_LABELS[tier] ?? tier}
    </span>
  );
}

export function MembershipScoreBadge({ score }: { score: number }) {
  const tone =
    score >= 80
      ? "border-[#284231] bg-[#284231] text-[#F0E3C2] dark:border-emerald-500/50 dark:bg-transparent dark:text-emerald-300"
      : score >= 60
        ? "border-[#35526B] bg-[#35526B] text-[#F0F4F8] dark:border-sky-500/50 dark:bg-transparent dark:text-sky-300"
        : score >= 40
          ? "border-[#9B6E29] bg-[#9B6E29] text-[#FCF7EE] dark:border-amber-500/50 dark:bg-transparent dark:text-amber-300"
          : "border-[#8B3A35] bg-[#8B3A35] text-[#FBF2F1] dark:border-destructive/50 dark:bg-transparent dark:text-destructive";

  return (
    <span
      data-testid="customers-membership-badge-Badge-2"
      id="customers-membership-badge-Badge-2"
      className={`inline-flex items-center whitespace-nowrap rounded-md border px-2.5 py-0.5 text-xs font-light tabular-nums transition-colors ${tone}`}
    >
      {score}/100
    </span>
  );
}
