import { z } from "zod";
import { dateParam, dropInvertedRange } from "@/lib/listSearchParams";

/** Sekcije stranice Statistika (vrednost u URL-u i naziv taba). */
export const STATISTICS_TABS = [
  { value: "potrosnja", label: "Potrošnja" },
  { value: "racuni", label: "Računi" },
  { value: "preduzeca", label: "Preduzeća" },
  { value: "proizvodi", label: "Proizvodi" },
] as const;

export type StatisticsTab = (typeof STATISTICS_TABS)[number]["value"];

const TAB_VALUES = STATISTICS_TABS.map((tab) => tab.value) as [
  StatisticsTab,
  ...StatisticsTab[],
];

/**
 * /statistika?od=&do=&prikaz= ("do" je poslednji uključeni dan; bez perioda = svi računi).
 * Nepoznata sekcija vodi na prvu.
 */
export const statisticsSchema = z
  .object({
    od: dateParam,
    do: dateParam,
    prikaz: z.enum(TAB_VALUES).catch("potrosnja"),
  })
  .transform((params) => dropInvertedRange(params, "od", "do"));
