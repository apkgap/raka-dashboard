"use client";

import type { MembershipTierCode } from "@/types/analytics";

const TIER_STYLES: Record<MembershipTierCode, string> = {
  vip: "border-[#1F3123] bg-[#1F3123] text-[#F0E3C2] dark:border-[#A67C3B]/60 dark:bg-[#262116] dark:text-[#EDE0C4]",
  gold: "border-[#9B6E29] bg-[#9B6E29] text-[#FCF7EE] dark:border-[#7A5E2E] dark:bg-[#332919] dark:text-[#F0E1BE]",
  silver: "border-[#6D675E] bg-[#6D675E] text-[#F6F4EF] dark:border-[#434039] dark:bg-[#23221F] dark:text-[#D0CBC0]",
  member: "border-border bg-muted text-muted-foreground dark:bg-muted",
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
      ? "border-[#284231] bg-[#284231] text-[#F0E3C2] dark:border-[#3A5243] dark:bg-[#223027] dark:text-[#DCE8DF]"
      : score >= 60
        ? "border-[#35526B] bg-[#35526B] text-[#F0F4F8] dark:border-[#3C4E5E] dark:bg-[#232D36] dark:text-[#D7E2EC]"
        : score >= 40
          ? "border-[#9B6E29] bg-[#9B6E29] text-[#FCF7EE] dark:border-[#7A5E2E] dark:bg-[#332919] dark:text-[#F0E1BE]"
          : "border-[#8B3A35] bg-[#8B3A35] text-[#FBF2F1] dark:border-[#783B3B] dark:bg-[#341C1C] dark:text-[#EED1D1]";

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
