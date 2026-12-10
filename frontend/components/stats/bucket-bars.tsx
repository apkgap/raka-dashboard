"use client";

import { BarsChart } from "@/components/charts/bars";

export type BucketBar = {
  label: string;
  count: number;
};

/**
 * A distribution that the API has already cut into fixed buckets (LTV bands,
 * catalog price bands). The values arrive as `{label, count}` with the bucket
 * text owned by the backend, so the kit's `Histogram` cannot draw them: that
 * form takes satang edges and prints its own `from–to` labels. This wrapper
 * therefore uses the kit's bar form with `sort="none"`, which keeps the bands
 * in the order the API defined and never invents an edge or a bin width.
 */
export function BucketBars({
  title,
  description,
  caveat,
  buckets,
  seriesLabel,
  orientation = "vertical",
  labelWidth = 96,
  emptyMessage,
}: {
  title: string;
  description?: string;
  caveat?: string;
  buckets: BucketBar[];
  seriesLabel: string;
  orientation?: "vertical" | "horizontal";
  labelWidth?: number;
  emptyMessage?: string;
}) {
  return (
    <BarsChart
      title={title}
      description={description}
      caveat={caveat}
      rows={buckets.map((bucket) => ({
        label: bucket.label,
        values: [bucket.count],
      }))}
      series={[{ label: seriesLabel, valueKind: "count" }]}
      orientation={orientation}
      labelWidth={labelWidth}
      sort="none"
      height="sm"
      emptyMessage={emptyMessage}
    />
  );
}