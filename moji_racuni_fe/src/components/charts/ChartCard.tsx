import { createElement, useId, useState, type ReactNode } from "react";
import { cn } from "cn";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

type ChartView = "chart" | "table";

const VIEWS: { value: ChartView; label: string }[] = [
  { value: "chart", label: "Grafikon" },
  { value: "table", label: "Tabela" },
];

type ChartCardProps = {
  title: string;
  description?: ReactNode;
  headingLevel?: 2 | 3;
  children: ReactNode;
  table?: ReactNode;
  footer?: ReactNode;
  stale?: boolean;
  className?: string;
};

const ChartCard = ({
  title,
  description,
  headingLevel = 2,
  children,
  table,
  footer,
  stale = false,
  className,
}: ChartCardProps) => {
  const [view, setView] = useState<ChartView>("chart");
  const titleId = useId();

  return (
    <Card
      role="group"
      aria-labelledby={titleId}
      className={cn("min-w-0", className)}
    >
      <CardHeader>
        {createElement(
          `h${headingLevel}`,
          {
            id: titleId,
            className: "font-heading text-base leading-snug font-semibold",
          },
          title,
        )}
        {description && <CardDescription>{description}</CardDescription>}
        {table && (
          <CardAction>
            <ToggleGroup
              aria-label={`Prikaz: ${title}`}
              variant="outline"
              size="sm"
              spacing={0}
              value={[view]}
              onValueChange={(value) => {
                const [next] = value as ChartView[];
                if (next) {
                  setView(next);
                }
              }}
            >
              {VIEWS.map(({ value, label }) => (
                <ToggleGroupItem key={value} value={value} className="px-2.5">
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </CardAction>
        )}
      </CardHeader>
      <CardContent
        aria-busy={stale || undefined}
        className={cn(
          "flex-1 transition-opacity motion-reduce:transition-none",
          stale && "opacity-60",
        )}
      >
        {table && view === "table" ? table : children}
        {footer}
      </CardContent>
    </Card>
  );
};

export default ChartCard;
