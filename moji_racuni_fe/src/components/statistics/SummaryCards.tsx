import type { ReactNode } from "react";
import {
  BanknoteIcon,
  Building2Icon,
  BuildingIcon,
  CalculatorIcon,
  CalendarDaysIcon,
  LandmarkIcon,
  ListOrderedIcon,
  PackageIcon,
  ReceiptTextIcon,
  ShoppingBasketIcon,
  StoreIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { StatCard, StatName, StatValue } from "@/components/common/StatCard";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { pluralize } from "@/lib/plural";
import type { StatisticsTab } from "@/lib/statisticsParams";
import type { StatsSummary } from "@/types/api";
import { formatAmount, formatCount } from "@/utils/utils";

const GRID_CLASS = "grid gap-4 sm:grid-cols-3";

const averageFormat = new Intl.NumberFormat("sr-Latn-RS", {
  maximumFractionDigits: 1,
});

type SummaryCard = { label: string; icon: LucideIcon; value: ReactNode };

const amount = (value: number | null) => (
  <StatValue>{formatAmount(value ?? 0)}</StatValue>
);

const count = (value: number | null) => (
  <StatValue>{formatCount(value ?? 0)}</StatValue>
);

/** Naziv (preduzeća, proizvoda) sa vrednošću ispod; crtica kada ga nema. */
const named = (name: string | undefined, detail: string) =>
  name ? (
    <>
      <StatName>{name}</StatName>
      <p className="text-muted-foreground tabular-nums">{detail}</p>
    </>
  ) : (
    <StatName>—</StatName>
  );

const CARDS: Record<StatisticsTab, (summary: StatsSummary) => SummaryCard[]> = {
  potrosnja: (summary) => [
    {
      label: "Ukupno potrošeno",
      icon: WalletIcon,
      value: amount(summary.totalSpent),
    },
    {
      label: "Potrošeno na PDV",
      icon: LandmarkIcon,
      value: amount(summary.totalSpentVat),
    },
    {
      label: "Najviše potrošeno u jednom danu",
      icon: CalendarDaysIcon,
      value: amount(summary.mostSpentInADay),
    },
  ],
  racuni: (summary) => [
    {
      label: "Ukupan broj računa",
      icon: ReceiptTextIcon,
      value: count(summary.receiptsCount),
    },
    {
      label: "Najveći račun",
      icon: BanknoteIcon,
      value: amount(summary.mostSpentReceipt),
    },
    {
      label: "Prosečna vrednost računa",
      icon: CalculatorIcon,
      value: amount(summary.avgSpentReceipt),
    },
  ],
  preduzeca: (summary) => [
    {
      label: "Najposećenije preduzeće",
      icon: Building2Icon,
      value: named(
        summary.topCompany?.companyName,
        `${pluralize(summary.topCompany?.receiptCount ?? 0, {
          one: "{n} račun",
          few: "{n} računa",
          other: "{n} računa",
        })} · ${formatAmount(summary.topCompany?.priceSum ?? 0)}`,
      ),
    },
    {
      label: "Broj posećenih preduzeća",
      icon: BuildingIcon,
      value: count(summary.companyCount),
    },
    {
      label: "Broj posećenih prodajnih mesta",
      icon: StoreIcon,
      value: count(summary.unitCount),
    },
  ],
  proizvodi: (summary) => [
    {
      label: "Najskuplji proizvod",
      icon: PackageIcon,
      value: named(
        summary.topItem?.name,
        formatAmount(summary.topItem?.price ?? 0),
      ),
    },
    {
      label: "Najviše stavki na jednom računu",
      icon: ListOrderedIcon,
      value: count(summary.mostItems),
    },
    {
      label: "Prosečan broj stavki na računu",
      icon: ShoppingBasketIcon,
      value: (
        <StatValue>{averageFormat.format(summary.avgItems ?? 0)}</StatValue>
      ),
    },
  ],
};

type SummaryCardsProps = {
  tab: StatisticsTab;
  summary: StatsSummary;
  className?: string;
};

export const SummaryCards = ({
  tab,
  summary,
  className,
}: SummaryCardsProps) => (
  <div className={cn(GRID_CLASS, className)}>
    {CARDS[tab](summary).map(({ label, icon, value }) => (
      <StatCard key={label} label={label} icon={icon} headingLevel={2}>
        {value}
      </StatCard>
    ))}
  </div>
);

export const SummaryCardsSkeleton = () => (
  <div className={GRID_CLASS} aria-hidden="true">
    {Array.from({ length: 3 }, (_, index) => (
      <Card key={index} size="sm">
        <CardHeader>
          <Skeleton className="h-4 w-2/3 max-w-40" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-8 w-1/2 max-w-48" />
        </CardContent>
      </Card>
    ))}
  </div>
);
