import type { Location } from "react-router";

const LOGIN_PATH = "/prijava";
// Proizvoljan origin, samo za proveru da putanja posle parsiranja ostaje na istom origin-u
const INTERNAL_ORIGIN = "http://moji-racuni.invalid";

type LocationParts = Pick<Location, "pathname" | "search" | "hash">;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** Stanje navigacije ka /prijava: stranica na koju se korisnik vraća posle prijave. */
export const loginRedirectState = ({
  pathname,
  search,
  hash,
}: LocationParts) => ({ from: { pathname, search, hash } });

/**
 * Putanja za povratak posle prijave iz stanja navigacije (`loginRedirectState`), sa query
 * parametrima. Prihvata se samo putanja ove aplikacije (ne `//drugi-sajt`), inače početna strana.
 */
export const getLoginRedirectPath = (state: unknown): string => {
  const from = isRecord(state) && isRecord(state.from) ? state.from : null;
  const { pathname, search = "", hash = "" } = from ?? {};
  if (
    typeof pathname !== "string" ||
    typeof search !== "string" ||
    typeof hash !== "string" ||
    !pathname.startsWith("/")
  ) {
    return "/";
  }

  let url: URL;
  try {
    url = new URL(pathname + search + hash, INTERNAL_ORIGIN);
  } catch {
    return "/";
  }
  if (
    url.origin !== INTERNAL_ORIGIN ||
    url.pathname.replace(/\/+$/, "") === LOGIN_PATH
  ) {
    return "/";
  }
  return url.pathname + url.search + url.hash;
};

/** Stanje navigacije na početnu stranu odmah posle registracije (pozdrav za novog korisnika). */
export const NEW_USER_STATE = { newUser: true } as const;

export const isNewUserState = (state: unknown) =>
  isRecord(state) && state.newUser === true;

/** Stanje navigacije ka /prijava posle nove lozinke: korisničko ime za formu za prijavu. */
export const passwordResetLoginState = (username: string) => ({
  resetUsername: username,
});

export const getPasswordResetUsername = (state: unknown) =>
  isRecord(state) && typeof state.resetUsername === "string"
    ? state.resetUsername
    : "";
