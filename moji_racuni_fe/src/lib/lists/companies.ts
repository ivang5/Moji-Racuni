import { z } from "zod";
import {
  findOption,
  optionValues,
  searchParam,
  sortParam,
  type ListOption,
  type ListParamsSchema,
} from "@/lib/listSearchParams";
import type { CompanyFilterParams } from "@/types/api";

type ApiSort = NonNullable<CompanyFilterParams["sort"]>;

const ALL_SORT_OPTIONS = [
  { value: "naziv", label: "Naziv A–Ž", api: "name" },
  { value: "-naziv", label: "Naziv Ž–A", api: "-name" },
  { value: "pib", label: "PIB", api: "tin" },
  { value: "-posete", label: "Najviše poseta", api: "-visits" },
  { value: "tip", label: "Tip A–Ž", api: "type" },
] as const satisfies readonly ListOption<ApiSort>[];

/** Tipovi preduzeća su lični: ADMIN ih nema, pa nema ni filtera i sortiranja po tipu. */
const ADMIN_SORT_OPTIONS = ALL_SORT_OPTIONS.filter(
  (option) => option.value !== "tip",
);

/** Vrednost filtera `tip` za preduzeća kojima korisnik nije dodelio tip. */
export const NO_TYPE = "bez";

const typeParam = z
  .string()
  .regex(/^(bez|[1-9]\d{0,9})$/)
  .optional()
  .catch(undefined);

/** /preduzeca?q=&tip=<id|bez>&sort=&strana= */
const companyListSchema = z.object({
  q: searchParam,
  tip: typeParam,
  sort: sortParam(optionValues(ALL_SORT_OPTIONS), "naziv"),
});

export type CompanyListParams = z.output<typeof companyListSchema>;

const adminCompanyListSchema: ListParamsSchema<CompanyListParams> = z.object({
  q: searchParam,
  sort: sortParam(optionValues(ADMIN_SORT_OPTIONS), "naziv"),
});

export const getCompanyListConfig = (isAdmin: boolean) =>
  isAdmin
    ? { schema: adminCompanyListSchema, sortOptions: ADMIN_SORT_OPTIONS }
    : {
        schema: companyListSchema as ListParamsSchema<CompanyListParams>,
        sortOptions: ALL_SORT_OPTIONS,
      };

export const toCompanyApiParams = (
  params: CompanyListParams,
  page: number,
): CompanyFilterParams => ({
  q: params.q,
  type: params.tip === NO_TYPE ? "none" : params.tip,
  sort: findOption(ALL_SORT_OPTIONS, params.sort)?.api,
  page,
});
