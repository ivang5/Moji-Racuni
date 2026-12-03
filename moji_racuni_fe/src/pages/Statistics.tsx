import { useMemo, type ReactNode } from "react";
import { Link } from "react-router";
import { ReceiptTextIcon, TriangleAlertIcon } from "lucide-react";
import DateRangePicker from "@/components/common/DateRangePicker";
import EmptyState from "@/components/common/EmptyState";
import PageContainer from "@/components/layout/PageContainer";
import PageHeader from "@/components/layout/PageHeader";
import CompaniesSection from "@/components/statistics/CompaniesSection";
import ItemsSection from "@/components/statistics/ItemsSection";
import PdfDownloadButton from "@/components/statistics/PdfDownloadButton";
import {
  SummaryCards,
  SummaryCardsSkeleton,
} from "@/components/statistics/SummaryCards";
import TimeSeriesSection from "@/components/statistics/TimeSeriesSection";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import useStatsSummaryQuery from "@/hooks/queries/useStatsSummaryQuery";
import useAuthUser from "@/hooks/useAuthUser";
import useListSearchParams from "@/hooks/useListSearchParams";
import {
  formatDateRange,
  fromIsoDates,
  toApiDateRange,
  toIsoDates,
} from "@/lib/dateRanges";
import {
  STATISTICS_TABS,
  statisticsSchema,
  type StatisticsTab,
} from "@/lib/statisticsParams";
import type { StatsSummary } from "@/types/api";

// Panel taba počinje karticama (nisu fokusabilne), pa sam panel dobija vidljiv fokus
const PANEL_CLASS =
  "flex flex-col gap-6 rounded-md outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid";

const PERIOD_LABEL_ID = "statistika-period-oznaka";
const PERIOD_PICKER_ID = "statistika-period";

const StatisticsSkeleton = () => (
  <div
    role="status"
    aria-label="Učitavanje statistike..."
    className="flex flex-col gap-6"
  >
    <Skeleton className="h-9 w-full max-w-md" />
    <SummaryCardsSkeleton />
    <div className="grid gap-4 lg:grid-cols-5">
      <Skeleton className="h-80 rounded-xl lg:col-span-2" />
      <Skeleton className="h-80 rounded-xl lg:col-span-3" />
    </div>
  </div>
);

type TabsProps = {
  tab: StatisticsTab;
  onTabChange: (tab: StatisticsTab) => void;
  summary: StatsSummary;
  range: ReturnType<typeof toApiDateRange>;
  stale: boolean;
  isAdmin: boolean;
};

const StatisticsTabs = ({
  tab,
  onTabChange,
  summary,
  range,
  stale,
  isAdmin,
}: TabsProps) => {
  const summaryCards = (value: StatisticsTab) => (
    <SummaryCards
      tab={value}
      summary={summary}
      className={stale ? "opacity-60 transition-opacity" : "transition-opacity"}
    />
  );

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => onTabChange(value as StatisticsTab)}
      className="gap-4"
    >
      <TabsList className="w-full sm:w-fit">
        {STATISTICS_TABS.map(({ value, label }) => (
          <TabsTrigger key={value} value={value} className="px-3">
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="potrosnja" className={PANEL_CLASS}>
        {summaryCards("potrosnja")}
        <TimeSeriesSection value="spent" range={range} />
      </TabsContent>
      <TabsContent value="racuni" className={PANEL_CLASS}>
        {summaryCards("racuni")}
        <TimeSeriesSection value="count" range={range} />
      </TabsContent>
      <TabsContent value="preduzeca" className={PANEL_CLASS}>
        {summaryCards("preduzeca")}
        <CompaniesSection
          range={range}
          summary={summary}
          showCompanyTypes={!isAdmin}
        />
      </TabsContent>
      <TabsContent value="proizvodi" className={PANEL_CLASS}>
        {summaryCards("proizvodi")}
        <ItemsSection range={range} />
      </TabsContent>
    </Tabs>
  );
};

const Statistics = () => {
  const { isAdmin } = useAuthUser();
  const { params, setParams } = useListSearchParams(statisticsSchema);
  const period = useMemo(
    () => fromIsoDates(params.od, params.do),
    [params.od, params.do],
  );
  const range = useMemo(() => toApiDateRange(period), [period]);
  const hasPeriod = params.od !== undefined || params.do !== undefined;
  const summaryQuery = useStatsSummaryQuery(range, { keepPrevious: true });
  const summary = summaryQuery.data;

  const setPeriod = (from?: string, to?: string) =>
    setParams({ od: from, do: to });

  let content: ReactNode;
  if (!summary && summaryQuery.isError) {
    content = (
      <EmptyState
        icon={<TriangleAlertIcon />}
        title="Statistika nije učitana"
        description="Proverite vezu i pokušajte ponovo."
        action={
          <Button variant="outline" onClick={() => void summaryQuery.refetch()}>
            Pokušaj ponovo
          </Button>
        }
      />
    );
  } else if (!summary) {
    content = <StatisticsSkeleton />;
  } else if (summary.receiptsCount === 0 && !summaryQuery.isPlaceholderData) {
    content = hasPeriod ? (
      <EmptyState
        icon={<ReceiptTextIcon />}
        title="Nema računa u izabranom periodu"
        description="Izaberite drugi period ili pogledajte statistiku svih računa."
        action={
          <Button variant="outline" onClick={() => setPeriod()}>
            Prikaži sve
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={<ReceiptTextIcon />}
        title="Još nema računa"
        description={
          isAdmin
            ? "Kada korisnici dodaju račune, ovde će se prikazati statistika."
            : "Dodajte račun na početnoj strani i ovde će se prikazati statistika."
        }
        action={
          !isAdmin && (
            <Link to="/" className={buttonVariants({ variant: "outline" })}>
              Dodaj račun
            </Link>
          )
        }
      />
    );
  } else {
    content = (
      <StatisticsTabs
        tab={params.prikaz}
        onTabChange={(prikaz) => setParams({ prikaz }, { replace: true })}
        summary={summary}
        range={range}
        stale={summaryQuery.isPlaceholderData}
        isAdmin={isAdmin}
      />
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title="Statistika"
        description={
          isAdmin
            ? "Potrošnja svih korisnika po vremenu, preduzećima i proizvodima."
            : "Vaša potrošnja po vremenu, preduzećima i proizvodima."
        }
        actions={
          <>
            <div className="flex items-center gap-2">
              <span
                id={PERIOD_LABEL_ID}
                className="text-sm font-medium text-muted-foreground"
              >
                Period
              </span>
              <DateRangePicker
                id={PERIOD_PICKER_ID}
                labelledBy={`${PERIOD_LABEL_ID} ${PERIOD_PICKER_ID}`}
                value={period}
                onChange={(value) => {
                  const dates = toIsoDates(value);
                  setPeriod(dates.from, dates.to);
                }}
                align="end"
                className="w-auto min-w-36"
              />
            </div>
            <PdfDownloadButton
              range={range}
              period={hasPeriod ? formatDateRange(period, []) : "Svi računi"}
              summary={summaryQuery.isPlaceholderData ? undefined : summary}
              summaryUpdatedAt={summaryQuery.dataUpdatedAt}
              includeCompanyTypes={!isAdmin}
            />
          </>
        }
      />
      {content}
    </PageContainer>
  );
};

export default Statistics;
