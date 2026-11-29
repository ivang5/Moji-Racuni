import { useQuery } from "@tanstack/react-query";
import { getTimeSeries } from "../../services/statsService";
import { statsKeys } from "../../services/queryKeys";
import type { DateRange, TimeSeriesValue, TimeUnit } from "../../types/api";

const useStatisticsTimeSeriesQuery = (
  unit: TimeUnit,
  value: TimeSeriesValue,
  range: DateRange,
) =>
  useQuery({
    queryKey: statsKeys.timeSeries(unit, value, range),
    queryFn: () => getTimeSeries(unit, value, range),
  });

export default useStatisticsTimeSeriesQuery;
