import { useQuery } from "@tanstack/react-query";
import { getTimeSeries } from "../../services/statsService";
import { statsKeys } from "../../services/queryKeys";
import type { DateRange, TimeUnit } from "../../types/api";

/** Broj računa i potrošnja po kantama (jedan zahtev za oba grafikona iste jedinice). */
const useStatisticsTimeSeriesQuery = (unit: TimeUnit, range: DateRange) =>
  useQuery({
    queryKey: statsKeys.timeSeries(unit, range),
    queryFn: () => getTimeSeries(unit, range),
  });

export default useStatisticsTimeSeriesQuery;
