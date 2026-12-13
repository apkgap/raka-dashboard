import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function OverviewSkeleton() {
  return (
    <div id="dashboard-overview-skeleton-div-1" data-testid="dashboard-overview-skeleton-div-1" className="space-y-4">
      <div id="dashboard-overview-skeleton-div-2" data-testid="dashboard-overview-skeleton-div-2" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card data-testid="dashboard-overview-skeleton-Card-1" id={`dashboard-overview-skeleton-Card-1-${index}`} className="dashboard-overview-skeleton-Card-1" key={index}>
            <CardHeader data-testid="dashboard-overview-skeleton-CardHeader-1" id={`dashboard-overview-skeleton-CardHeader-1-${index}`} className="space-y-2">
              <Skeleton data-testid="dashboard-overview-skeleton-Skeleton-1" id={`dashboard-overview-skeleton-Skeleton-1-${index}`} className="h-3 w-24" />
              <Skeleton data-testid="dashboard-overview-skeleton-Skeleton-2" id={`dashboard-overview-skeleton-Skeleton-2-${index}`} className="h-7 w-32" />
            </CardHeader>
            <CardContent data-testid="dashboard-overview-skeleton-CardContent-1" id={`dashboard-overview-skeleton-CardContent-1-${index}`} className="dashboard-overview-skeleton-CardContent-1">
              <Skeleton data-testid="dashboard-overview-skeleton-Skeleton-3" id={`dashboard-overview-skeleton-Skeleton-3-${index}`} className="h-3 w-40" />
            </CardContent>
          </Card>
        ))}
      </div>

      <Card data-testid="dashboard-overview-skeleton-Card-2" id="dashboard-overview-skeleton-Card-2" className="dashboard-overview-skeleton-Card-2">
        <CardHeader data-testid="dashboard-overview-skeleton-CardHeader-2" id="dashboard-overview-skeleton-CardHeader-2" className="space-y-2">
          <Skeleton data-testid="dashboard-overview-skeleton-Skeleton-4" id="dashboard-overview-skeleton-Skeleton-4" className="h-5 w-40" />
          <Skeleton data-testid="dashboard-overview-skeleton-Skeleton-5" id="dashboard-overview-skeleton-Skeleton-5" className="h-3 w-64" />
        </CardHeader>
        <CardContent data-testid="dashboard-overview-skeleton-CardContent-2" id="dashboard-overview-skeleton-CardContent-2" className="dashboard-overview-skeleton-CardContent-2">
          <Skeleton data-testid="dashboard-overview-skeleton-Skeleton-6" id="dashboard-overview-skeleton-Skeleton-6" className="h-[280px] w-full" />
        </CardContent>
      </Card>

      <Card data-testid="dashboard-overview-skeleton-Card-3" id="dashboard-overview-skeleton-Card-3" className="dashboard-overview-skeleton-Card-3">
        <CardHeader data-testid="dashboard-overview-skeleton-CardHeader-3" id="dashboard-overview-skeleton-CardHeader-3" className="space-y-2">
          <Skeleton data-testid="dashboard-overview-skeleton-Skeleton-7" id="dashboard-overview-skeleton-Skeleton-7" className="h-5 w-36" />
          <Skeleton data-testid="dashboard-overview-skeleton-Skeleton-8" id="dashboard-overview-skeleton-Skeleton-8" className="h-3 w-56" />
        </CardHeader>
        <CardContent data-testid="dashboard-overview-skeleton-CardContent-3" id="dashboard-overview-skeleton-CardContent-3" className="space-y-3">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton data-testid="dashboard-overview-skeleton-Skeleton-9" id={`dashboard-overview-skeleton-Skeleton-9-${index}`} key={index} className="h-8 w-full" />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}