import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { cn } from "cn";
import { Button } from "@/components/ui/button";

type ChartQueryStateProps = {
  query: Pick<UseQueryResult, "isError" | "data" | "refetch">;
  /** Podaci su stigli, ali nema šta da se prikaže. */
  empty: boolean;
  emptyText?: ReactNode;
  skeleton: ReactNode;
  className?: string;
};

const ChartQueryState = ({
  query,
  empty,
  emptyText = "Nema podataka za izabrani period.",
  skeleton,
  className,
}: ChartQueryStateProps) => {
  if (query.isError && query.data === undefined) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-3 text-center text-muted-foreground",
          className,
        )}
      >
        <p>Podaci nisu učitani.</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void query.refetch()}
        >
          Pokušaj ponovo
        </Button>
      </div>
    );
  }

  if (empty) {
    return (
      <div
        className={cn(
          "flex items-center justify-center text-center text-muted-foreground",
          className,
        )}
      >
        <p className="max-w-sm">{emptyText}</p>
      </div>
    );
  }

  return (
    <div role="status" aria-label="Učitavanje...">
      {skeleton}
    </div>
  );
};

export default ChartQueryState;
