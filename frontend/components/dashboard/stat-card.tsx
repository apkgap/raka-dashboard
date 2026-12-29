"use client";

import { RemixiconComponentType } from "@remixicon/react";

import { Sparkline } from "@/components/charts/sparkline";
import type { ValueKind } from "@/components/charts/theme";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export type StatCardSparkline = {
  /** Satang when `valueKind` is "baht", the displayed unit otherwise. */
  values: number[];
  valueKind?: ValueKind;
};

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  sparkline,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: RemixiconComponentType;
  sparkline?: StatCardSparkline;
}) {
  const hasSparkline = (sparkline?.values.length ?? 0) >= 2;

  return (
    <Card data-testid="dashboard-stat-card-Card-1" id="dashboard-stat-card-Card-1" className="dashboard-stat-card-Card-1 flex h-full flex-col justify-between">
      <CardHeader data-testid="dashboard-stat-card-CardHeader-1" id="dashboard-stat-card-CardHeader-1" className="flex flex-row items-start justify-between space-y-0 pb-2">
        <div id="dashboard-stat-card-div-1" data-testid="dashboard-stat-card-div-1" className="space-y-1">
          <CardDescription data-testid="dashboard-stat-card-CardDescription-1" id="dashboard-stat-card-CardDescription-1" className="dashboard-stat-card-CardDescription-1">{label}</CardDescription>
          <CardTitle data-testid="dashboard-stat-card-CardTitle-1" id="dashboard-stat-card-CardTitle-1" className="text-2xl font-normal tabular-nums">
            {value}
          </CardTitle>
        </div>
        {Icon && (
          <span id="dashboard-stat-card-span-1" data-testid="dashboard-stat-card-span-1" className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Icon className="h-4 w-4" />
          </span>
        )}
      </CardHeader>
      {hasSparkline || hint ? (
        <CardContent data-testid="dashboard-stat-card-CardContent-1" id="dashboard-stat-card-CardContent-1" className="space-y-1">
          {sparkline && hasSparkline ? (
            <Sparkline
              values={sparkline.values}
              valueKind={sparkline.valueKind ?? "count"}
              label={`แนวโน้ม${label}`}
            />
          ) : null}
          {hint && (
            <p id="dashboard-stat-card-p-1" data-testid="dashboard-stat-card-p-1" className="text-xs text-muted-foreground">{hint}</p>
          )}
        </CardContent>
      ) : null}
    </Card>
  );
}