import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  capitalize,
  dateBEFormatter,
  apiDateFormatter,
  dateFormatter,
  dateTimeFormatter,
  formatAmount,
  formatChartVal,
  formatPrice,
  formatQuantity,
  getAllTime,
  getLastMonth,
  getLastYear,
  getPageNumberList,
  getPercentageChange,
  getTenYearsAgo,
  getThisMonth,
  getThisYear,
  getTimeSpanRange,
  getTomorrow,
  toPieChartData,
  toTimeSeriesChartData,
  formatPriceRange,
} from "@/utils/utils";

describe("formatPrice", () => {
  it.each([
    [0, "0,00"],
    [5, "5,00"],
    [12.5, "12,50"],
    [999.5, "999,50"],
    ["1234.5", "1.234,50"],
    ["99.999", "100,00"],
    [230572.81, "230.572,81"],
    [1234567.891, "1.234.567,89"],
    [-123, "-123,00"],
    [-1234.5, "-1.234,50"],
    [1234567890, "1.234.567.890,00"],
    ["0.00", "0,00"],
    [-0.001, "0,00"],
  ])("formatira %s kao %s", (input, expected) => {
    expect(formatPrice(input)).toBe(expected);
  });
});

describe("formatAmount", () => {
  it("dodaje oznaku valute", () => {
    expect(formatAmount(1234.5)).toBe("1.234,50 RSD");
    expect(formatAmount(0)).toBe("0,00 RSD");
  });
});

describe("formatQuantity", () => {
  it.each([
    [1, "KOM", "1 kom"],
    // Komadi su ceo broj
    [2.0004, "KOM", "2 kom"],
    [1.884, "KG", "1,884 kg"],
    [0.5, "L", "0,5 l"],
    [1250, "G", "1.250 g"],
    [3, "KUT", "3 kut"],
  ])("%s %s -> %s", (quantity, unit, expected) => {
    expect(formatQuantity(quantity, unit)).toBe(expected);
  });
});

