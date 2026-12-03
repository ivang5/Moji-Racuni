import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { getStatsSummary } from "../../services/statsService";
import { statsKeys } from "../../services/queryKeys";
import type { DateRange } from "../../types/api";

type StatsSummaryQueryOptions = {
  enabled?: boolean;
  /** Pri promeni perioda zadržava prethodne podatke dok stižu novi (bez skeleton-a). */
  keepPrevious?: boolean;
};

/** Osnovna statistika perioda (početna strana, stranica Statistika i PDF). */
const useStatsSummaryQuery = (
  range: DateRange,
  { enabled = true, keepPrevious = false }: StatsSummaryQueryOptions = {},
) =>
  useQuery({
    queryKey: statsKeys.summary(range),
    queryFn: () => getStatsSummary(range),
    enabled,
    placeholderData: keepPrevious ? keepPreviousData : undefined,
  });

export default useStatsSummaryQuery;
