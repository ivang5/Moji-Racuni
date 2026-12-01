/** Oblici teksta po broju; `{n}` se zamenjuje brojem (npr. "Pronađena {n} računa"). */
export type PluralForms = {
  /** 1, 21, 31... (osim 11) */
  one: string;
  /** 2–4, 22–24... (osim 12–14) */
  few: string;
  /** 0, 5–20, 25–30... */
  other: string;
};

const pluralRules = new Intl.PluralRules("sr-Latn");
const countFormat = new Intl.NumberFormat("sr-Latn-RS");

/** Tekst sa brojem u odgovarajućem obliku (srpska pravila množine). */
export const pluralize = (count: number, forms: PluralForms) => {
  const category = pluralRules.select(count);
  const form =
    category === "one"
      ? forms.one
      : category === "few"
        ? forms.few
        : forms.other;
  return form.replace("{n}", countFormat.format(count));
};
