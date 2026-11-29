import { useQuery } from "@tanstack/react-query";
import {
  getMostValuableItems,
  getTopCompanies,
  getTopCompanyTypes,
  type TopOrder,
} from "../../services/statsService";
import { statsKeys } from "../../services/queryKeys";
import type { DateRange } from "../../types/api";

// Grafikoni prikazuju prvih 10
const LIMIT = 10;

export const useStatisticsTopCompaniesQuery = (
  order: TopOrder,
  range: DateRange,
) =>
  useQuery({
    queryKey: statsKeys.topCompanies(order, range, LIMIT),
    queryFn: () => getTopCompanies(order, range, LIMIT),
  });

// Tipovi preduzeća su lični; za ADMIN-a se upit ne šalje (enabled = false)
export const useStatisticsTopCompanyTypesQuery = (
  order: TopOrder,
  range: DateRange,
  enabled: boolean,
) =>
  useQuery({
    queryKey: statsKeys.topCompanyTypes(order, range, LIMIT),
    queryFn: () => getTopCompanyTypes(order, range, LIMIT),
    enabled,
  });

export const useStatisticsMostValuableItemsQuery = (range: DateRange) =>
  useQuery({
    queryKey: statsKeys.mostValuableItems(range, LIMIT),
    queryFn: () => getMostValuableItems(range, LIMIT),
  });
