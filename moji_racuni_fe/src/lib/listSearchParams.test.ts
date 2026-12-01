import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  amountParam,
  choiceParam,
  dateParam,
  dropInvertedRange,
  parseListParams,
  parsePage,
  searchParam,
  serializeListParams,
  sortParam,
} from "@/lib/listSearchParams";

const schema = z
  .object({
    q: searchParam,
    od: dateParam,
    do: dateParam,
    cenaOd: amountParam,
    cenaDo: amountParam,
    status: choiceParam(["otvorene", "zatvorene"]),
    sort: sortParam(["-datum", "datum", "iznos"], "-datum"),
  })
  .transform((params) =>
    dropInvertedRange(
      dropInvertedRange(params, "od", "do"),
      "cenaOd",
      "cenaDo",
    ),
  );

const parse = (search: string) =>
  parseListParams(schema, new URLSearchParams(search));

describe("parseListParams", () => {
  it("bez parametara: podrazumevano sortiranje, bez filtera", () => {
    expect(parse("")).toEqual({ sort: "-datum" });
  });

  it("čita sve parametre", () => {
    expect(
      parse(
        "q=maxi&od=2026-01-01&do=2026-03-31&cenaOd=500&cenaDo=2000.5&status=otvorene&sort=iznos",
      ),
    ).toEqual({
      q: "maxi",
      od: "2026-01-01",
      do: "2026-03-31",
      cenaOd: 500,
      cenaDo: 2000.5,
      status: "otvorene",
      sort: "iznos",
    });
  });

  it("pretraga: razmaci na krajevima se uklanjaju, prazna pretraga ne postoji", () => {
    expect(parse("q=%20%20idea%20").q).toBe("idea");
    expect(parse("q=%20%20").q).toBeUndefined();
    expect(parse("q=").q).toBeUndefined();
  });

  it("pretraga čuva specijalne znakove", () => {
    const params = new URLSearchParams({ q: "50% _akcija_ M&M #7 Ћевап" });

    expect(parseListParams(schema, params).q).toBe("50% _akcija_ M&M #7 Ћевап");
  });

  it("predugačka pretraga se ignoriše", () => {
    expect(parse(`q=${"x".repeat(101)}`).q).toBeUndefined();
    expect(parse(`q=${"x".repeat(100)}`).q).toHaveLength(100);
  });

  it.each([
    ["2026-02-30", "nepostojeći dan"],
    ["2026-13-01", "nepostojeći mesec"],
    ["26-01-01", "kratka godina"],
    ["2026-1-1", "bez vodećih nula"],
    ["danas", "tekst"],
  ])("neispravan datum (%s, %s) se ignoriše", (value) => {
    expect(parse(`od=${value}`).od).toBeUndefined();
  });

  it.each(["-1", "abc", "1,5", "1.555", "1e3", "Infinity", "", "1234567890"])(
    "neispravan iznos (%s) se ignoriše",
    (value) => {
      expect(parse(`cenaOd=${value}`).cenaOd).toBeUndefined();
    },
  );

  it("nepoznat status se ignoriše, a nepoznato sortiranje postaje podrazumevano", () => {
    expect(parse("status=nevidjene&sort=cena")).toEqual({ sort: "-datum" });
  });

  it("obrnut opseg (od posle do) se odbacuje", () => {
    expect(parse("od=2026-03-01&do=2026-02-01&cenaOd=10&cenaDo=5")).toEqual({
      sort: "-datum",
    });
    // Ista granica je ispravan opseg
    expect(parse("od=2026-03-01&do=2026-03-01")).toMatchObject({
      od: "2026-03-01",
      do: "2026-03-01",
    });
    // Iznosi se porede kao brojevi, ne kao tekst
    expect(parse("cenaOd=9&cenaDo=10")).toMatchObject({
      cenaOd: 9,
      cenaDo: 10,
    });
  });
});

describe("serializeListParams", () => {
  const defaults = schema.parse({});

  it("podrazumevane i prazne vrednosti se ne upisuju", () => {
    expect(
      serializeListParams(
        { q: undefined, sort: "-datum", status: undefined },
        defaults,
      ).toString(),
    ).toBe("");
  });

  it("upisuje vrednosti redom i stranu posle njih", () => {
    expect(
      serializeListParams(
        { q: "50% M&M", od: "2026-01-01", cenaOd: 500, sort: "iznos" },
        defaults,
        3,
      ).toString(),
    ).toBe("q=50%25+M%26M&od=2026-01-01&cenaOd=500&sort=iznos&strana=3");
  });

  it("prva strana se ne upisuje", () => {
    expect(serializeListParams({ sort: "iznos" }, defaults, 1).toString()).toBe(
      "sort=iznos",
    );
  });

  it("vrednosti prolaze kroz URL nepromenjene", () => {
    const params = parse("q=%23%26%25_%D0%8B&od=2026-01-01&cenaDo=99.5");

    expect(parse(serializeListParams(params, defaults).toString())).toEqual(
      params,
    );
  });
});

describe("parsePage", () => {
  it.each([
    [null, 1],
    ["2", 2],
    ["15", 15],
    ["0", 1],
    ["-1", 1],
    ["abc", 1],
    ["2.5", 1],
    ["01", 1],
    ["9999999", 1],
  ])("%s -> %s", (value, expected) => {
    expect(parsePage(value)).toBe(expected);
  });
});
