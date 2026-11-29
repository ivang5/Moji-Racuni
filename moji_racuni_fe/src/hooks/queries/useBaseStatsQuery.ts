import { useQuery } from "@tanstack/react-query";
import { getBaseStats } from "../../services/statsService";
import { statsKeys } from "../../services/queryKeys";
import type { DateRange } from "../../types/api";

// Najposećenije preduzeće i najskuplja stavka: samo prvo mesto
const LIMIT = 1;

/** Osnovna statistika za period (početna strana, stranica Statistika i PDF). */
const useBaseStatsQuery = (range: DateRange, enabled = true) =>
  useQuery({
    queryKey: statsKeys.base(range, LIMIT),
    queryFn: () => getBaseStats(range, LIMIT),
    enabled,
  });

export default useBaseStatsQuery;
