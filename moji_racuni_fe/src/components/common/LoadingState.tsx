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
