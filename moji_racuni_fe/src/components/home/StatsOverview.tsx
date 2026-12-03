import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import {
  ArrowRightIcon,
  Building2Icon,
  PackageIcon,
  ReceiptTextIcon,
  StoreIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import EmptyState from "@/components/common/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import useStatsSummaryQuery from "@/hooks/queries/useStatsSummaryQuery";
import useAuthUser from "@/hooks/useAuthUser";
import {
  PREVIOUS_PERIOD_LABELS,
  formatPercentChange,
  getSummaryChanges,
} from "@/lib/stats";
import type { StatsSummary } from "@/types/api";
import type { TimeSpan } from "@/types/ui";
import { formatAmount, formatCount, getTimeSpanRange } from "@/utils/utils";

const TIME_SPANS: { value: TimeSpan; label: string }[] = [
  { value: "month", label: "Mesec" },
  { value: "year", label: "Godina" },
  { value: "all", label: "Sve" },
];

const PERIOD_DESCRIPTIONS: Record<TimeSpan, string> = {
  month: "Tekući mesec u odnosu na prošli",
  year: "Tekuća godina u odnosu na prošlu",
  all: "Svi računi",
};

const EMPTY_PERIOD_TITLES: Record<TimeSpan, string> = {
  month: "Nema računa u ovom mesecu",
  year: "Nema računa u ovoj godini",
  all: "Još nema računa",
};

/**
 * Rast iznosa (potrošnja, cene) je za korisnika loš, a pad dobar; rast broja računa ili poseta
 * nije ni jedno ni drugo, pa je neutralan.
 */
type TrendKind = "amount" | "count";

type TrendBadgeProps = {
  change: number | null;
  kind: TrendKind;
  /** Period sa kojim se poredi ("prošli mesec"); bez njega nema poređenja. */
  comparedTo: string | null;
};

const TrendBadge = ({ change, kind, comparedTo }: TrendBadgeProps) => {
  if (change === null || change === 0 || comparedTo === null) {
    return null;
  }

  const rising = change > 0;
  const Icon = rising ? TrendingUpIcon : TrendingDownIcon;
  let variant: "default" | "secondary" = "secondary";
  let className: string | undefined;
  if (kind === "amount") {
    variant = "default";
    className = rising ? "bg-warning text-warning-foreground" : undefined;
  }

  return (
    <Badge
      variant={variant}
      className={className}
      data-trend={rising ? "up" : "down"}
    >
      <Icon data-icon="inline-start" aria-hidden="true" />
      <span className="tabular-nums">{formatPercentChange(change)}</span>
      <span className="sr-only"> u odnosu na {comparedTo}</span>
    </Badge>
  );
};

type StatCardProps = {
  label: string;
  icon: LucideIcon;
  children: ReactNode;
  className?: string;
};

const StatCard = ({
  label,
  icon: Icon,
  children,
  className,
}: StatCardProps) => (
  <Card size="sm" className={className}>
    <CardHeader>
      <h3 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Icon className="size-4" aria-hidden="true" />
        {label}
      </h3>
    </CardHeader>
    <CardContent className="flex flex-1 flex-col gap-2">{children}</CardContent>
  </Card>
);

const StatValue = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => (
  <p
    className={cn(
      "font-heading text-2xl font-semibold tracking-tight tabular-nums",
      className,
    )}
  >
    {children}
  </p>
);

const StatName = ({ children }: { children: ReactNode }) => (
  <p className="font-heading text-lg leading-snug font-semibold wrap-break-word">
    {children}
  </p>
);

const GRID_CLASS = "grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6";
const CARD_SPANS = {
  main: "col-span-2",
  small: "col-span-1 lg:col-span-2",
  wide: "col-span-2 lg:col-span-3",
};

const StatsCards = ({
  stats,
  previous,
  comparedTo,
}: {
  stats: StatsSummary;
  previous: StatsSummary | undefined;
  comparedTo: string | null;
}) => {
  const changes = previous ? getSummaryChanges(stats, previous) : null;
  const { topCompany, topItem } = stats;

  return (
    <div className={GRID_CLASS}>
      <StatCard
        label="Ukupno potrošeno"
        icon={WalletIcon}
        className={CARD_SPANS.main}
      >
        <StatValue className="text-3xl">
          {formatAmount(stats.totalSpent ?? 0)}
        </StatValue>
        <TrendBadge
          change={changes?.totalSpent ?? null}
          kind="amount"
          comparedTo={comparedTo}
        />
      </StatCard>
      <StatCard
        label="Broj računa"
        icon={ReceiptTextIcon}
        className={CARD_SPANS.small}
      >
        <StatValue>{formatCount(stats.receiptsCount)}</StatValue>
        <TrendBadge
          change={changes?.receiptsCount ?? null}
          kind="count"
          comparedTo={comparedTo}
        />
      </StatCard>
      <StatCard
        label="Posećene prodavnice"
        icon={StoreIcon}
        className={CARD_SPANS.small}
      >
        <StatValue>{formatCount(stats.unitCount)}</StatValue>
        <TrendBadge
          change={changes?.unitCount ?? null}
          kind="count"
          comparedTo={comparedTo}
        />
      </StatCard>
      <StatCard
        label="Najposećenije preduzeće"
        icon={Building2Icon}
        className={CARD_SPANS.wide}
      >
        <StatName>{topCompany?.companyName ?? "—"}</StatName>
        <dl className="grid grid-cols-2 divide-x">
          <div className="flex min-w-0 flex-col gap-1 pr-4">
            <dt className="text-muted-foreground">Računa</dt>
            <dd className="flex flex-col items-start gap-2">
              <StatValue className="text-xl">
                {formatCount(topCompany?.receiptCount ?? 0)}
              </StatValue>
              <TrendBadge
                change={changes?.topCompanyReceiptCount ?? null}
                kind="count"
                comparedTo={comparedTo}
              />
            </dd>
          </div>
          <div className="flex min-w-0 flex-col gap-1 pl-4">
            <dt className="text-muted-foreground">Potrošeno</dt>
            <dd className="flex flex-col items-start gap-2">
              <StatValue className="text-xl">
                {formatAmount(topCompany?.priceSum ?? 0)}
              </StatValue>
              <TrendBadge
                change={changes?.topCompanyPriceSum ?? null}
                kind="amount"
                comparedTo={comparedTo}
              />
            </dd>
          </div>
        </dl>
      </StatCard>
      <StatCard
        label="Najskuplji proizvod"
        icon={PackageIcon}
        className={CARD_SPANS.wide}
      >
        <StatName>{topItem?.name ?? "—"}</StatName>
        <StatValue className="text-xl">
          {formatAmount(topItem?.price ?? 0)}
        </StatValue>
        <TrendBadge
          change={changes?.topItemPrice ?? null}
          kind="amount"
          comparedTo={comparedTo}
        />
      </StatCard>
    </div>
  );
};

const StatsSkeleton = () => (
  <div
    role="status"
    aria-label="Učitavanje statistike..."
    className={GRID_CLASS}
  >
    {[
      CARD_SPANS.main,
      CARD_SPANS.small,
      CARD_SPANS.small,
      CARD_SPANS.wide,
      CARD_SPANS.wide,
    ].map((span, index) => (
      <Card key={index} size="sm" aria-hidden="true" className={span}>
        <CardHeader>
          <Skeleton className="h-4 w-2/3 max-w-40" />
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <Skeleton className="h-8 w-1/2 max-w-48" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </CardContent>
      </Card>
    ))}
  </div>
);

const getEmptyPeriodDescription = (hasPrevious: boolean, isAdmin: boolean) => {
  if (hasPrevious) {
    return isAdmin
      ? "Pogledajte statistiku svih računa."
      : "Dodajte račun ili pogledajte statistiku svih računa.";
  }
  return isAdmin
    ? "Kada korisnici dodaju račune, ovde će se prikazati statistika."
    : "Dodajte račun i ovde će se prikazati statistika.";
};

type StatsOverviewProps = {
  /** Korisnik još nema nijedan račun: umesto statistike poziv da doda prvi. */
  noReceipts?: boolean;
};

/** Osnovna statistika izabranog perioda sa promenom u odnosu na prethodni period. */
const StatsOverview = ({ noReceipts = false }: StatsOverviewProps) => {
  const { isAdmin } = useAuthUser();
  const [timeSpan, setTimeSpan] = useState<TimeSpan>("month");
  const hasPrevious = timeSpan !== "all";
  const statsQuery = useStatsSummaryQuery(getTimeSpanRange(timeSpan));
  // Za "Sve" nema prethodnog perioda, pa ni procentualne promene
  const previousQuery = useStatsSummaryQuery(
    getTimeSpanRange(timeSpan, true),
    hasPrevious,
  );
  const stats = statsQuery.data;
  const comparedTo = hasPrevious ? PREVIOUS_PERIOD_LABELS[timeSpan] : null;

  let content: ReactNode;
  if (noReceipts) {
    content = (
      <EmptyState
        icon={<ReceiptTextIcon />}
        title="Dodajte prvi račun"
        description="Nalepite link sa QR koda fiskalnog računa u polje iznad i ovde će se prikazati vaša potrošnja."
      />
    );
  } else if (!stats && statsQuery.isError) {
    content = (
      <EmptyState
        icon={<TriangleAlertIcon />}
        title="Statistika nije učitana"
        description="Proverite vezu i pokušajte ponovo."
        action={
          <Button
            variant="outline"
            onClick={() => {
              void statsQuery.refetch();
              if (hasPrevious) {
                void previousQuery.refetch();
              }
            }}
          >
            Pokušaj ponovo
          </Button>
        }
      />
    );
  } else if (!stats || (hasPrevious && previousQuery.isPending)) {
    // Čeka se i prethodni period, da se procenti ne pojave naknadno
    content = <StatsSkeleton />;
  } else if (!stats.totalSpent) {
    content = (
      <EmptyState
        icon={<ReceiptTextIcon />}
        title={EMPTY_PERIOD_TITLES[timeSpan]}
        description={getEmptyPeriodDescription(hasPrevious, isAdmin)}
        action={
          hasPrevious && (
            <Button variant="outline" onClick={() => setTimeSpan("all")}>
              Prikaži sve
            </Button>
          )
        }
      />
    );
  } else {
    content = (
      <StatsCards
        stats={stats}
        previous={hasPrevious ? previousQuery.data : undefined}
        comparedTo={comparedTo}
      />
    );
  }

  return (
    <section
      aria-labelledby="statistika-naslov"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2
            id="statistika-naslov"
            className="font-heading text-xl font-semibold tracking-tight"
          >
            Statistika
          </h2>
          {!noReceipts && (
            <p className="text-sm text-muted-foreground">
              {PERIOD_DESCRIPTIONS[timeSpan]}
            </p>
          )}
        </div>
        {!noReceipts && (
          <div className="flex items-center justify-between gap-3">
            <ToggleGroup
              aria-label="Period statistike"
              variant="outline"
              spacing={0}
              value={[timeSpan]}
              onValueChange={(value) => {
                // Klik na već izabran period ga ne poništava
                const [next] = value as TimeSpan[];
                if (next) {
                  setTimeSpan(next);
                }
              }}
            >
              {TIME_SPANS.map(({ value, label }) => (
                <ToggleGroupItem
                  key={value}
                  value={value}
                  className="px-3 aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90 aria-pressed:hover:text-primary-foreground"
                >
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Link
              to="/statistika"
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              Pogledaj više
              <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
      {content}
    </section>
  );
};

export default StatsOverview;
