import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "./queryClient";
import { tokenStore } from "./tokenStore";

const base64url = (value: object) =>
  btoa(JSON.stringify(value))
    .replace(/=+$/, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

const makeTokens = (userId: string | number, refresh = "refresh") => ({
  access: [
    base64url({ alg: "HS256" }),
    base64url({
      user_id: userId,
      username: `korisnik${userId}`,
      role: "REGULAR",
      exp: Math.floor(Date.now() / 1000) + 1800,
      iat: Math.floor(Date.now() / 1000),
    }),
    `potpis-${refresh}`,
  ].join("."),
  refresh,
});

const seedCache = () => queryClient.setQueryData(["receipts", "last-full"], 1);
const cachedValue = () => queryClient.getQueryData(["receipts", "last-full"]);

afterEach(() => {
  tokenStore.clear();
  queryClient.clear();
  vi.restoreAllMocks();
});

describe("tokenStore", () => {
  it("čuva tokene u localStorage-u i dekodira korisnika", () => {
    const tokens = makeTokens("7");
    tokenStore.setTokens(tokens);

    expect(tokenStore.getTokens()).toEqual(tokens);
    expect(JSON.parse(localStorage.getItem("authTokens") ?? "")).toEqual(
      tokens,
    );
    expect(tokenStore.getUser()).toMatchObject({
      user_id: "7",
      username: "korisnik7",
      role: "REGULAR",
    });
  });

  it("neispravan sadržaj localStorage-a znači da tokena nema", () => {
    localStorage.setItem("authTokens", "{neispravno");
    expect(tokenStore.getTokens()).toBeNull();

    localStorage.setItem("authTokens", JSON.stringify({ access: 1 }));
    expect(tokenStore.getTokens()).toBeNull();
  });

  it("odjava i prijava drugog korisnika brišu keš upita", () => {
    tokenStore.setTokens(makeTokens("1"));
    seedCache();

    tokenStore.clear();
    expect(cachedValue()).toBeUndefined();
    expect(tokenStore.getUser()).toBeNull();

    tokenStore.setTokens(makeTokens("1"));
    seedCache();
    tokenStore.setTokens(makeTokens("2"));
    expect(cachedValue()).toBeUndefined();
  });

  it("osvežen token istog korisnika čuva keš i objekat korisnika", () => {
    tokenStore.setTokens(makeTokens("1", "prvi"));
    const user = tokenStore.getUser();
    seedCache();

    // Stare sesije nose user_id kao broj, nove kao string
    tokenStore.setTokens(makeTokens(1, "drugi"));

    expect(cachedValue()).toBe(1);
    expect(tokenStore.getUser()).toBe(user);
  });

  it("obaveštava pretplatnike i reaguje na izmenu iz drugog taba", () => {
    const listener = vi.fn();
    const unsubscribe = tokenStore.subscribe(listener);

    tokenStore.setTokens(makeTokens("1"));
    expect(listener).toHaveBeenCalledTimes(1);

    seedCache();
    localStorage.removeItem("authTokens");
    window.dispatchEvent(new StorageEvent("storage", { key: "authTokens" }));

    expect(listener).toHaveBeenCalledTimes(2);
    expect(tokenStore.getUser()).toBeNull();
    expect(cachedValue()).toBeUndefined();

    unsubscribe();
    window.dispatchEvent(new StorageEvent("storage", { key: "authTokens" }));
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
