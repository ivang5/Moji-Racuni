import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { cn } from "cn";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatCompactNumber,
  getNiceTicks,
  type TimeSeriesDatum,
} from "@/lib/statsCharts";
import type { TimeSeriesValue, TimeUnit } from "@/types/api";
import { formatAmount, formatCount } from "@/utils/utils";

/** Iznosi su u boji `--chart-1` (brend zelena), a brojevi računa u `--chart-2`. */
const TIME_SERIES_VALUES: Record<
  TimeSeriesValue,
  { label: string; color: string; format: (value: number) => string }
> = {
  spent: {
    label: "Potrošeno",
    color: "var(--chart-1)",
    format: formatAmount,
  },
  count: {
    label: "Broj računa",
    color: "var(--chart-2)",
    format: formatCount,
  },
};

const UNIT_HEADERS: Record<TimeUnit, string> = {
  hours: "Sat",
  weekdays: "Dan",
  months: "Mesec",
};

type TimeSeriesProps = {
  data: TimeSeriesDatum[];
  value: TimeSeriesValue;
};

export const TimeSeriesBarChart = ({
  data,
  value,
  className,
}: TimeSeriesProps & { className?: string }) => {
  const series = TIME_SERIES_VALUES[value];
  const ticks = getNiceTicks(Math.max(...data.map((datum) => datum[value])), {
    integer: value === "count",
  });
  const config = {
    [value]: { label: series.label, color: series.color },
  } satisfies ChartConfig;

  return (
    <ChartContainer
      config={config}
      className={cn("aspect-auto h-64 w-full", className)}
    >
      <BarChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          interval="preserveStartEnd"
          minTickGap={4}
        />
        <YAxis
          width="auto"
          tickLine={false}
          axisLine={false}
          tickMargin={4}
          ticks={ticks}
          domain={[0, ticks.at(-1) ?? "auto"]}
          interval={0}
          tickFormatter={formatCompactNumber}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) =>
                (payload[0]?.payload as TimeSeriesDatum | undefined)?.fullLabel
              }
              formatter={(amount) => (
                <div className="flex w-full items-center justify-between gap-4">
                  <span className="text-muted-foreground">{series.label}</span>
                  <span className="font-medium text-foreground tabular-nums">
                    {series.format(Number(amount))}
                  </span>
                </div>
              )}
            />
          }
        />
        <Bar
          dataKey={value}
          fill={`var(--color-${value})`}
          radius={[4, 4, 0, 0]}
          maxBarSize={24}
        />
      </BarChart>
    </ChartContainer>
  );
};

export const TimeSeriesTable = ({
  data,
  value,
  unit,
}: TimeSeriesProps & { unit: TimeUnit }) => {
  const series = TIME_SERIES_VALUES[value];

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{UNIT_HEADERS[unit]}</TableHead>
          <TableHead className="text-right">{series.label}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.map((datum) => (
          <TableRow key={datum.bucket}>
            <TableCell>{datum.fullLabel}</TableCell>
            <TableCell className="text-right tabular-nums">
              {series.format(datum[value])}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};
