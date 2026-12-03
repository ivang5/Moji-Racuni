import type { TimeSeriesPoint, TimeSeriesValue, TimeUnit } from "@/types/api";

// --- Brojevi na grafikonima ---

const compactPartFormat = new Intl.NumberFormat("sr-Latn-RS", {
  maximumFractionDigits: 1,
});

const COMPACT_UNITS = [
  { divisor: 1, suffix: "" },
  { divisor: 1_000, suffix: "k" },
  { divisor: 1_000_000, suffix: "M" },
  { divisor: 1_000_000_000, suffix: " mlrd" },
];

/**
 * Kratak zapis broja na osi grafikona: do 999 ceo broj, zatim hiljade i milioni sa najviše jednom
 * decimalom (950 -> "950", 1500 -> "1,5k", 25400 -> "25,4k", 2500000 -> "2,5M").
 */
export const formatCompactNumber = (value: number): string => {
  const sign = value < 0 ? "-" : "";
  const absolute = Math.abs(value);
  const last = COMPACT_UNITS.length - 1;
  for (const [index, { divisor, suffix }] of COMPACT_UNITS.entries()) {
    const scaled =
      divisor === 1
        ? Math.round(absolute)
        : Math.round((absolute / divisor) * 10) / 10;
    // Veća jedinica tek kada bi zaokružena vrednost bila 1000 ili više (999.960 -> "1M", ne "1.000k")
    if (scaled < 1_000 || index === last) {
      return `${sign}${compactPartFormat.format(scaled)}${suffix}`;
    }
  }
  return String(value);
};

/** Koraci ose u okviru dve dekade: 1, 2, 2,5 i 5 × 10ⁿ. */
const NICE_STEPS = [1, 2, 2.5, 5, 10, 20, 25, 50];

/**
 * Podela ose od 0 do prve okrugle vrednosti iznad `max`, u najviše `maxIntervals` jednakih koraka
 * (1, 2, 2,5 ili 5 × 10ⁿ), npr. 21.500 -> 0, 5k ... 25k. Za cele brojeve (broj računa) korak je ceo.
 */
export const getNiceTicks = (
  max: number,
  { maxIntervals = 5, integer = false } = {},
): number[] => {
  if (!(max > 0)) {
    return [0, 1];
  }
  const magnitude = 10 ** Math.floor(Math.log10(max / maxIntervals));
  for (const multiple of NICE_STEPS) {
    const step = Number((multiple * magnitude).toPrecision(12));
    if (integer && !Number.isInteger(step)) {
      continue;
    }
    // Mala tolerancija: 0,3 / 0,1 je u pokretnom zarezu nešto više od 3
    const intervals = Math.ceil(max / step - 1e-9);
    if (intervals <= maxIntervals) {
      return Array.from({ length: intervals + 1 }, (_, index) =>
        Number((index * step).toPrecision(12)),
      );
    }
  }
  return [0, max];
};

const shareFormat = new Intl.NumberFormat("sr-Latn-RS", {
  style: "percent",
  maximumFractionDigits: 1,
});

/** Udeo u ukupnom kao procenat, npr. 0.316 -> "31,6%". */
export const formatShare = (share: number) => shareFormat.format(share);

// --- Vremenske serije (po satima, danima u nedelji, mesecima) ---

const WEEKDAYS = [
  "Ponedeljak",
  "Utorak",
  "Sreda",
  "Četvrtak",
  "Petak",
  "Subota",
  "Nedelja",
];
const MONTHS = [
  "Januar",
  "Februar",
  "Mart",
  "April",
  "Maj",
  "Jun",
  "Jul",
  "Avgust",
  "Septembar",
  "Oktobar",
  "Novembar",
  "Decembar",
];

const hour = (value: number) => String(value).padStart(2, "0");

/**
 * Oznaka kante na osi (kratka) i u opisu i tabeli (puna). Sat 9 je "09" i "09:00–09:59", dan u
 * nedelji je ISO (1 = ponedeljak), mesec 1 = januar.
 */
export const timeBucketLabels = (
  unit: TimeUnit,
  bucket: number,
): { label: string; fullLabel: string } => {
  if (unit === "hours") {
    return {
      label: hour(bucket),
      fullLabel: `${hour(bucket)}:00–${hour(bucket)}:59`,
    };
  }
  const fullLabel =
    (unit === "weekdays" ? WEEKDAYS : MONTHS)[bucket - 1] ?? String(bucket);
  return { label: fullLabel.slice(0, 3), fullLabel };
};

export type TimeSeriesDatum = {
  bucket: number;
  label: string;
  fullLabel: string;
  count: number;
  spent: number;
};

/** Kante vremenske serije sa oznakama, redom kojim ih vraća API (sati: 01 ... 23, 00). */
export const toTimeSeriesData = (
  points: TimeSeriesPoint[],
  unit: TimeUnit,
): TimeSeriesDatum[] =>
  points.map(({ bucket, count, spent }) => ({
    bucket,
    ...timeBucketLabels(unit, bucket),
    count,
    spent,
  }));

/** Da li serija ima bar jednu vrednost različitu od 0 (inače nema šta da se nacrta). */
export const hasTimeSeriesValues = (
  data: TimeSeriesDatum[],
  value: TimeSeriesValue,
) => data.some((datum) => datum[value] !== 0);

// --- Rang liste (preduzeća, tipovi, proizvodi) ---

export type RankedDatum = {
  key: string;
  name: string;
  value: number;
  /** Udeo u ukupnom (0–1); null kada ukupno nije poznato ili je 0. */
  share: number | null;
};

export type RankedData = {
  rows: RankedDatum[];
  /** Ostatak do ukupnog (npr. sva ostala preduzeća); null kada ga nema. */
  rest: { value: number; share: number | null } | null;
};

/** Iznosi u dinarima imaju dve decimale; zbir decimalnih brojeva se zaokružuje na pare. */
const roundToCents = (value: number) => Math.round(value * 100) / 100;

/**
 * Prvih N redova sa udelom u ukupnom i ostatkom do ukupnog (ukupno minus prikazani). Bez `total`
 * nema ni udela ni ostatka (npr. najskuplji proizvodi).
 */
export const toRankedData = <T>(
  rows: T[],
  {
    key,
    name,
    value,
    total,
  }: {
    key: (row: T) => string | number;
    name: (row: T) => string;
    value: (row: T) => number;
    total?: number | null;
  },
): RankedData => {
  const shareOf = (amount: number) => (total ? amount / total : null);
  const ranked = rows.map((row) => ({
    key: String(key(row)),
    name: name(row),
    value: value(row),
    share: shareOf(value(row)),
  }));

  if (!total) {
    return { rows: ranked, rest: null };
  }
  const shown = ranked.reduce((sum, row) => sum + row.value, 0);
  const rest = roundToCents(total - shown);
  return {
    rows: ranked,
    rest: rest > 0 ? { value: rest, share: shareOf(rest) } : null,
  };
};
