import { cn } from "cn";
import { formatShare, type RankedData } from "@/lib/statsCharts";

type RankedBarListProps = {
  data: RankedData;
  format: (value: number) => string;
  color: "chart-1" | "chart-2";
  restLabel?: string;
  className?: string;
};

const BAR_COLORS = { "chart-1": "bg-chart-1", "chart-2": "bg-chart-2" };

const Share = ({ share }: { share: number }) => (
  <span className="w-12 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
    <span className="sr-only">udeo </span>
    {formatShare(share)}
  </span>
);

const RankedBarList = ({
  data,
  format,
  color,
  restLabel,
  className,
}: RankedBarListProps) => {
  const max = Math.max(...data.rows.map((row) => row.value), 0);

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <ol className="flex flex-col gap-3">
        {data.rows.map((row, index) => (
          <li key={row.key} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="flex min-w-0 gap-1">
                <span className="min-w-6 shrink-0 text-muted-foreground tabular-nums">
                  {index + 1}.
                </span>
                <span className="min-w-0 wrap-break-word">{row.name}</span>
              </span>
              <span className="shrink-0 font-medium tabular-nums">
                {format(row.value)}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <div className="h-2 flex-1" aria-hidden="true">
                <div
                  className={cn(
                    "h-full min-w-0.5 rounded-r-lg",
                    BAR_COLORS[color],
                  )}
                  style={{ width: max > 0 ? `${(row.value / max) * 100}%` : 0 }}
                />
              </div>
              {row.share !== null && <Share share={row.share} />}
            </div>
          </li>
        ))}
      </ol>
      {data.rest && restLabel && (
        <p className="flex items-baseline justify-between gap-3 border-t pt-3 text-muted-foreground">
          <span className="min-w-0">{restLabel}</span>
          <span className="flex shrink-0 items-baseline gap-3">
            <span className="tabular-nums">{format(data.rest.value)}</span>
            {data.rest.share !== null && <Share share={data.rest.share} />}
          </span>
        </p>
      )}
    </div>
  );
};

export default RankedBarList;
