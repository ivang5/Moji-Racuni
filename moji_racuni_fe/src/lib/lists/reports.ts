import { z } from "zod";
import { toApiDateBounds } from "@/lib/dateRanges";
import {
  choiceParam,
  dateParam,
  dropInvertedRange,
  findOption,
  optionValues,
  searchParam,
  sortParam,
  type ListOption,
} from "@/lib/listSearchParams";
import type { ReportFilterParams } from "@/types/api";

type ApiSort = NonNullable<ReportFilterParams["sort"]>;
type ApiStatus = NonNullable<ReportFilterParams["status"]>;

export const REPORT_SORT_OPTIONS = [
  { value: "-datum", label: "Najnovije", api: "-date" },
  { value: "datum", label: "Najstarije", api: "date" },
  { value: "status", label: "Otvorene prvo", api: "closed" },
  { value: "-status", label: "Zatvorene prvo", api: "-closed" },
] as const satisfies readonly ListOption<ApiSort>[];

export const REPORT_STATUS_OPTIONS = [
  { value: "otvorene", label: "Otvorene", api: "open" },
  { value: "zatvorene", label: "Zatvorene", api: "closed" },
  // Zatvorena prijava čiji odgovor korisnik još nije video (ima smisla samo za REGULAR)
  { value: "nevidjen", label: "Neviđen odgovor", api: "unseen" },
] as const satisfies readonly ListOption<ApiStatus>[];

/** /prijave?q=&od=&do=&status=&sort=&strana= ("do" je poslednji uključeni dan) */
export const reportListSchema = z
  .object({
    q: searchParam,
    od: dateParam,
    do: dateParam,
    status: choiceParam(optionValues(REPORT_STATUS_OPTIONS)),
    sort: sortParam(optionValues(REPORT_SORT_OPTIONS), "-datum"),
  })
  .transform((params) => dropInvertedRange(params, "od", "do"));

export type ReportListParams = z.output<typeof reportListSchema>;

export const toReportApiParams = (
  params: ReportListParams,
  page: number,
): ReportFilterParams => ({
  q: params.q,
  ...toApiDateBounds(params.od, params.do),
  status: findOption(REPORT_STATUS_OPTIONS, params.status)?.api,
  sort: findOption(REPORT_SORT_OPTIONS, params.sort)?.api,
  page,
});
