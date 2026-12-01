import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, errorMessage, fieldError } from "./errors";
import { buildUrl, refreshSession, request } from "./http";

const base64url = (value: object) =>
  btoa(JSON.stringify(value))
    .replace(/=+$/, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

const makeToken = (expiresInSeconds: number, userId = "1") =>
  [
    base64url({ alg: "HS256", typ: "JWT" }),
    base64url({
      user_id: userId,
      username: "regular",
      role: "REGULAR",
      exp: Math.floor(Date.now() / 1000) + expiresInSeconds,
      iat: Math.floor(Date.now() / 1000),
    }),
    "potpis",
  ].join(".");

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const storeTokens = (tokens: { access: string; refresh: string }) =>
  localStorage.setItem("authTokens", JSON.stringify(tokens));

const storedTokens = () =>
  JSON.parse(localStorage.getItem("authTokens") ?? "null");

const isRefresh = (input: unknown) =>
  String(input).endsWith("/api/token/refresh/");

const authHeader = (init?: RequestInit) =>
  new Headers(init?.headers).get("Authorization");

// Greška odbijenog zahteva (test pada ako zahtev uspe)
const caught = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error("Zahtev je trebalo da ne uspe.");
    },
    (error: ApiError) => error,
  );

const fetchMock = vi.fn<typeof fetch>();

const refreshCalls = () =>
  fetchMock.mock.calls.filter(([input]) => isRefresh(input));

const apiCalls = () =>
  fetchMock.mock.calls.filter(([input]) => !isRefresh(input));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  localStorage.clear();
});

describe("buildUrl", () => {
  it("enkodira vrednosti parametara i izostavlja prazne", () => {
    const url = buildUrl("/api/receipts/filter/", {
      unitName: "Mesara & Pekara #1",
      tin: "%",
      id: "50%+",
      page: 2,
      missing: undefined,
      empty: null,
    });

    expect(url).toMatch(/\/api\/receipts\/filter\/\?/);
    const params = new URL(url, "http://localhost").searchParams;
    expect([...params.keys()]).toEqual(["unitName", "tin", "id", "page"]);
    expect(params.get("unitName")).toBe("Mesara & Pekara #1");
    expect(params.get("tin")).toBe("%");
    expect(params.get("id")).toBe("50%+");
    expect(url).toContain("unitName=Mesara+%26+Pekara+%231");
    expect(url).toContain("tin=%25");
  });

  it("bez parametara nema upitnika", () => {
    expect(buildUrl("/api/company/types/")).toMatch(/\/api\/company\/types\/$/);
    expect(buildUrl("/api/company/types/", {})).toMatch(
      /\/api\/company\/types\/$/,
    );
  });
});

