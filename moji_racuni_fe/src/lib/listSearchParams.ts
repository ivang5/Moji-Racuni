import dayjs from "dayjs";
import { z } from "zod";

/*
 * Stanje liste (pretraga, filteri, sortiranje, strana) u query parametrima URL-a.
 *
 * Svaka lista opisuje svoje parametre zod šemom (`z.object`) sastavljenom od šema ispod. Neispravna
 * vrednost u URL-u (ručno izmenjen ili zastareo link) ne obara stranicu: filter se ignoriše, a
 * sortiranje dobija podrazumevanu vrednost. Podrazumevane vrednosti se ne upisuju u URL.
 */

/** Strana liste; izostavlja se kada je 1. */
export const PAGE_PARAM = "strana";

/** Najviše znakova pretrage (isto ograničenje ima API). */
export const MAX_SEARCH_LENGTH = 100;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const AMOUNT = /^\d{1,9}(\.\d{1,2})?$/;

/** Vrednost parametra u URL-u (posle parsiranja šemom). */
export type ListParamValue = string | number | undefined;
export type ListParams = Record<string, ListParamValue>;

/** Tekst pretrage bez razmaka na krajevima; prazan tekst = bez pretrage. */
export const searchParam = z
  .string()
  .trim()
  .max(MAX_SEARCH_LENGTH)
  .transform((value) => value || undefined)
  .optional()
  .catch(undefined);

/** Datum GGGG-MM-DD (kalendarski dan). */
export const dateParam = z
  .string()
  .regex(ISO_DATE)
  // Nepostojeći dan (npr. 2026-02-30) dayjs prenosi u sledeći mesec, pa se ne poklapa sa unetim
  .refine((value) => dayjs(value).format("YYYY-MM-DD") === value)
  .optional()
  .catch(undefined);

/** Iznos u dinarima (najviše dve decimale), veći ili jednak 0. */
export const amountParam = z
  .string()
  .regex(AMOUNT)
  .transform(Number)
  .optional()
  .catch(undefined);

/** Jedna od dozvoljenih vrednosti filtera. */
export const choiceParam = <const T extends readonly [string, ...string[]]>(
  values: T,
) => z.enum(values).optional().catch(undefined);

/** Sortiranje: jedna od dozvoljenih vrednosti, inače podrazumevana. */
export const sortParam = <const T extends readonly [string, ...string[]]>(
  values: T,
  fallback: T[number],
) => z.enum(values).catch(fallback);

/** Šema parametara jedne liste: izlaz je ravan objekat tekstova/brojeva. */
export type ListParamsSchema<T extends ListParams = ListParams> = z.ZodType<T>;

/** Opseg (od, do) u kome je "od" posle "do" ne ograničava ništa: obe granice se odbacuju. */
export const dropInvertedRange = <T extends ListParams>(
  params: T,
  fromKey: keyof T,
  toKey: keyof T,
): T => {
  const from = params[fromKey];
  const to = params[toKey];
  if (from === undefined || to === undefined) {
    return params;
  }
  const inverted =
    typeof from === "number" && typeof to === "number"
      ? from > to
      : String(from) > String(to);
  return inverted
    ? { ...params, [fromKey]: undefined, [toKey]: undefined }
    : params;
};

/** Opcija sortiranja ili filtera: vrednost u URL-u, tekst u UI-ju i vrednost za API. */
export type ListOption<Api extends string = string> = {
  value: string;
  label: string;
  api: Api;
};

/** Vrednosti opcija (za `sortParam`/`choiceParam`). */
export const optionValues = <const T extends readonly ListOption[]>(
  options: T,
) =>
  options.map((option) => option.value) as [
    T[number]["value"],
    ...T[number]["value"][],
  ];

export const findOption = <T extends readonly ListOption[]>(
  options: T,
  value: string | undefined,
): T[number] | undefined => options.find((option) => option.value === value);

/** Strana iz URL-a: ceo broj od 1 naviše, inače 1. */
export const parsePage = (value: string | null): number =>
  value !== null && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1;

/** Parametri liste iz URL-a (nepoznati parametri se ignorišu). */
export const parseListParams = <T extends ListParams>(
  schema: ListParamsSchema<T>,
  searchParams: URLSearchParams,
): T => schema.parse(Object.fromEntries(searchParams));

/**
 * Query string liste: vrednosti različite od podrazumevanih, redom kojim ih šema navodi, pa strana
 * (ako nije prva).
 */
export const serializeListParams = <T extends ListParams>(
  params: T,
  defaults: T,
  page = 1,
): URLSearchParams => {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "" && value !== defaults[key]) {
      searchParams.set(key, String(value));
    }
  }
  if (page > 1) {
    searchParams.set(PAGE_PARAM, String(page));
  }
  return searchParams;
};
