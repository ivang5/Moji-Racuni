import type {
  CompanyFilterParams,
  DateRange,
  ReceiptFilterParams,
  ReportFilterParams,
  TimeUnit,
  TopOrder,
  UserFilterParams,
} from "../types/api";

// Ključevi ne sadrže korisnika: keš se briše pri svakoj promeni prijavljenog korisnika (tokenStore)

export const receiptKeys = {
  all: ["receipts"] as const,
  lists: () => [...receiptKeys.all, "list"] as const,
  list: (params: ReceiptFilterParams) =>
    [...receiptKeys.lists(), params] as const,
  details: () => [...receiptKeys.all, "detail"] as const,
  detail: (id: number | null) => [...receiptKeys.details(), id] as const,
  last: () => [...receiptKeys.all, "last"] as const,
};

export const reportKeys = {
  all: ["reports"] as const,
  lists: () => [...reportKeys.all, "list"] as const,
  list: (params: ReportFilterParams) =>
    [...reportKeys.lists(), params] as const,
  // Pod lists(): osvežava ga svaka izmena koja osvežava liste (viđeno, odgovor, brisanje, nova prijava)
  unseenCount: () => [...reportKeys.lists(), "unseen-count"] as const,
  details: () => [...reportKeys.all, "detail"] as const,
  detail: (id: number | null) => [...reportKeys.details(), id] as const,
  last: () => [...reportKeys.all, "last"] as const,
};

export const companyKeys = {
  all: ["companies"] as const,
  lists: () => [...companyKeys.all, "list"] as const,
  list: (params: CompanyFilterParams) =>
    [...companyKeys.lists(), params] as const,
  details: () => [...companyKeys.all, "detail"] as const,
  detail: (tin: number | null) => [...companyKeys.details(), tin] as const,
  types: () => [...companyKeys.all, "types"] as const,
};

export const userKeys = {
  all: ["users"] as const,
  lists: () => [...userKeys.all, "list"] as const,
  list: (params: UserFilterParams) => [...userKeys.lists(), params] as const,
  details: () => [...userKeys.all, "detail"] as const,
  detail: (id: number | null) => [...userKeys.details(), id] as const,
};

export const statsKeys = {
  all: ["stats"] as const,
  summary: (range: DateRange) => [...statsKeys.all, "summary", range] as const,
  plots: (range: DateRange) => [...statsKeys.all, "plots", range] as const,
  timeSeries: (unit: TimeUnit, range: DateRange) =>
    [...statsKeys.all, "time-series", unit, range] as const,
  topCompanies: (order: TopOrder, range: DateRange, limit: number) =>
    [...statsKeys.all, "top-companies", order, range, limit] as const,
  topCompanyTypes: (order: TopOrder, range: DateRange, limit: number) =>
    [...statsKeys.all, "top-company-types", order, range, limit] as const,
  mostValuableItems: (range: DateRange, limit: number) =>
    [...statsKeys.all, "most-valuable-items", range, limit] as const,
};