describe("request: tokeni", () => {
  it("važeći token se šalje bez refresh-a", async () => {
    const access = makeToken(1800);
    storeTokens({ access, refresh: "refresh" });
    fetchMock.mockResolvedValue(jsonResponse(200, [{ id: 1 }]));

    await expect(request("/api/company-types/")).resolves.toEqual([{ id: 1 }]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(authHeader(fetchMock.mock.calls[0]?.[1])).toBe(`Bearer ${access}`);
  });

  it("paralelni zahtevi sa isteklim tokenom čekaju jedan zajednički refresh", async () => {
    const newTokens = { access: makeToken(1800), refresh: "novi-refresh" };
    storeTokens({ access: makeToken(-60), refresh: "stari-refresh" });
    fetchMock.mockImplementation(async (input) =>
      isRefresh(input)
        ? jsonResponse(200, newTokens)
        : jsonResponse(200, { ok: true }),
    );

    const results = await Promise.all(
      Array.from({ length: 14 }, (_, i) => request(`/api/stats/${i}/`)),
    );

    expect(results).toHaveLength(14);
    expect(refreshCalls()).toHaveLength(1);
    expect(JSON.parse(String(refreshCalls()[0]?.[1]?.body))).toEqual({
      refresh: "stari-refresh",
    });
    expect(apiCalls()).toHaveLength(14);
    for (const [, init] of apiCalls()) {
      expect(authHeader(init)).toBe(`Bearer ${newTokens.access}`);
    }
    expect(storedTokens()).toEqual(newTokens);
  });

  it("token koji ističe za manje od 10 s se osvežava unapred", async () => {
    const newTokens = { access: makeToken(1800), refresh: "novi" };
    storeTokens({ access: makeToken(5), refresh: "stari" });
    fetchMock.mockImplementation(async (input) =>
      isRefresh(input) ? jsonResponse(200, newTokens) : jsonResponse(200, {}),
    );

    await request("/api/receipts/last/");

    expect(refreshCalls()).toHaveLength(1);
    expect(authHeader(apiCalls()[0]?.[1])).toBe(`Bearer ${newTokens.access}`);
  });

  it("odbijen refresh odjavljuje korisnika i ne šalje zahtev", async () => {
    storeTokens({ access: makeToken(-60), refresh: "ponisten" });
    fetchMock.mockResolvedValue(jsonResponse(401, { code: "token_not_valid" }));

    const error = await caught(request("/api/company-types/"));

    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe("NOT_AUTHENTICATED");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("authTokens")).toBeNull();
  });

  it("mrežna greška pri refresh-u ne odjavljuje korisnika", async () => {
    const tokens = { access: makeToken(-60), refresh: "refresh" };
    storeTokens(tokens);
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await caught(request("/api/company-types/"));

    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe("NETWORK_ERROR");
    expect(storedTokens()).toEqual(tokens);
  });

  it("refresh odbijen jer je drugi tab već rotirao token koristi nove tokene", async () => {
    const otherTabTokens = {
      access: makeToken(1800),
      refresh: "iz-drugog-taba",
    };
    storeTokens({ access: makeToken(-60), refresh: "stari" });
    fetchMock.mockImplementation(async (input) => {
      if (isRefresh(input)) {
        // Drugi tab je upisao nove tokene dok je ovaj refresh bio na putu
        storeTokens(otherTabTokens);
        return jsonResponse(401, { code: "token_not_valid" });
      }
      return jsonResponse(200, {});
    });

    await request("/api/receipts/last/");

    expect(authHeader(apiCalls()[0]?.[1])).toBe(
      `Bearer ${otherTabTokens.access}`,
    );
    expect(storedTokens()).toEqual(otherTabTokens);
  });

  it("na 401 osvežava token jednom i ponavlja zahtev", async () => {
    const oldAccess = makeToken(1800);
    const newTokens = { access: makeToken(1800, "1") + "x", refresh: "novi" };
    storeTokens({ access: oldAccess, refresh: "stari" });
    fetchMock.mockImplementation(async (input, init) => {
      if (isRefresh(input)) {
        return jsonResponse(200, newTokens);
      }
      return authHeader(init) === `Bearer ${oldAccess}`
        ? jsonResponse(401, { detail: "Token is invalid or expired" })
        : jsonResponse(200, { ok: true });
    });

    const results = await Promise.all([
      request("/api/a/"),
      request("/api/b/"),
      request("/api/c/"),
    ]);

    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(refreshCalls()).toHaveLength(1);
    expect(apiCalls()).toHaveLength(6);
  });

  it("ponovljen 401 posle refresh-a odjavljuje korisnika", async () => {
    storeTokens({ access: makeToken(1800), refresh: "stari" });
    fetchMock.mockImplementation(async (input) =>
      isRefresh(input)
        ? jsonResponse(200, { access: makeToken(1800) + "y", refresh: "novi" })
        : jsonResponse(401, { detail: "User is inactive" }),
    );

    const error = await caught(request("/api/a/"));

    expect(error.code).toBe("NOT_AUTHENTICATED");
    expect(apiCalls()).toHaveLength(2);
    expect(localStorage.getItem("authTokens")).toBeNull();
  });

  it("bez tokena baca NOT_AUTHENTICATED bez slanja zahteva", async () => {
    const error = await caught(request("/api/a/"));

    expect(error.code).toBe("NOT_AUTHENTICATED");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("zahtev bez prijave ne šalje Authorization", async () => {
    storeTokens({ access: makeToken(1800), refresh: "refresh" });
    fetchMock.mockResolvedValue(
      jsonResponse(200, { access: "a", refresh: "r" }),
    );

    await request("/api/token/", {
      method: "POST",
      json: { username: "u", password: "p" },
      auth: false,
    });

    const init = fetchMock.mock.calls[0]?.[1];
    expect(authHeader(init)).toBeNull();
    expect(new Headers(init?.headers).get("Content-Type")).toBe(
      "application/json",
    );
    expect(init?.body).toBe(JSON.stringify({ username: "u", password: "p" }));
  });
});

describe("refreshSession", () => {
  it("osvežava i token koji još važi", async () => {
    const newTokens = { access: makeToken(1800), refresh: "novi" };
    storeTokens({ access: makeToken(1800), refresh: "stari" });
    fetchMock.mockResolvedValue(jsonResponse(200, newTokens));

    await refreshSession();

    expect(refreshCalls()).toHaveLength(1);
    expect(JSON.parse(String(refreshCalls()[0]?.[1]?.body))).toEqual({
      refresh: "stari",
    });
    expect(storedTokens()).toEqual(newTokens);
  });

  it("odbijen refresh odjavljuje korisnika", async () => {
    storeTokens({ access: makeToken(1800), refresh: "ponisten" });
    fetchMock.mockResolvedValue(jsonResponse(401, { code: "token_not_valid" }));

    const error = await caught(refreshSession());

    expect(error.code).toBe("NOT_AUTHENTICATED");
    expect(localStorage.getItem("authTokens")).toBeNull();
  });

  it("bez tokena ne šalje zahtev", async () => {
    const error = await caught(refreshSession());

    expect(error.code).toBe("NOT_AUTHENTICATED");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("request: odgovori i greške", () => {
  beforeEach(() => {
    storeTokens({ access: makeToken(1800), refresh: "refresh" });
  });

  it.each([
    [404, "NOT_FOUND"],
    [409, "DUPLICATE"],
    [422, "NOT_AVAILABLE"],
    [429, "THROTTLED"],
    [502, "PURS_UNAVAILABLE"],
  ])("status %s sa kodom BE-a %s", async (status, code) => {
    fetchMock.mockResolvedValue(
      jsonResponse(status, { code, detail: "Poruka na srpskom." }),
    );

    const error = await caught(request("/api/a/"));

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code,
      status,
      detail: "Poruka na srpskom.",
      message: "Poruka na srpskom.",
      fieldErrors: {},
    });
  });

  it.each([
    [400, "BAD_REQUEST"],
    [401, "NOT_AUTHENTICATED"],
    [403, "PERMISSION_DENIED"],
    [404, "NOT_FOUND"],
    [405, "METHOD_NOT_ALLOWED"],
    [429, "THROTTLED"],
    [500, "SERVER_ERROR"],
    [502, "SERVER_ERROR"],
    [418, "UNKNOWN_ERROR"],
  ])("odgovor %s bez koda (npr. HTML) postaje %s", async (status, code) => {
    fetchMock.mockResolvedValue(
      new Response("<h1>Server Error</h1>", {
        status,
        headers: { "Content-Type": "text/html" },
      }),
    );

    const error = await caught(request("/api/a/", { auth: false }));

    expect(error).toMatchObject({ code, status, detail: "", fieldErrors: {} });
  });

  it("greške validacije su dostupne po poljima", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(400, {
        code: "VALIDATION_ERROR",
        detail: "Podaci nisu ispravni.",
        fieldErrors: { password: ["Prekratka.", "Previše česta."] },
      }),
    );

    const error = await caught(request("/api/users/"));

    expect(error.code).toBe("VALIDATION_ERROR");
    expect(fieldError(error, "password")).toBe("Prekratka. Previše česta.");
    expect(fieldError(error, "email")).toBe("");
    expect(fieldError(new Error("x"), "password")).toBe("");
  });

  it("errorMessage vraća poruku BE-a ili rezervnu poruku", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(404, { code: "NOT_FOUND", detail: "Još nemate račun." }),
    );

    const error = await caught(request("/api/a/"));

    expect(errorMessage(error, "Rezerva")).toBe("Još nemate račun.");
    expect(errorMessage(new Error("x"), "Rezerva")).toBe("Rezerva");
  });

  it("mrežna greška postaje NETWORK_ERROR", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await caught(request("/api/a/"));

    expect(error).toMatchObject({ code: "NETWORK_ERROR", status: null });
  });

  it("otkazan zahtev se prosleđuje kao AbortError", async () => {
    fetchMock.mockRejectedValue(new DOMException("Aborted", "AbortError"));

    const error = await caught(request("/api/a/"));

    expect(error).toBeInstanceOf(DOMException);
    expect((error as unknown as DOMException).name).toBe("AbortError");
  });

  it("odgovor bez tela vraća null, a JSON null ostaje null", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(request("/api/a/", { method: "DELETE" })).resolves.toBeNull();

    fetchMock.mockResolvedValueOnce(jsonResponse(200, null));
    await expect(request("/api/company/types/company/")).resolves.toBeNull();
  });

  it("FormData se šalje bez ručno postavljenog Content-Type", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, {}));
    const formData = new FormData();
    formData.append("img", new Blob(["x"]), "logo.png");

    await request("/api/companies/1/change-img/", { method: "PUT", formData });

    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.body).toBe(formData);
    expect(new Headers(init?.headers).has("Content-Type")).toBe(false);
  });
});
