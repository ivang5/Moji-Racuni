import { useQuery } from "@tanstack/react-query";
import { getStatsSummary } from "../../services/statsService";
import { statsKeys } from "../../services/queryKeys";
import type { DateRange } from "../../types/api";

/** Osnovna statistika perioda (početna strana, stranica Statistika i PDF). */
const useStatsSummaryQuery = (range: DateRange, enabled = true) =>
  useQuery({
    queryKey: statsKeys.summary(range),
    queryFn: () => getStatsSummary(range),
    enabled,
  });

export default useStatsSummaryQuery;
