import dayjs from "dayjs";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";
import type { DateRange } from "../types/api";
import type { TimeSpan } from "../types/ui";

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

const countFormat = new Intl.NumberFormat("sr-Latn-RS", {
  maximumFractionDigits: 0,
});

/** Broj sa razdvajanjem hiljada, npr. 1234 -> "1.234". */
export const formatCount = (value: number) => countFormat.format(value);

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

/**
 * Kraća lista za uske ekrane (najviše 5 mesta): prva, aktivna i poslednja strana, a blizu
 * početka ili kraja prve, odnosno poslednje tri. 0, -1 i -2 su mesta za "...".
 */
export const getCompactPageNumberList = (
  pageCount: number,
  activePage: number,
) => {
  if (pageCount <= 5) {
    return Array.from({ length: pageCount }, (_, i) => i + 1);
  }
  if (activePage <= 3) {
    return [1, 2, 3, 0, pageCount];
  }
  if (activePage >= pageCount - 2) {
    return [1, -1, pageCount - 2, pageCount - 1, pageCount];
  }
  return [1, -1, activePage, -2, pageCount];
};
