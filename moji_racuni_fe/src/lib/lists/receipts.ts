import { z } from "zod";
import { toApiDateBounds } from "@/lib/dateRanges";
import {
  amountParam,
  dateParam,
  dropInvertedRange,
  findOption,
  optionValues,
  searchParam,
  sortParam,
  type ListOption,
} from "@/lib/listSearchParams";
import type { ReceiptFilterParams } from "@/types/api";

type ApiSort = NonNullable<ReceiptFilterParams["sort"]>;

export const RECEIPT_SORT_OPTIONS = [
  { value: "-datum", label: "Najnoviji", api: "-date" },
  { value: "datum", label: "Najstariji", api: "date" },
  { value: "-iznos", label: "Najveći iznos", api: "-totalPrice" },
  { value: "iznos", label: "Najmanji iznos", api: "totalPrice" },
  { value: "-pdv", label: "Najveći PDV", api: "-totalVat" },
  { value: "prodavnica", label: "Prodavnica A–Ž", api: "unitName" },
  { value: "-prodavnica", label: "Prodavnica Ž–A", api: "-unitName" },
  { value: "pib", label: "PIB", api: "tin" },
] as const satisfies readonly ListOption<ApiSort>[];

/** /racuni?q=&od=&do=&cenaOd=&cenaDo=&sort=&strana= ("do" je poslednji uključeni dan) */
export const receiptListSchema = z
  .object({
    q: searchParam,
    od: dateParam,
    do: dateParam,
    cenaOd: amountParam,
    cenaDo: amountParam,
    sort: sortParam(optionValues(RECEIPT_SORT_OPTIONS), "-datum"),
  })
  .transform((params) =>
    dropInvertedRange(
      dropInvertedRange(params, "od", "do"),
      "cenaOd",
      "cenaDo",
    ),
  );

export type ReceiptListParams = z.output<typeof receiptListSchema>;

export const toReceiptApiParams = (
  params: ReceiptListParams,
  page: number,
): ReceiptFilterParams => ({
  q: params.q,
  ...toApiDateBounds(params.od, params.do),
  priceFrom: params.cenaOd,
  priceTo: params.cenaDo,
  sort: findOption(RECEIPT_SORT_OPTIONS, params.sort)?.api,
  page,
});
