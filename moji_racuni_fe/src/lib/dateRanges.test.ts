import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DATE_RANGE_PRESETS,
  findDateRangePreset,
  formatDateRange,
  fromIsoDates,
  getPresetRange,
  toApiDateBounds,
  toApiDateRange,
  toIsoDates,
} from "@/lib/dateRanges";

// 15. mart 2026. (lokalno vreme), sreda
const TODAY = new Date(2026, 2, 15, 13, 30);
const day = (year: number, month: number, date: number) =>
  new Date(year, month - 1, date);

describe("DATE_RANGE_PRESETS", () => {
  it.each([
    ["thisMonth", day(2026, 3, 1), day(2026, 3, 31)],
    ["lastMonth", day(2026, 2, 1), day(2026, 2, 28)],
    ["thisYear", day(2026, 1, 1), day(2026, 12, 31)],
    ["lastYear", day(2025, 1, 1), day(2025, 12, 31)],
  ] as const)("%s: ceo period, granice su početak dana", (id, from, to) => {
    expect(getPresetRange(id, TODAY)).toEqual({ from, to });
  });

  it("prošli mesec u januaru je decembar prošle godine", () => {
    expect(getPresetRange("lastMonth", day(2026, 1, 10))).toEqual({
      from: day(2025, 12, 1),
      to: day(2025, 12, 31),
    });
  });

  it('"Sve" nema granice', () => {
    expect(getPresetRange("all", TODAY)).toEqual({});
  });

  it("oznake su na srpskom", () => {
    expect(DATE_RANGE_PRESETS.map((preset) => preset.label)).toEqual([
      "Ovaj mesec",
      "Prošli mesec",
      "Ova godina",
      "Prošla godina",
      "Sve",
    ]);
  });
});

describe("findDateRangePreset / formatDateRange", () => {
  it("prepoznaje predefinisani period i bez obzira na vreme u danu", () => {
    const value = { from: day(2026, 3, 1), to: new Date(2026, 2, 31, 23, 59) };
    expect(findDateRangePreset(value, undefined, TODAY)?.id).toBe("thisMonth");
    expect(formatDateRange(value, undefined, TODAY)).toBe("Ovaj mesec");
    expect(formatDateRange({}, undefined, TODAY)).toBe("Sve");
  });

  it("proizvoljan period prikazuje datumima", () => {
    expect(
      formatDateRange(
        { from: day(2026, 3, 2), to: day(2026, 3, 9) },
        [],
        TODAY,
      ),
    ).toBe("02/03/2026 – 09/03/2026");
    expect(
      formatDateRange(
        { from: day(2026, 3, 2), to: day(2026, 3, 2) },
        [],
        TODAY,
      ),
    ).toBe("02/03/2026");
    expect(formatDateRange({ from: day(2026, 3, 2) }, [], TODAY)).toBe(
      "Od 02/03/2026",
    );
    expect(formatDateRange({ to: day(2026, 3, 9) }, [], TODAY)).toBe(
      "Do 09/03/2026",
    );
  });
});

describe("toApiDateRange", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("dateTo je dan posle poslednjeg dana perioda", () => {
    expect(
      toApiDateRange({ from: day(2026, 2, 1), to: day(2026, 2, 28) }),
    ).toEqual({ dateFrom: "2026-02-01", dateTo: "2026-03-01" });
    expect(
      toApiDateRange({ from: day(2025, 12, 1), to: day(2025, 12, 31) }),
    ).toEqual({ dateFrom: "2025-12-01", dateTo: "2026-01-01" });
  });

  it("granica koja nedostaje je granica perioda Sve", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(TODAY);

    expect(toApiDateRange({})).toEqual({
      dateFrom: "2016-03-01",
      dateTo: "2027-01-01",
    });
    expect(toApiDateRange({ from: day(2026, 3, 2) })).toEqual({
      dateFrom: "2026-03-02",
      dateTo: "2027-01-01",
    });
  });
});

describe("granice perioda liste", () => {
  it("kalendarski dani iz URL-a postaju period i obrnuto", () => {
    const value = fromIsoDates("2026-01-01", "2026-03-31");

    expect(value).toEqual({ from: day(2026, 1, 1), to: day(2026, 3, 31) });
    expect(toIsoDates(value)).toEqual({ from: "2026-01-01", to: "2026-03-31" });
    expect(fromIsoDates(undefined, "2026-03-31")).toEqual({
      from: undefined,
      to: day(2026, 3, 31),
    });
  });

  it("API dobija dan posle poslednjeg dana; granica koja nije zadata se ne šalje", () => {
    expect(toApiDateBounds("2026-01-01", "2026-12-31")).toEqual({
      dateFrom: "2026-01-01",
      dateTo: "2027-01-01",
    });
    expect(toApiDateBounds(undefined, "2026-02-28")).toEqual({
      dateFrom: undefined,
      dateTo: "2026-03-01",
    });
    expect(toApiDateBounds()).toEqual({
      dateFrom: undefined,
      dateTo: undefined,
    });
  });
});
