import { request } from "../api/http";
import type {
  BaseStats,
  CompanyStat,
  CompanyTypeStat,
  DateRange,
  MostItemsStats,
  MostSpentInADayStats,
  StatPlots,
  TimeSeriesPoint,
  TimeSeriesValue,
  TimeUnit,
  TotalSpentStats,
  ValuableItem,
  VisitedCompaniesStats,
} from "../types/api";

export type TopOrder = "most-spent" | "most-visited";

export const getTotalSpent = (range: DateRange) =>
  request<TotalSpentStats>("/api/receipts/total-spent/", {
    query: { ...range },
  });

export const getMostSpentInADay = (range: DateRange) =>
  request<MostSpentInADayStats>("/api/receipts/most-spent-day/", {
    query: { ...range },
  });

/** Broj računa ili potrošnja po satima, danima u nedelji ili mesecima. */
export const getTimeSeries = (
  unit: TimeUnit,
  value: TimeSeriesValue,
  range: DateRange,
) =>
  request<TimeSeriesPoint[]>(`/api/receipts/${unit}-${value}/`, {
    query: { ...range },
  });

export const getVisitedCompanies = (range: DateRange) =>
  request<VisitedCompaniesStats>("/api/companies/visited/", {
    query: { ...range },
  });

export const getTopCompanies = (
  order: TopOrder,
  range: DateRange,
  limit: number,
) =>
  request<CompanyStat[]>(`/api/companies/${order}/`, {
    query: { ...range, limit },
  });

/** Tipovi preduzeća su lični; za ADMIN-a je lista prazna. */
export const getTopCompanyTypes = (
  order: TopOrder,
  range: DateRange,
  limit: number,
) =>
  request<CompanyTypeStat[]>(`/api/company/types/${order}/`, {
    query: { ...range, limit },
  });

export const getMostValuableItems = (range: DateRange, limit: number) =>
  request<ValuableItem[]>("/api/items/most-valuable/", {
    query: { ...range, limit },
  });

export const getMostItems = (range: DateRange) =>
  request<MostItemsStats>("/api/items/most-items/", { query: { ...range } });

/** PNG grafikoni za PDF (crta ih BE). */
export const getStatPlots = (range: DateRange, limit: number) =>
  request<StatPlots>("/api/receipts/plot/", { query: { ...range, limit } });

export const getBaseStats = async (
  range: DateRange,
  limit: number,
): Promise<BaseStats> => {
  const [
    totalSpent,
    visitedCompaniesInfo,
    mostVisitedCompaniesInfo,
    mostValuableItems,
    mostItems,
    mostSpentInADay,
  ] = await Promise.all([
    getTotalSpent(range),
    getVisitedCompanies(range),
    getTopCompanies("most-visited", range, limit),
    getMostValuableItems(range, limit),
    getMostItems(range),
    getMostSpentInADay(range),
  ]);

  return {
    totalSpent,
    visitedCompaniesInfo,
    mostVisitedCompaniesInfo,
    mostValuableItems,
    mostItems,
    mostSpentInADay,
  };
};
