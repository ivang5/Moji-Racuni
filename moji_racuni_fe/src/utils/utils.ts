import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import type {
  DateRange,
  TimeSeriesPoint,
  TimeSeriesValue,
  TimeUnit,
} from "../types/api";
import type { ChartBarPoint, ChartPiePoint, TimeSpan } from "../types/ui";

dayjs.extend(utc);
dayjs.extend(timezone);

// --- Datumi ---

/** Vremena sa API-ja (račun, prijava, registracija) se prikazuju po vremenu u Srbiji, kao na računu. */
export const APP_TIME_ZONE = "Europe/Belgrade";

/** Datum izabran na FE-u (npr. u kalendaru), DD/MM/YYYY. */
export const dateFormatter = (date: Date | string) =>
  dayjs(date).format("DD/MM/YYYY");

export const dateBEFormatter = (date: Date | string) =>
  dayjs(date).format("YYYY-MM-DD");

/** Datum i vreme sa API-ja (ISO 8601 sa pomakom), npr. "07/03/2026 - 14:05:09". */
export const dateTimeFormatter = (date: string) =>
  dayjs(date).tz(APP_TIME_ZONE).format("DD/MM/YYYY - HH:mm:ss");

/** Datum sa API-ja (ISO 8601 sa pomakom), DD/MM/YYYY po vremenu u Srbiji. */
export const apiDateFormatter = (date: string) =>
  dayjs(date).tz(APP_TIME_ZONE).format("DD/MM/YYYY");

export const getTomorrow = () => dayjs().add(1, "day").toDate();

export const getTenYearsAgo = () =>
  dayjs().subtract(10, "year").startOf("day").toDate();

const toRange = (from: Date, to: Date): DateRange => ({
  dateFrom: dateBEFormatter(from),
  dateTo: dateBEFormatter(to),
});

/** Mesec pomeren za `offset` od tekućeg (0 = tekući, -1 = prošli): od 1. u mesecu do 1. u sledećem. */
const getMonth = (offset: number) => {
  const start = dayjs().startOf("month").add(offset, "month");
  return toRange(start.toDate(), start.add(1, "month").toDate());
};

const getYear = (offset: number) => {
  const start = dayjs().startOf("year").add(offset, "year");
  return toRange(start.toDate(), start.add(1, "year").toDate());
};

export const getThisMonth = () => getMonth(0);
export const getLastMonth = () => getMonth(-1);
export const getThisYear = () => getYear(0);
export const getLastYear = () => getYear(-1);

/** Poslednjih 10 godina, do kraja tekuće godine. */
export const getAllTime = () =>
  toRange(
    dayjs().startOf("month").subtract(10, "year").toDate(),
    dayjs().startOf("year").add(1, "year").toDate(),
  );

/** Period statistike na početnoj strani; `previous` je period pre njega (za procentualnu promenu). */
export const getTimeSpanRange = (
  timeSpan: TimeSpan,
  previous = false,
): DateRange => {
  if (timeSpan === "month") {
    return previous ? getLastMonth() : getThisMonth();
  }
  if (timeSpan === "year") {
    return previous ? getLastYear() : getThisYear();
  }
  return getAllTime();
};

// --- Brojevi i tekst ---

/** Procentualna promena sa dve decimale (npr. "-12.50") ili null kada stara vrednost nije poznata ili je 0. */
export const getPercentageChange = (
  oldNum: number | null | undefined,
  newNum: number | null | undefined,
) => {
  if (!oldNum || newNum === null || newNum === undefined) {
    return null;
  }

  return (((newNum - oldNum) / oldNum) * 100).toFixed(2);
};

const priceFormat = new Intl.NumberFormat("sr-Latn-RS", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "negative",
});

/** Iznos sa razdvajanjem hiljada i dve decimale, npr. 1234.5 -> "1.234,50". */
export const formatPrice = (value: number | string) =>
  priceFormat.format(Number(value));

/** Iznos u dinarima, npr. 1234.5 -> "1.234,50 RSD". */
export const formatAmount = (value: number | string) =>
  `${formatPrice(value)} RSD`;

const quantityFormat = new Intl.NumberFormat("sr-Latn-RS", {
  maximumFractionDigits: 3,
});

/**
 * Količina stavke sa jedinicom mere, npr. "2 kom", "0,452 kg". Komadi su ceo broj, a mere (kg, l...)
 * imaju najviše tri decimale, kao u bazi.
 */
