import { cn } from "cn";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

type LoadingStateProps = {
  label?: string;
  className?: string;
};

export const LoadingState = ({
  label = "Učitavanje...",
  className,
}: LoadingStateProps) => (
  <div
    role="status"
    className={cn(
      "flex min-h-40 flex-col items-center justify-center gap-3 py-10 text-sm text-muted-foreground",
      className,
    )}
  >
    <Spinner className="size-6" role="presentation" aria-label={undefined} />
    <span>{label}</span>
  </div>
);

type CardGridSkeletonProps = {
  count?: number;
  className?: string;
};

export const CardGridSkeleton = ({
  count = 6,
  className,
}: CardGridSkeletonProps) => (
  <div
    role="status"
    aria-label="Učitavanje..."
    className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-3", className)}
  >
    {Array.from({ length: count }, (_, index) => (
      <Card key={index} aria-hidden="true">
        <CardHeader className="gap-2">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
        </CardHeader>
        <CardContent className="space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </CardContent>
      </Card>
    ))}
  </div>
);

type TableSkeletonProps = {
  rows?: number;
  className?: string;
};

export const TableSkeleton = ({ rows = 8, className }: TableSkeletonProps) => (
  <div
    role="status"
    aria-label="Učitavanje..."
    className={cn("divide-y rounded-xl border bg-card", className)}
  >
    {Array.from({ length: rows }, (_, index) => (
      <div
        key={index}
        aria-hidden="true"
        className="flex items-center gap-4 px-4 py-3"
      >
        <Skeleton className="h-4 w-1/3 md:w-1/5" />
        <Skeleton className="hidden h-4 w-1/4 md:block" />
        <Skeleton className="ml-auto h-5 w-9 rounded-full" />
      </div>
    ))}
  </div>
);
