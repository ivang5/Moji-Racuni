import type { StatsSummary } from "@/types/api";
import type { TimeSpan } from "@/types/ui";

/**
 * Procentualna promena zaokružena na dve decimale (npr. -12.5) ili null kada stara vrednost nije
 * poznata ili je 0 (promena tada nema smisla).
 */
export const getPercentageChange = (
  oldValue: number | null | undefined,
  newValue: number | null | undefined,
): number | null => {
  if (!oldValue || newValue === null || newValue === undefined) {
    return null;
  }

  return Number((((newValue - oldValue) / oldValue) * 100).toFixed(2));
};

/** Promena vrednosti osnovne statistike u odnosu na prethodni period (u procentima). */
export type SummaryChanges = {
  totalSpent: number | null;
  receiptsCount: number | null;
  unitCount: number | null;
  topCompanyReceiptCount: number | null;
  topCompanyPriceSum: number | null;
  topItemPrice: number | null;
};

/**
 * Najposećenije preduzeće i najskuplja stavka se porede sa onima iz prethodnog perioda, čak i kada
 * to nisu isto preduzeće ili ista stavka.
 */
export const getSummaryChanges = (
  current: StatsSummary,
  previous: StatsSummary,
): SummaryChanges => ({
  totalSpent: getPercentageChange(previous.totalSpent, current.totalSpent),
  receiptsCount: getPercentageChange(
    previous.receiptsCount,
    current.receiptsCount,
  ),
  unitCount: getPercentageChange(previous.unitCount, current.unitCount),
  topCompanyReceiptCount: getPercentageChange(
    previous.topCompany?.receiptCount,
    current.topCompany?.receiptCount,
  ),
  topCompanyPriceSum: getPercentageChange(
    previous.topCompany?.priceSum,
    current.topCompany?.priceSum,
  ),
  topItemPrice: getPercentageChange(
    previous.topItem?.price,
    current.topItem?.price,
  ),
});

const percentFormat = new Intl.NumberFormat("sr-Latn-RS", {
  style: "percent",
  maximumFractionDigits: 2,
  signDisplay: "exceptZero",
});

/** Promena u procentima sa predznakom, npr. 12.5 -> "+12,5%", -66.67 -> "-66,67%". */
export const formatPercentChange = (value: number) =>
  percentFormat.format(value / 100);

/** Period sa kojim se poredi tekući ("u odnosu na prošli mesec"); za "Sve" poređenja nema. */
export const PREVIOUS_PERIOD_LABELS: Record<
  Exclude<TimeSpan, "all">,
  string
> = {
  month: "prošli mesec",
  year: "prošlu godinu",
};
