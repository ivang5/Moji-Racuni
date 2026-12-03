import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import ChartCard from "@/components/charts/ChartCard";
import RankedBarList from "@/components/charts/RankedBarList";
import ChartQueryState from "@/components/statistics/ChartQueryState";
import { Skeleton } from "@/components/ui/skeleton";
import type { RankedData } from "@/lib/statsCharts";

const RankedListSkeleton = () => (
  <div className="flex flex-col gap-3">
    {Array.from({ length: 5 }, (_, index) => (
      <div key={index} className="flex flex-col gap-1.5">
        <div className="flex justify-between gap-3">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-20" />
        </div>
        <Skeleton className="h-2" style={{ width: `${100 - index * 15}%` }} />
      </div>
    ))}
  </div>
);

type RankedCardProps<T> = {
  title: string;
  description?: string;
  headingLevel?: 2 | 3;
  query: UseQueryResult<T[]>;
  toData: (rows: T[]) => RankedData;
  format: (value: number) => string;
  color: "chart-1" | "chart-2";
  restLabel?: string;
  emptyText?: ReactNode;
  className?: string;
};

const RankedCard = <T,>({
  title,
  description,
  headingLevel,
  query,
  toData,
  format,
  color,
  restLabel,
  emptyText,
  className,
}: RankedCardProps<T>) => {
  const rows = query.data;

  return (
    <ChartCard
      title={title}
      description={description}
      headingLevel={headingLevel}
      stale={query.isPlaceholderData}
      className={className}
    >
      {rows && rows.length > 0 ? (
        <RankedBarList
          data={toData(rows)}
          format={format}
          color={color}
          restLabel={restLabel}
        />
      ) : (
        <ChartQueryState
          query={query}
          empty={rows !== undefined}
          emptyText={emptyText}
          skeleton={<RankedListSkeleton />}
          className="min-h-40"
        />
      )}
    </ChartCard>
  );
};

export default RankedCard;
