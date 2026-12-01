import { describe, expect, it } from "vitest";
import { parseListParams } from "@/lib/listSearchParams";
import {
  getCompanyListConfig,
  toCompanyApiParams,
} from "@/lib/lists/companies";
import { receiptListSchema, toReceiptApiParams } from "@/lib/lists/receipts";
import { reportListSchema, toReportApiParams } from "@/lib/lists/reports";
import { toUserApiParams, userListSchema } from "@/lib/lists/users";

const search = (value: string) => new URLSearchParams(value);

describe("računi", () => {
  it("bez parametara: od najnovijeg, bez filtera", () => {
    const params = parseListParams(receiptListSchema, search(""));

    expect(toReceiptApiParams(params, 1)).toEqual({
      q: undefined,
      dateFrom: undefined,
      dateTo: undefined,
      priceFrom: undefined,
      priceTo: undefined,
      sort: "-date",
      page: 1,
    });
  });

  it("URL parametri postaju parametri API-ja; datum do je dan posle poslednjeg dana", () => {
    const params = parseListParams(
      receiptListSchema,
      search(
        "q=maxi&od=2026-01-01&do=2026-12-31&cenaOd=500&cenaDo=2000&sort=-iznos",
      ),
    );

    expect(toReceiptApiParams(params, 2)).toEqual({
      q: "maxi",
      dateFrom: "2026-01-01",
      dateTo: "2027-01-01",
      priceFrom: 500,
      priceTo: 2000,
      sort: "-totalPrice",
      page: 2,
    });
  });

  it.each([
    ["datum", "date"],
    ["iznos", "totalPrice"],
    ["-pdv", "-totalVat"],
    ["prodavnica", "unitName"],
    ["-prodavnica", "-unitName"],
    ["pib", "tin"],
  ])("sortiranje %s -> %s", (sort, api) => {
    const params = parseListParams(receiptListSchema, search(`sort=${sort}`));

    expect(toReceiptApiParams(params, 1).sort).toBe(api);
  });
});

describe("preduzeća", () => {
  it("tip: id sopstvenog tipa ili bez tipa", () => {
    const { schema } = getCompanyListConfig(false);

    expect(
      toCompanyApiParams(parseListParams(schema, search("tip=12")), 1),
    ).toMatchObject({ type: "12", sort: "name" });
    expect(
      toCompanyApiParams(
        parseListParams(schema, search("tip=bez&sort=-posete")),
        1,
      ),
    ).toMatchObject({ type: "none", sort: "-visits" });
    expect(parseListParams(schema, search("tip=market")).tip).toBeUndefined();
  });

  it("ADMIN nema filter i sortiranje po tipu", () => {
    const { schema, sortOptions } = getCompanyListConfig(true);
    const params = parseListParams(schema, search("tip=12&sort=tip&q=idea"));

    expect(sortOptions.map((option) => option.value)).not.toContain("tip");
    expect(toCompanyApiParams(params, 1)).toEqual({
      q: "idea",
      type: undefined,
      sort: "name",
      page: 1,
    });
  });
});

describe("prijave", () => {
  it("status i sortiranje po statusu", () => {
    const params = parseListParams(
      reportListSchema,
      search("status=nevidjen&sort=status&od=2026-04-01"),
    );

    expect(toReportApiParams(params, 1)).toEqual({
      q: undefined,
      dateFrom: "2026-04-01",
      dateTo: undefined,
      status: "unseen",
      sort: "closed",
      page: 1,
    });
  });
});

describe("korisnici", () => {
  it("podrazumevano od najnovijeg naloga; status blokirani", () => {
    expect(
      toUserApiParams(parseListParams(userListSchema, search("")), 1).sort,
    ).toBe("-date_joined");
    expect(
      toUserApiParams(
        parseListParams(
          userListSchema,
          search("status=blokirani&sort=korisnik"),
        ),
        1,
      ),
    ).toMatchObject({ status: "blocked", sort: "username" });
  });
});