export const formatQuantity = (quantity: number, measurementUnit: string) => {
  const value =
    measurementUnit === "KOM" ? Math.round(quantity) : Number(quantity);
  return `${quantityFormat.format(value)} ${measurementUnit.toLowerCase()}`;
};

const amountFormat = new Intl.NumberFormat("sr-Latn-RS", {
  maximumFractionDigits: 2,
});

/** Opseg iznosa u dinarima, npr. "500 – 2.000 RSD", "od 500 RSD", "do 1.500,50 RSD". */
export const formatPriceRange = (from?: number, to?: number) => {
  if (from !== undefined && to !== undefined) {
    return `${amountFormat.format(from)} – ${amountFormat.format(to)} RSD`;
  }
  if (from !== undefined) {
    return `od ${amountFormat.format(from)} RSD`;
  }
  return to !== undefined ? `do ${amountFormat.format(to)} RSD` : "";
};

export const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

const SHORT_SUFFIXES = [
  { divisor: 1_000_000, suffix: "M" },
  { divisor: 1_000, suffix: "k" },
];

/** Skraćena vrednost na osi grafikona: hiljade i milioni bez decimala (25400 -> "25k"). */
export const formatChartVal = (value: number): string | number => {
  const rounded = Math.round(value);
  if (rounded >= 1_000_000_000) {
    return value;
  }

  const short = SHORT_SUFFIXES.find(({ divisor }) => rounded >= divisor);
  return short
    ? `${Math.floor(rounded / short.divisor)}${short.suffix}`
    : value;
};

// --- Podaci za grafikone ---

const WEEKDAYS = ["Pon", "Uto", "Sre", "Čet", "Pet", "Sub", "Ned"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Maj",
  "Jun",
  "Jul",
  "Avg",
  "Sep",
  "Okt",
  "Nov",
  "Dec",
];

/** Ključ oznake (ose) u podacima grafikona vremenske serije. */
const TIME_SERIES_INDEX: Record<TimeUnit, string> = {
  hours: "hour",
  weekdays: "dayofweek",
  months: "month",
};

const timeLabel = (unit: TimeUnit, { bucket }: TimeSeriesPoint) => {
  if (unit === "hours") {
    return `${String(bucket).padStart(2, "0")}:00`;
  }
  // ISO dan u nedelji (1 = ponedeljak) i mesec (1 = januar)
  if (unit === "weekdays") {
    return WEEKDAYS[bucket - 1] ?? "";
  }
  return MONTHS[bucket - 1] ?? "";
};

/** Vremenska serija za bar grafikon, npr. [{ hour: "09:00", count: 2 }]; prazna ako su sve vrednosti 0. */
export const toTimeSeriesChartData = (
  points: TimeSeriesPoint[],
  unit: TimeUnit,
  value: TimeSeriesValue,
): ChartBarPoint[] => {
  if (points.every((point) => !point[value])) {
    return [];
  }

  return points.map((point) => ({
    [TIME_SERIES_INDEX[unit]]: timeLabel(unit, point),
    [value]: point[value],
  }));
};

/**
 * Pie grafikon prvih N uz "Ostalo" (ukupno minus prikazani). Prazan niz kada nema podataka.
 */
export const toPieChartData = <T>(
  rows: T[],
  label: (row: T) => string,
  value: (row: T) => number,
  total: number,
): ChartPiePoint[] => {
  if (rows.length === 0) {
    return [];
  }

  const points = rows.map((row) => ({ id: label(row), value: value(row) }));
  const shown = points.reduce((sum, point) => sum + point.value, 0);
  return [...points, { id: "Ostalo", value: total - shown }];
};

// --- Paginacija ---

/** Brojevi strana za paginator; 0, -1 i -2 su mesta za "...". */
export const getPageNumberList = (pageCount: number, activePage: number) => {
  if (pageCount < 9) {
    return Array.from({ length: pageCount }, (_, i) => i + 1);
  }

  if (activePage < 5) {
    return [1, 2, 3, 4, 5, 6, 0, pageCount];
  }

  if (activePage < pageCount - 4) {
    return [
      1,
      -1,
      activePage - 1,
      activePage,
      activePage + 1,
      activePage + 2,
      -2,
      pageCount,
    ];
  }

  // Kraj liste: poslednjih 6 strana
  return [1, -1, ...Array.from({ length: 6 }, (_, i) => pageCount - 5 + i)];
};
