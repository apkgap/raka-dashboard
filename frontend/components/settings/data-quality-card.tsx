"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RiAlertLine, RiArrowRightLine, RiCheckboxCircleLine, RiRefreshLine } from "@remixicon/react";

import { getDataQuality } from "@/lib/api/quality";
import { formatCount } from "@/lib/format";
import type { DataQualityResponse } from "@/types/api";
import { LoadError } from "@/components/dashboard/load-error";
import { StatCard } from "@/components/dashboard/stat-card";
import {
  dataQualityIssueDescription,
  dataQualityIssueLabel,
} from "@/components/settings/data-quality-labels";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

function toError(error: unknown): Error {
  return error instanceof Error
    ? error
    : new Error("ไม่สามารถโหลดรายงานคุณภาพข้อมูลได้");
}

export function DataQualityCard() {
  const [data, setData] = useState<DataQualityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getDataQuality(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setData(null);
        setError(toError(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [reloadKey]);

  const counts = data
    ? Object.entries(data.counts).sort(
        (left, right) =>
          right[1] - left[1] || left[0].localeCompare(right[0]),
      )
    : [];
  const totalIssues = data?.items.length ?? 0;
  const issueTypesFound = counts.filter(([, count]) => count > 0).length;

  return (
    <Card data-testid="settings-data-quality-card-Card-1" id="settings-data-quality-card-Card-1" className="settings-data-quality-card-Card-1">
      <CardHeader data-testid="settings-data-quality-card-CardHeader-1" id="settings-data-quality-card-CardHeader-1" className="settings-data-quality-card-CardHeader-1">
        <div id="settings-data-quality-card-div-1" data-testid="settings-data-quality-card-div-1" className="flex flex-wrap items-start justify-between gap-2">
          <div id="settings-data-quality-card-div-2" data-testid="settings-data-quality-card-div-2" className="space-y-1">
            <div id="settings-data-quality-card-div-3" data-testid="settings-data-quality-card-div-3" className="flex flex-wrap items-center gap-2">
              <CardTitle data-testid="settings-data-quality-card-CardTitle-1" id="settings-data-quality-card-CardTitle-1" className="settings-data-quality-card-CardTitle-1">คุณภาพข้อมูล</CardTitle>
              {data && (
                <Badge data-testid="settings-data-quality-card-Badge-1" id="settings-data-quality-card-Badge-1" className="settings-data-quality-card-Badge-1" variant={totalIssues === 0 ? "success" : "destructive"}>
                  {formatCount(totalIssues)} รายการ
                </Badge>
              )}
            </div>
            <CardDescription data-testid="settings-data-quality-card-CardDescription-1" id="settings-data-quality-card-CardDescription-1" className="settings-data-quality-card-CardDescription-1">
              จำนวนแถวต่อรหัสปัญหาจาก GET /api/v1/data-quality (v_data_quality)
              — ตัวเลขคือจำนวนรายการที่ต้องแก้ ไม่ใช่เปอร์เซ็นต์
            </CardDescription>
          </div>
          <Button data-testid="settings-data-quality-card-Button-1" id="settings-data-quality-card-Button-1" className="settings-data-quality-card-Button-1"
            variant="outline"
            size="sm"
            onClick={() => setReloadKey((value) => value + 1)}
            disabled={loading}
          >
            <RiRefreshLine data-testid="settings-data-quality-card-RiRefreshLine-1" id="settings-data-quality-card-RiRefreshLine-1" className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
            รีเฟรช
          </Button>
        </div>
      </CardHeader>
      <CardContent data-testid="settings-data-quality-card-CardContent-1" id="settings-data-quality-card-CardContent-1" className="space-y-4">
        {error && (
          <LoadError
            error={error}
            notReadyPath="/api/v1/data-quality"
            onRetry={() => setReloadKey((value) => value + 1)}
          />
        )}

        {loading && !data && (
          <div id="settings-data-quality-card-div-4" data-testid="settings-data-quality-card-div-4" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton data-testid="settings-data-quality-card-Skeleton-1" id={`settings-data-quality-card-Skeleton-1-${index}`} key={index} className="h-24 w-full" />
            ))}
          </div>
        )}

        {data && totalIssues === 0 && (
          <Alert data-testid="settings-data-quality-card-Alert-1" id="settings-data-quality-card-Alert-1" className="settings-data-quality-card-Alert-1">
            <RiCheckboxCircleLine data-testid="settings-data-quality-card-RiCheckboxCircleLine-1" id="settings-data-quality-card-RiCheckboxCircleLine-1" className="h-4 w-4" />
            <AlertTitle data-testid="settings-data-quality-card-AlertTitle-1" id="settings-data-quality-card-AlertTitle-1" className="settings-data-quality-card-AlertTitle-1">ไม่พบปัญหาในข้อมูล</AlertTitle>
            <AlertDescription data-testid="settings-data-quality-card-AlertDescription-1" id="settings-data-quality-card-AlertDescription-1" className="settings-data-quality-card-AlertDescription-1">
              ทุกออเดอร์ แชท ลูกค้า และสินค้าเชื่อมโยงกันครบถ้วน
            </AlertDescription>
          </Alert>
        )}

        {counts.length > 0 && (
          <div id="settings-data-quality-card-div-5" data-testid="settings-data-quality-card-div-5" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {counts.map(([issue, count]) => (
              <StatCard
                key={issue}
                label={dataQualityIssueLabel(issue)}
                value={formatCount(count)}
                hint={dataQualityIssueDescription(issue)}
                icon={count > 0 ? RiAlertLine : RiCheckboxCircleLine}
              />
            ))}
          </div>
        )}

        {data && (
          <div id="settings-data-quality-card-div-6" data-testid="settings-data-quality-card-div-6" className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p id="settings-data-quality-card-p-1" data-testid="settings-data-quality-card-p-1" className="text-xs text-muted-foreground">
              พบ {formatCount(totalIssues)} รายการ แยกเป็น{" "}
              {formatCount(issueTypesFound)} ประเภทปัญหา — รายละเอียดราย entity
              อยู่ที่หน้าคุณภาพข้อมูล
            </p>
            <Button data-testid="settings-data-quality-card-Button-2" id="settings-data-quality-card-Button-2" asChild variant="outline" size="sm" className="w-fit">
              <Link data-testid="settings-data-quality-card-Link-1" id="settings-data-quality-card-Link-1" className="settings-data-quality-card-Link-1" href="/quality">
                ดูรายละเอียดที่หน้าคุณภาพข้อมูล
                <RiArrowRightLine data-testid="settings-data-quality-card-RiArrowRightLine-1" id="settings-data-quality-card-RiArrowRightLine-1" className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}