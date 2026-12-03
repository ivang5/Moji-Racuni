import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getTimeSeries } from "../../services/statsService";
import { statsKeys } from "../../services/queryKeys";
import type { DateRange, TimeUnit } from "../../types/api";

/**
 * Broj računa i potrošnja po bucket-ima (jedan zahtev za oba grafikona iste jedinice). Pri promeni
 * perioda grafikon prikazuje prethodne podatke dok stižu novi.
 */
const useStatisticsTimeSeriesQuery = (unit: TimeUnit, range: DateRange) =>
  useQuery({
    queryKey: statsKeys.timeSeries(unit, range),
    queryFn: () => getTimeSeries(unit, range),
    placeholderData: keepPreviousData,
  });

export default useStatisticsTimeSeriesQuery;
