import { request } from "../api/http";
import type {
  CompanyStat,
  CompanyTypeStat,
  DateRange,
  StatPlots,
  StatsSummary,
  TimeSeriesPoint,
  TimeUnit,
  TopOrder,
  ValuableItem,
} from "../types/api";

/** Osnovna statistika perioda (početna strana, Statistika i PDF) u jednom zahtevu. */
export const getStatsSummary = (range: DateRange) =>
  request<StatsSummary>("/api/stats/summary/", { query: { ...range } });

/** Broj računa i potrošnja po satima, danima u nedelji ili mesecima. */
export const getTimeSeries = (unit: TimeUnit, range: DateRange) =>
  request<TimeSeriesPoint[]>("/api/stats/time-series/", {
    query: { ...range, unit },
  });

export const getTopCompanies = (
  order: TopOrder,
  range: DateRange,
  limit: number,
) =>
  request<CompanyStat[]>("/api/stats/companies/", {
    query: { ...range, order, limit },
  });

/** Tipovi preduzeća su lični; za ADMIN-a je lista prazna. */
export const getTopCompanyTypes = (
  order: TopOrder,
  range: DateRange,
  limit: number,
) =>
  request<CompanyTypeStat[]>("/api/stats/company-types/", {
    query: { ...range, order, limit },
  });

export const getMostValuableItems = (range: DateRange, limit: number) =>
  request<ValuableItem[]>("/api/stats/items/", {
    query: { ...range, limit },
  });

/** PNG grafikoni za PDF (crta ih BE). */
export const getStatPlots = (range: DateRange) =>
  request<StatPlots>("/api/stats/plots/", { query: { ...range } });
