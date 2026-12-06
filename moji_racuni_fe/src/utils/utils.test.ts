import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  capitalize,
  dateBEFormatter,
  apiDateFormatter,
  dateFormatter,
  dateTimeFormatter,
  formatAmount,
  formatCount,
  formatPrice,
  formatQuantity,
  getAllTime,
  getCompactPageNumberList,
  getLastMonth,
  getLastYear,
  getPageNumberList,
  getThisMonth,
  getThisYear,
  getTimeSpanRange,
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

describe("formatCount", () => {
  it("razdvaja hiljade tačkom", () => {
    expect(formatCount(7)).toBe("7");
    expect(formatCount(1234)).toBe("1.234");
    expect(formatCount(1250000)).toBe("1.250.000");
  });
});

describe("formatQuantity", () => {
  it.each([
    [1, "KOM", "1 kom"],
    [2, "KOM", "2 kom"],
    // Rinfuza označena kao komad zadržava decimale
    [0.106, "KOM", "0,106 kom"],
    [1.5, "KOM", "1,5 kom"],
    // Najviše tri decimale, kao u bazi
    [2.0004, "KOM", "2 kom"],
    [1.884, "KG", "1,884 kg"],
    [0.5, "L", "0,5 l"],
    [1250, "G", "1.250 g"],
    [3, "KUT", "3 kut"],
  ])("%s %s -> %s", (quantity, unit, expected) => {
    expect(formatQuantity(quantity, unit)).toBe(expected);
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

describe("getCompactPageNumberList", () => {
  it("vraća sve strane kada ih ima najviše 5", () => {
    expect(getCompactPageNumberList(1, 1)).toEqual([1]);
    expect(getCompactPageNumberList(5, 4)).toEqual([1, 2, 3, 4, 5]);
  });

  it("na početku i na kraju prikazuje po tri strane", () => {
    for (const activePage of [1, 2, 3]) {
      expect(getCompactPageNumberList(9, activePage)).toEqual([1, 2, 3, 0, 9]);
    }
    for (const activePage of [7, 8, 9]) {
      expect(getCompactPageNumberList(9, activePage)).toEqual([1, -1, 7, 8, 9]);
    }
    expect(getCompactPageNumberList(6, 4)).toEqual([1, -1, 4, 5, 6]);
  });

  it("u sredini prikazuje prvu, aktivnu i poslednju stranu", () => {
    expect(getCompactPageNumberList(9, 4)).toEqual([1, -1, 4, -2, 9]);
    expect(getCompactPageNumberList(20, 10)).toEqual([1, -1, 10, -2, 20]);
  });

  it("ima najviše 5 mesta i uvek aktivnu stranu", () => {
    for (let pageCount = 1; pageCount <= 30; pageCount++) {
      for (let activePage = 1; activePage <= pageCount; activePage++) {
        const list = getCompactPageNumberList(pageCount, activePage);
        expect(list.length).toBeLessThanOrEqual(5);
        expect(list).toContain(activePage);
      }
    }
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
});

describe("formatPriceRange", () => {
  it("opseg, samo donja i samo gornja granica", () => {
    expect(formatPriceRange(500, 2000)).toBe("500 – 2.000 RSD");
    expect(formatPriceRange(500)).toBe("od 500 RSD");
    expect(formatPriceRange(undefined, 1500.5)).toBe("do 1.500,5 RSD");
    expect(formatPriceRange(0, 0)).toBe("0 – 0 RSD");
  });
});
