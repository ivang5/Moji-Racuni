export type TimeSpan = "month" | "year" | "all";

export type ChartBarPoint = {
  [key: string]: string | number;
};

export type ChartPiePoint = {
  id: string;
  value: number;
};
