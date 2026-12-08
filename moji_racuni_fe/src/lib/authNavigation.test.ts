import { describe, expect, it } from "vitest";
import {
  getLoginRedirectPath,
  isNewUserState,
  loginRedirectState,
  NEW_USER_STATE,
} from "@/lib/authNavigation";

const from = (pathname: unknown, search: unknown = "", hash: unknown = "") => ({
  from: { pathname, search, hash },
});

describe("getLoginRedirectPath", () => {
  it("vraća stranicu sa koje je korisnik poslat na prijavu, sa parametrima", () => {
    const state = loginRedirectState({
      pathname: "/statistika",
      search: "?od=2026-01-01&do=2026-03-31&prikaz=racuni",
      hash: "#grafikon",
    });

    expect(getLoginRedirectPath(state)).toBe(
      "/statistika?od=2026-01-01&do=2026-03-31&prikaz=racuni#grafikon",
    );
    expect(getLoginRedirectPath(from("/racuni"))).toBe("/racuni");
  });

  it.each([
    ["bez stanja", undefined],
    ["null", null],
    ["tekst", "/racuni"],
    ["bez from", { other: 1 }],
    ["from nije objekat", { from: "/racuni" }],
    ["pathname nije tekst", from(42)],
    ["search nije tekst", from("/racuni", 1)],
    ["relativna putanja", from("racuni")],
    ["drugi sajt (//)", from("//example.com/racuni")],
    ["drugi sajt (/\\)", from("/\\example.com")],
    ["drugi sajt (tab u putanji)", from("/\t/example.com")],
    ["apsolutni URL", from("https://example.com/")],
    ["javascript:", from("javascript:alert(1)")],
    ["stranica prijave", from("/prijava", "?x=1")],
    ["stranica prijave sa /", from("/prijava/")],
  ])("%s -> početna strana", (_, state) => {
    expect(getLoginRedirectPath(state)).toBe("/");
  });

  it("putanja koja samo liči na drugi sajt ostaje interna", () => {
    expect(getLoginRedirectPath(from("/racuni", "?q=//example.com"))).toBe(
      "/racuni?q=//example.com",
    );
  });
});

describe("isNewUserState", () => {
  it("prepoznaje samo stanje posle registracije", () => {
    expect(isNewUserState(NEW_USER_STATE)).toBe(true);
    expect(isNewUserState({ newUser: "true" })).toBe(false);
    expect(isNewUserState(null)).toBe(false);
    expect(isNewUserState(undefined)).toBe(false);
  });
});
