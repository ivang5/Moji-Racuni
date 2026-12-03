import { Link } from "react-router";
import RankedCard from "@/components/statistics/RankedCard";
import {
  useStatisticsTopCompaniesQuery,
  useStatisticsTopCompanyTypesQuery,
} from "@/hooks/queries/useStatisticsTopQueries";
import { pluralize } from "@/lib/plural";
import { toRankedData } from "@/lib/statsCharts";
import type {
  CompanyStat,
  CompanyTypeStat,
  DateRange,
  StatsSummary,
} from "@/types/api";
import { formatAmount } from "@/utils/utils";

const formatReceiptCount = (count: number) =>
  pluralize(count, {
    one: "{n} račun",
    few: "{n} računa",
    other: "{n} računa",
  });

const companiesBy =
  (order: "spent" | "visits", summary: StatsSummary) => (rows: CompanyStat[]) =>
    toRankedData(rows, {
      key: (row) => row.companyTin,
      name: (row) => row.companyName,
      value: (row) => (order === "spent" ? row.priceSum : row.receiptCount),
      total: order === "spent" ? summary.totalSpent : summary.receiptsCount,
    });

const typesBy =
  (order: "spent" | "visits", summary: StatsSummary) =>
  (rows: CompanyTypeStat[]) =>
    toRankedData(rows, {
      key: (row) => row.companyType,
      name: (row) => row.companyType,
      value: (row) => (order === "spent" ? row.priceSum : row.receiptCount),
      total: order === "spent" ? summary.totalSpent : summary.receiptsCount,
    });

const SECTION_HEADING_CLASS =
  "font-heading text-lg font-semibold tracking-tight";
const GRID_CLASS = "grid gap-4 lg:grid-cols-2";

type SectionProps = {
  range: DateRange;
  summary: StatsSummary;
};

const CompanyTypesSection = ({ range, summary }: SectionProps) => {
  const spentQuery = useStatisticsTopCompanyTypesQuery("spent", range, true);
  const visitsQuery = useStatisticsTopCompanyTypesQuery("visits", range, true);
  const emptyText = (
    <>
      Nijedno preduzeće sa računima u ovom periodu nema tip. Tip dodeljujete u
      detaljima preduzeća na stranici{" "}
      <Link
        to="/preduzeca"
        className="text-primary underline underline-offset-4"
      >
        Preduzeća
      </Link>
      .
    </>
  );

  return (
    <section
      aria-labelledby="statistika-tipovi"
      className="flex flex-col gap-3"
    >
      <h2 id="statistika-tipovi" className={SECTION_HEADING_CLASS}>
        Tipovi preduzeća
      </h2>
      <div className={GRID_CLASS}>
        <RankedCard
          title="Najveći troškovi po tipu"
          description="Prvih 10 tipova po ukupnom iznosu računa."
          headingLevel={3}
          query={spentQuery}
          toData={typesBy("spent", summary)}
          format={formatAmount}
          color="chart-1"
          restLabel="Ostali tipovi i preduzeća bez tipa"
          emptyText={emptyText}
        />
        <RankedCard
          title="Najposećeniji tipovi"
          description="Prvih 10 tipova po broju računa."
          headingLevel={3}
          query={visitsQuery}
          toData={typesBy("visits", summary)}
          format={formatReceiptCount}
          color="chart-2"
          restLabel="Ostali tipovi i preduzeća bez tipa"
          emptyText={emptyText}
        />
      </div>
    </section>
  );
};

type CompaniesSectionProps = SectionProps & {
  /** Tipovi preduzeća su lični, pa ih ADMIN nema. */
  showCompanyTypes: boolean;
};

const CompaniesSection = ({
  range,
  summary,
  showCompanyTypes,
}: CompaniesSectionProps) => {
  const spentQuery = useStatisticsTopCompaniesQuery("spent", range);
  const visitsQuery = useStatisticsTopCompaniesQuery("visits", range);

  return (
    <div className="flex flex-col gap-8">
      <section
        aria-labelledby="statistika-preduzeca"
        className="flex flex-col gap-3"
      >
        <h2 id="statistika-preduzeca" className={SECTION_HEADING_CLASS}>
          Preduzeća
        </h2>
        <div className={GRID_CLASS}>
          <RankedCard
            title="Najveći troškovi"
            description="Prvih 10 preduzeća po ukupnom iznosu računa."
            headingLevel={3}
            query={spentQuery}
            toData={companiesBy("spent", summary)}
            format={formatAmount}
            color="chart-1"
            restLabel="Ostala preduzeća"
          />
          <RankedCard
            title="Najposećenija"
            description="Prvih 10 preduzeća po broju računa."
            headingLevel={3}
            query={visitsQuery}
            toData={companiesBy("visits", summary)}
            format={formatReceiptCount}
            color="chart-2"
            restLabel="Ostala preduzeća"
          />
        </div>
      </section>
      {showCompanyTypes && (
        <CompanyTypesSection range={range} summary={summary} />
      )}
    </div>
  );
};

export default CompaniesSection;
