import { describe, expect, it } from "vitest";
import {
  formatCompactNumber,
  formatShare,
  getNiceTicks,
  hasTimeSeriesValues,
  timeBucketLabels,
  toRankedData,
  toTimeSeriesData,
} from "@/lib/statsCharts";

describe("formatCompactNumber", () => {
  it.each([
    [0, "0"],
    [7, "7"],
    [950, "950"],
    [999.4, "999"],
    [999.6, "1k"],
    [1000, "1k"],
    [1500, "1,5k"],
    [2500, "2,5k"],
    [25400, "25,4k"],
    [25449, "25,4k"],
    [999_940, "999,9k"],
    [999_960, "1M"],
    [2_500_000, "2,5M"],
    [99_999_999, "100M"],
    [1_500_000_000, "1,5 mlrd"],
    [-1500, "-1,5k"],
  ])("%d -> %s", (value, expected) => {
    expect(formatCompactNumber(value)).toBe(expected);
  });
});

describe("formatShare", () => {
  it("procenat sa najviše jednom decimalom", () => {
    expect(formatShare(0.316)).toBe("31,6%");
    expect(formatShare(0.1)).toBe("10%");
    expect(formatShare(1)).toBe("100%");
    expect(formatShare(0.0004)).toBe("0%");
  });
});

describe("getNiceTicks", () => {
  it.each([
    [21_500, [0, 5000, 10_000, 15_000, 20_000, 25_000]],
    [20_000, [0, 5000, 10_000, 15_000, 20_000]],
    [16_094.61, [0, 5000, 10_000, 15_000, 20_000]],
    [12_000, [0, 2500, 5000, 7500, 10_000, 12_500]],
    [437.36, [0, 100, 200, 300, 400, 500]],
    [0.3, [0, 0.1, 0.2, 0.3]],
  ])("iznosi do %d", (max, expected) => {
    expect(getNiceTicks(max)).toEqual(expected);
  });

  it.each([
    [1, [0, 1]],
    [3, [0, 1, 2, 3]],
    [8, [0, 2, 4, 6, 8]],
    [12, [0, 5, 10, 15]],
    [20, [0, 5, 10, 15, 20]],
    [60, [0, 20, 40, 60]],
  ])("broj računa do %d ima ceo korak", (max, expected) => {
    expect(getNiceTicks(max, { integer: true })).toEqual(expected);
  });

  it("bez pozitivne vrednosti osa ide do 1", () => {
    expect(getNiceTicks(0)).toEqual([0, 1]);
    expect(getNiceTicks(Number.NaN)).toEqual([0, 1]);
  });
});

describe("vremenske serije", () => {
  it("oznake sati, dana u nedelji i meseci", () => {
    expect(timeBucketLabels("hours", 9)).toEqual({
      label: "09",
      fullLabel: "09:00–09:59",
    });
    expect(timeBucketLabels("hours", 0)).toEqual({
      label: "00",
      fullLabel: "00:00–00:59",
    });
    expect(timeBucketLabels("weekdays", 1)).toEqual({
      label: "Pon",
      fullLabel: "Ponedeljak",
    });
    expect(timeBucketLabels("weekdays", 4)).toEqual({
      label: "Čet",
      fullLabel: "Četvrtak",
    });
    expect(timeBucketLabels("months", 8)).toEqual({
      label: "Avg",
      fullLabel: "Avgust",
    });
  });

  it("kante zadržavaju redosled sa API-ja i obe vrednosti", () => {
    expect(
      toTimeSeriesData(
        [
          { bucket: 23, count: 1, spent: 250.5 },
          { bucket: 0, count: 2, spent: 1000 },
        ],
        "hours",
      ),
    ).toEqual([
      {
        bucket: 23,
        label: "23",
        fullLabel: "23:00–23:59",
        count: 1,
        spent: 250.5,
      },
      {
        bucket: 0,
        label: "00",
        fullLabel: "00:00–00:59",
        count: 2,
        spent: 1000,
      },
    ]);
  });

  it("serija bez ijedne vrednosti nema šta da prikaže", () => {
    const data = toTimeSeriesData(
      [
        { bucket: 1, count: 1, spent: 0 },
        { bucket: 2, count: 0, spent: 0 },
      ],
      "weekdays",
    );
    expect(hasTimeSeriesValues(data, "count")).toBe(true);
    expect(hasTimeSeriesValues(data, "spent")).toBe(false);
  });
});

describe("toRankedData", () => {
  const rows = [
    { id: 1, name: "Market", sum: 600.1 },
    { id: 2, name: "Pekara", sum: 250.2 },
  ];
  const accessors = {
    key: (row: (typeof rows)[number]) => row.id,
    name: (row: (typeof rows)[number]) => row.name,
    value: (row: (typeof rows)[number]) => row.sum,
  };

  it("udeo u ukupnom i ostatak do ukupnog (na pare)", () => {
    expect(toRankedData(rows, { ...accessors, total: 1000 })).toEqual({
      rows: [
        {
          key: "1",
          name: "Market",
          value: 600.1,
          share: expect.closeTo(0.6001, 10),
        },
        {
          key: "2",
          name: "Pekara",
          value: 250.2,
          share: expect.closeTo(0.2502, 10),
        },
      ],
      rest: { value: 149.7, share: expect.closeTo(0.1497, 10) },
    });
  });

  it("bez ostatka kada prikazani redovi čine ukupno", () => {
    expect(toRankedData(rows, { ...accessors, total: 850.3 }).rest).toBe(null);
  });

  it("bez ukupnog nema ni udela ni ostatka", () => {
    expect(toRankedData(rows, accessors)).toEqual({
      rows: [
        { key: "1", name: "Market", value: 600.1, share: null },
        { key: "2", name: "Pekara", value: 250.2, share: null },
      ],
      rest: null,
    });
    expect(toRankedData(rows, { ...accessors, total: null }).rest).toBe(null);
  });
});
