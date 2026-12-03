import RankedCard from "@/components/statistics/RankedCard";
import { useStatisticsMostValuableItemsQuery } from "@/hooks/queries/useStatisticsTopQueries";
import { toRankedData } from "@/lib/statsCharts";
import type { DateRange, ValuableItem } from "@/types/api";
import { formatAmount } from "@/utils/utils";

const toItemsData = (rows: ValuableItem[]) =>
  toRankedData(rows, {
    key: (row) => row.id,
    name: (row) => row.name,
    value: (row) => row.price,
  });

const ItemsSection = ({ range }: { range: DateRange }) => {
  const query = useStatisticsMostValuableItemsQuery(range);

  return (
    <RankedCard
      title="Najskuplji proizvodi"
      description="Prvih 10 po ceni; proizvod sa istim nazivom se računa jednom."
      query={query}
      toData={toItemsData}
      format={formatAmount}
      color="chart-1"
      className="lg:max-w-3xl"
    />
  );
};

export default ItemsSection;
