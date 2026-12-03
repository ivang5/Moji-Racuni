import { describe, expect, it } from "vitest";
import {
  formatPercentChange,
  getPercentageChange,
  getSummaryChanges,
} from "@/lib/stats";
import type { CompanyStat, StatsSummary, ValuableItem } from "@/types/api";

const company = (overrides: Partial<CompanyStat>): CompanyStat => ({
  companyTin: 900000001,
  companyName: "Market",
  receiptCount: 1,
  priceSum: 100,
  unitCount: 1,
  ...overrides,
});

const item = (overrides: Partial<ValuableItem>): ValuableItem => ({
  id: 1,
  measurementUnit: "KOM",
  vatType: 20,
  name: "Kafa",
  price: 100,
  quantity: 1,
  receipt: 1,
  ...overrides,
});

const summary = (overrides: Partial<StatsSummary> = {}): StatsSummary => ({
  totalSpent: 1000,
  totalSpentVat: 150,
  receiptsCount: 4,
  mostSpentReceipt: 500,
  avgSpentReceipt: 250,
  mostSpentInADay: 600,
  companyCount: 2,
  unitCount: 3,
  mostItems: 10,
  avgItems: 5,
  topCompany: company({
    companyName: "Market",
    receiptCount: 2,
    priceSum: 400,
  }),
  topItem: item({ name: "Kafa", price: 300 }),
  ...overrides,
});

describe("getPercentageChange", () => {
  it("vraća procentualnu promenu zaokruženu na dve decimale", () => {
    expect(getPercentageChange(100, 150)).toBe(50);
    expect(getPercentageChange(200, 100)).toBe(-50);
    expect(getPercentageChange(3, 1)).toBe(-66.67);
    expect(getPercentageChange(3, 4)).toBe(33.33);
    expect(getPercentageChange(50, 50)).toBe(0);
  });

  it("vraća null kada nema stare vrednosti ili je ona nula", () => {
    expect(getPercentageChange(0, 100)).toBeNull();
    expect(getPercentageChange(null, 100)).toBeNull();
    expect(getPercentageChange(undefined, 100)).toBeNull();
  });

  it("vraća null kada nema nove vrednosti", () => {
    expect(getPercentageChange(100, null)).toBeNull();
    expect(getPercentageChange(100, undefined)).toBeNull();
  });
});

describe("getSummaryChanges", () => {
  it("poredi vrednosti tekućeg i prethodnog perioda", () => {
    const current = summary({
      totalSpent: 1500,
      receiptsCount: 3,
      unitCount: 3,
      topCompany: company({
        companyName: "Pekara",
        receiptCount: 3,
        priceSum: 300,
      }),
      topItem: item({ name: "Sir", price: 450 }),
    });

    expect(getSummaryChanges(current, summary())).toEqual({
      totalSpent: 50,
      receiptsCount: -25,
      unitCount: 0,
      topCompanyReceiptCount: 50,
      topCompanyPriceSum: -25,
      topItemPrice: 50,
    });
  });

  it("nema promene kada u jednom od perioda nema računa", () => {
    const empty = summary({
      totalSpent: null,
      receiptsCount: 0,
      unitCount: 0,
      topCompany: null,
      topItem: null,
    });

    expect(getSummaryChanges(summary(), empty)).toEqual({
      totalSpent: null,
      receiptsCount: null,
      unitCount: null,
      topCompanyReceiptCount: null,
      topCompanyPriceSum: null,
      topItemPrice: null,
    });
    expect(getSummaryChanges(empty, summary()).topCompanyPriceSum).toBeNull();
  });
});

describe("formatPercentChange", () => {
  it.each([
    [12.5, "+12,5%"],
    [-66.67, "-66,67%"],
    [50, "+50%"],
    [1234.56, "+1.234,56%"],
  ])("%s -> %s", (value, expected) => {
    expect(formatPercentChange(value)).toBe(expected);
  });
});
