import dayjs from "dayjs";
import type { DateRange } from "@/types/api";
import { dateBEFormatter, dateFormatter, getAllTime } from "@/utils/utils";

/** Period u kalendarskim danima, obe granice uključene; granica koja nedostaje nije ograničena. */
export type DateRangeValue = { from?: Date; to?: Date };

export type DateRangePreset = {
  id: "thisMonth" | "lastMonth" | "thisYear" | "lastYear" | "all";
  label: string;
  getRange: (today?: Date) => DateRangeValue;
};

/** Ceo mesec/godina pomeren za `offset` od tekućeg (0 = tekući, -1 = prethodni). */
const period =
  (unit: "month" | "year", offset: number) =>
  (today = new Date()): DateRangeValue => {
    const start = dayjs(today).startOf(unit).add(offset, unit);
    return {
      from: start.toDate(),
      to: start.endOf(unit).startOf("day").toDate(),
    };
  };

export const DATE_RANGE_PRESETS: readonly DateRangePreset[] = [
  { id: "thisMonth", label: "Ovaj mesec", getRange: period("month", 0) },
  { id: "lastMonth", label: "Prošli mesec", getRange: period("month", -1) },
  { id: "thisYear", label: "Ova godina", getRange: period("year", 0) },
  { id: "lastYear", label: "Prošla godina", getRange: period("year", -1) },
  { id: "all", label: "Sve", getRange: () => ({}) },
];

/** Period predefinisanog perioda (npr. podrazumevani period filtera). */
export const getPresetRange = (id: DateRangePreset["id"], today?: Date) =>
  DATE_RANGE_PRESETS.find((preset) => preset.id === id)?.getRange(today) ?? {};

const isSameDay = (a?: Date, b?: Date) =>
  a === undefined || b === undefined ? a === b : dayjs(a).isSame(b, "day");

export const isSameDateRange = (a: DateRangeValue, b: DateRangeValue) =>
  isSameDay(a.from, b.from) && isSameDay(a.to, b.to);

/** Predefinisani period kome izabrani period odgovara (za oznaku i istaknuto dugme). */
export const findDateRangePreset = (
  value: DateRangeValue,
  presets: readonly DateRangePreset[] = DATE_RANGE_PRESETS,
  today?: Date,
) => presets.find((preset) => isSameDateRange(preset.getRange(today), value));

/** Tekst izabranog perioda: naziv predefinisanog perioda ili datumi (DD/MM/YYYY). */
export const formatDateRange = (
  value: DateRangeValue,
  presets?: readonly DateRangePreset[],
  today?: Date,
) => {
  const preset = findDateRangePreset(value, presets, today);
  if (preset) {
    return preset.label;
  }
  const { from, to } = value;
  if (from && to) {
    return isSameDay(from, to)
      ? dateFormatter(from)
      : `${dateFormatter(from)} – ${dateFormatter(to)}`;
  }
  if (from) {
    return `Od ${dateFormatter(from)}`;
  }
  return to ? `Do ${dateFormatter(to)}` : "Sve";
};

/** Meseci koje kalendar nudi (padajući meni meseca i godine): isti raspon kao period "Sve". */
export const getCalendarBounds = () => ({
  startMonth: dayjs().startOf("month").subtract(10, "year").toDate(),
  endMonth: dayjs().endOf("year").toDate(),
});

/**
 * Parametri `dateFrom`/`dateTo` za API. BE ne uključuje `dateTo` (lokalna ponoć), pa se šalje dan
 * posle poslednjeg dana perioda. Granica koja nedostaje je granica perioda "Sve" (`getAllTime`).
 */
export const toApiDateRange = (value: DateRangeValue): DateRange => {
  const allTime = getAllTime();
  return {
    dateFrom: value.from ? dateBEFormatter(value.from) : allTime.dateFrom,
    dateTo: value.to
      ? dateBEFormatter(dayjs(value.to).add(1, "day").toDate())
      : allTime.dateTo,
  };
};

/** Kalendarski dan GGGG-MM-DD kao datum (lokalna ponoć). */
export const parseIsoDate = (value: string) => dayjs(value).toDate();

/** Period iz kalendarskih dana GGGG-MM-DD (npr. iz URL-a); granica koja nije zadata ostaje otvorena. */
export const fromIsoDates = (from?: string, to?: string): DateRangeValue => ({
  from: from ? parseIsoDate(from) : undefined,
  to: to ? parseIsoDate(to) : undefined,
});

/** Period kao kalendarski dani GGGG-MM-DD (obrnuto od `fromIsoDates`). */
export const toIsoDates = (value: DateRangeValue) => ({
  from: value.from ? dateBEFormatter(value.from) : undefined,
  to: value.to ? dateBEFormatter(value.to) : undefined,
});

/**
 * Opcione granice perioda liste za API: `dateTo` je dan posle poslednjeg dana perioda (kao u
 * `toApiDateRange`), a granica koja nije zadata se ne šalje.
 */
export const toApiDateBounds = (from?: string, to?: string) => ({
  dateFrom: from,
  dateTo: to ? dayjs(to).add(1, "day").format("YYYY-MM-DD") : undefined,
});
