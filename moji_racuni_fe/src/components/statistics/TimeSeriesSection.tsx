import { useMemo } from "react";
import { cn } from "cn";
import ChartCard from "@/components/charts/ChartCard";
import {
  TimeSeriesBarChart,
  TimeSeriesTable,
} from "@/components/charts/TimeSeriesBarChart";
import ChartQueryState from "@/components/statistics/ChartQueryState";
import { Skeleton } from "@/components/ui/skeleton";
import useStatisticsTimeSeriesQuery from "@/hooks/queries/useStatisticsTimeSeriesQuery";
import { hasTimeSeriesValues, toTimeSeriesData } from "@/lib/statsCharts";
import type { DateRange, TimeSeriesValue, TimeUnit } from "@/types/api";

const CHART_HEIGHT = "h-64";

const TITLES: Record<TimeSeriesValue, Record<TimeUnit, string>> = {
  spent: {
    weekdays: "Potrošnja po danima u nedelji",
    months: "Potrošnja po mesecima",
    hours: "Potrošnja po satima",
  },
  count: {
    weekdays: "Računi po danima u nedelji",
    months: "Računi po mesecima",
    hours: "Računi po satima",
  },
};

const DESCRIPTIONS: Partial<Record<TimeUnit, string>> = {
  months: "Isti mesec svih godina u periodu je sabran.",
  hours: "Po vremenu sa računa.",
};

type TimeSeriesCardProps = {
  unit: TimeUnit;
  value: TimeSeriesValue;
  range: DateRange;
  className?: string;
};

const TimeSeriesCard = ({
  unit,
  value,
  range,
  className,
}: TimeSeriesCardProps) => {
  const query = useStatisticsTimeSeriesQuery(unit, range);
  const data = useMemo(
    () => (query.data ? toTimeSeriesData(query.data, unit) : undefined),
    [query.data, unit],
  );
  const ready = data !== undefined && hasTimeSeriesValues(data, value);

  return (
    <ChartCard
      title={TITLES[value][unit]}
      description={DESCRIPTIONS[unit]}
      stale={query.isPlaceholderData}
      table={
        ready ? (
          <TimeSeriesTable data={data} value={value} unit={unit} />
        ) : undefined
      }
      className={className}
    >
      {ready ? (
        <TimeSeriesBarChart
          data={data}
          value={value}
          className={CHART_HEIGHT}
        />
      ) : (
        <ChartQueryState
          query={query}
          empty={data !== undefined}
          skeleton={<Skeleton className={CHART_HEIGHT} />}
          className={CHART_HEIGHT}
        />
      )}
    </ChartCard>
  );
};

type TimeSeriesSectionProps = {
  value: TimeSeriesValue;
  range: DateRange;
  className?: string;
};

const TimeSeriesSection = ({
  value,
  range,
  className,
}: TimeSeriesSectionProps) => (
  <div className={cn("grid gap-4 lg:grid-cols-5", className)}>
    <TimeSeriesCard
      unit="weekdays"
      value={value}
      range={range}
      className="lg:col-span-2"
    />
    <TimeSeriesCard
      unit="months"
      value={value}
      range={range}
      className="lg:col-span-3"
    />
    <TimeSeriesCard
      unit="hours"
      value={value}
      range={range}
      className="lg:col-span-5"
    />
  </div>
);

export default TimeSeriesSection;