describe("getPercentageChange", () => {
  it("vraća procentualnu promenu sa dve decimale", () => {
    expect(getPercentageChange(100, 150)).toBe("50.00");
    expect(getPercentageChange(200, 100)).toBe("-50.00");
    expect(getPercentageChange(3, 1)).toBe("-66.67");
    expect(getPercentageChange(50, 50)).toBe("0.00");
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

describe("getPageNumberList", () => {
  // 0, -1 and -2 are placeholders that the paginator renders as "...".
  it("vraća sve strane kada ih ima manje od 9", () => {
    expect(getPageNumberList(0, 1)).toEqual([]);
    expect(getPageNumberList(5, 3)).toEqual([1, 2, 3, 4, 5]);
    expect(getPageNumberList(8, 8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("na početku liste prikazuje prvih 6 strana i poslednju", () => {
    expect(getPageNumberList(20, 1)).toEqual([1, 2, 3, 4, 5, 6, 0, 20]);
    expect(getPageNumberList(20, 4)).toEqual([1, 2, 3, 4, 5, 6, 0, 20]);
    expect(getPageNumberList(9, 4)).toEqual([1, 2, 3, 4, 5, 6, 0, 9]);
  });

  it("u sredini liste prikazuje okolinu aktivne strane", () => {
    expect(getPageNumberList(20, 5)).toEqual([1, -1, 4, 5, 6, 7, -2, 20]);
    expect(getPageNumberList(20, 10)).toEqual([1, -1, 9, 10, 11, 12, -2, 20]);
  });

  it("na kraju liste prikazuje poslednjih 6 strana", () => {
    const lastSix = [1, -1, 15, 16, 17, 18, 19, 20];
    for (const activePage of [16, 17, 18, 19, 20]) {
      expect(getPageNumberList(20, activePage)).toEqual(lastSix);
    }
    expect(getPageNumberList(9, 5)).toEqual([1, -1, 4, 5, 6, 7, 8, 9]);
  });
});

describe("formateri datuma", () => {
  it("dateFormatter vraća DD/MM/YYYY", () => {
    expect(dateFormatter("2026-03-07")).toBe("07/03/2026");
    expect(dateFormatter(new Date(2026, 2, 7))).toBe("07/03/2026");
  });

  it("dateBEFormatter vraća YYYY-MM-DD", () => {
    expect(dateBEFormatter(new Date(2026, 0, 31))).toBe("2026-01-31");
    expect(dateBEFormatter("2026-12-01")).toBe("2026-12-01");
  });

  it("dateTimeFormatter prikazuje vreme u Srbiji (zimsko i letnje računanje)", () => {
    expect(dateTimeFormatter("2026-03-07T14:05:09+01:00")).toBe(
      "07/03/2026 - 14:05:09",
    );
    expect(dateTimeFormatter("2026-03-07T13:05:09Z")).toBe(
      "07/03/2026 - 14:05:09",
    );
    expect(dateTimeFormatter("2026-07-01T00:30:00+02:00")).toBe(
      "01/07/2026 - 00:30:00",
    );
    expect(dateTimeFormatter("2026-06-30T22:30:00Z")).toBe(
      "01/07/2026 - 00:30:00",
    );
  });

  it("apiDateFormatter vraća datum po vremenu u Srbiji", () => {
    expect(apiDateFormatter("2026-12-31T23:30:00Z")).toBe("01/01/2027");
    expect(apiDateFormatter("2026-03-07T10:00:00+01:00")).toBe("07/03/2026");
  });
});

describe("periodi za statistiku", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("računa tekući i prošli mesec i godinu", () => {
    vi.setSystemTime(new Date(2026, 10, 27, 12));

    expect(getThisMonth()).toEqual({
      dateFrom: "2026-11-01",
      dateTo: "2026-12-01",
    });
    expect(getLastMonth()).toEqual({
      dateFrom: "2026-10-01",
      dateTo: "2026-11-01",
    });
    expect(getThisYear()).toEqual({
      dateFrom: "2026-01-01",
      dateTo: "2027-01-01",
    });
    expect(getLastYear()).toEqual({
      dateFrom: "2025-01-01",
      dateTo: "2026-01-01",
    });
    expect(dateBEFormatter(getTomorrow())).toBe("2026-11-28");
  });

  it("u decembru tekući mesec traje do 1. januara sledeće godine", () => {
    vi.setSystemTime(new Date(2026, 11, 15, 12));

    expect(getThisMonth()).toEqual({
      dateFrom: "2026-12-01",
      dateTo: "2027-01-01",
    });
  });

  it("u januaru je prošli mesec decembar prethodne godine", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12));

    expect(getLastMonth()).toEqual({
      dateFrom: "2025-12-01",
      dateTo: "2026-01-01",
    });
  });

  it("poslednjih deset godina i godinu za koju se računa promena", () => {
    vi.setSystemTime(new Date(2026, 10, 27, 12));

    expect(getAllTime()).toEqual({
      dateFrom: "2016-11-01",
      dateTo: "2027-01-01",
    });
    expect(dateBEFormatter(getTenYearsAgo())).toBe("2016-11-27");
  });

  it("getTimeSpanRange vraća tekući ili prethodni period", () => {
    vi.setSystemTime(new Date(2026, 0, 15, 12));

    expect(getTimeSpanRange("month")).toEqual({
      dateFrom: "2026-01-01",
      dateTo: "2026-02-01",
    });
    expect(getTimeSpanRange("month", true)).toEqual({
      dateFrom: "2025-12-01",
      dateTo: "2026-01-01",
    });
    expect(getTimeSpanRange("year", true)).toEqual({
      dateFrom: "2025-01-01",
      dateTo: "2026-01-01",
    });
    expect(getTimeSpanRange("all")).toEqual(getAllTime());
  });
});

describe("ostali formateri", () => {
  it("capitalize menja samo prvo slovo", () => {
    expect(capitalize("čokolada")).toBe("Čokolada");
    expect(capitalize("")).toBe("");
  });

  it("formatChartVal skraćuje hiljade i milione", () => {
    expect(formatChartVal(950)).toBe(950);
    expect(formatChartVal(1500)).toBe("1k");
    expect(formatChartVal(25400)).toBe("25k");
    expect(formatChartVal(999999)).toBe("999k");
    expect(formatChartVal(2500000)).toBe("2M");
    expect(formatChartVal(99_999_999)).toBe("99M");
    expect(formatChartVal(999.6)).toBe("1k");
    expect(formatChartVal(1_500_000_000)).toBe(1_500_000_000);
  });
});

describe("formatPriceRange", () => {
  it("opseg, samo donja i samo gornja granica", () => {
    expect(formatPriceRange(500, 2000)).toBe("500 – 2.000 RSD");
    expect(formatPriceRange(500)).toBe("od 500 RSD");
    expect(formatPriceRange(undefined, 1500.5)).toBe("do 1.500,5 RSD");
    expect(formatPriceRange(0, 0)).toBe("0 – 0 RSD");
  });
});

describe("podaci za grafikone", () => {
  it("vremenska serija dobija oznake sati, dana i meseci", () => {
    expect(
      toTimeSeriesChartData(
        [
          { bucket: 9, count: 2, spent: 10 },
          { bucket: 0, count: 0, spent: 0 },
        ],
        "hours",
        "count",
      ),
    ).toEqual([
      { hour: "09:00", count: 2 },
      { hour: "00:00", count: 0 },
    ]);
    expect(
      toTimeSeriesChartData(
        [
          { bucket: 1, count: 1, spent: 100 },
          { bucket: 7, count: 0, spent: 0 },
        ],
        "weekdays",
        "spent",
      ),
    ).toEqual([
      { dayofweek: "Pon", spent: 100 },
      { dayofweek: "Ned", spent: 0 },
    ]);
    expect(
      toTimeSeriesChartData(
        [{ bucket: 5, count: 1, spent: 5 }],
        "months",
        "count",
      ),
    ).toEqual([{ month: "Maj", count: 1 }]);
  });

  it("vremenska serija bez ijedne vrednosti je prazna", () => {
    expect(
      toTimeSeriesChartData(
        [
          { bucket: 1, count: 0, spent: 0 },
          { bucket: 2, count: 0, spent: 0 },
        ],
        "hours",
        "spent",
      ),
    ).toEqual([]);
  });

  it("pie grafikon dodaje Ostalo do ukupne vrednosti", () => {
    const rows = [
      { name: "A", sum: 60 },
      { name: "B", sum: 25 },
    ];

    expect(
      toPieChartData(
        rows,
        (row) => row.name,
        (row) => row.sum,
        100,
      ),
    ).toEqual([
      { id: "A", value: 60 },
      { id: "B", value: 25 },
      { id: "Ostalo", value: 15 },
    ]);
    expect(
      toPieChartData(
        [],
        () => "",
        () => 0,
        100,
      ),
    ).toEqual([]);
  });
});
