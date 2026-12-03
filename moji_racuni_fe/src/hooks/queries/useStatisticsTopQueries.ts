import {
  keepPreviousData,
  queryOptions,
  useQuery,
} from "@tanstack/react-query";
import {
  getMostValuableItems,
  getTopCompanies,
  getTopCompanyTypes,
} from "../../services/statsService";
import { statsKeys } from "../../services/queryKeys";
import type { DateRange, TopOrder } from "../../types/api";

// Rang liste prikazuju prvih 10
const LIMIT = 10;

/** Tipovi preduzeća sa najviše potrošnje ili računa (i za PDF, preko `fetchQuery`). */
export const topCompanyTypesQueryOptions = (
  order: TopOrder,
  range: DateRange,
) =>
  queryOptions({
    queryKey: statsKeys.topCompanyTypes(order, range, LIMIT),
    queryFn: () => getTopCompanyTypes(order, range, LIMIT),
  });

// Pri promeni perioda liste prikazuju prethodne podatke dok stižu novi

export const useStatisticsTopCompaniesQuery = (
  order: TopOrder,
  range: DateRange,
) =>
  useQuery({
    queryKey: statsKeys.topCompanies(order, range, LIMIT),
    queryFn: () => getTopCompanies(order, range, LIMIT),
    placeholderData: keepPreviousData,
  });

// Tipovi preduzeća su lični; za ADMIN-a se upit ne šalje (enabled = false)
export const useStatisticsTopCompanyTypesQuery = (
  order: TopOrder,
  range: DateRange,
  enabled: boolean,
) =>
  useQuery({
    ...topCompanyTypesQueryOptions(order, range),
    enabled,
    placeholderData: keepPreviousData,
  });

export const useStatisticsMostValuableItemsQuery = (range: DateRange) =>
  useQuery({
    queryKey: statsKeys.mostValuableItems(range, LIMIT),
    queryFn: () => getMostValuableItems(range, LIMIT),
    placeholderData: keepPreviousData,
  });
