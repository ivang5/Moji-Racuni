export type TimeSpan = "month" | "year" | "all";

export type PercentageChanges = {
  totalSpent: number | null;
  unitCount: number | null;
  mostVisitedCompanyReceiptCount: number | null;
  mostVisitedCompanyPriceSum: number | null;
  mostValuableItemPrice: number | null;
};

export type ChartBarPoint = {
  [key: string]: string | number;
};

export type ChartPiePoint = {
  id: string;
  value: number;
};
