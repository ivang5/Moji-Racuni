import { jwtDecode } from "jwt-decode";
import { API_BASE_URL } from "../config";
import type { AuthTokens, JwtPayload } from "../types/api";
import { ApiError, toApiError, toNetworkError } from "./errors";
import { tokenStore } from "./tokenStore";

type QueryValue = string | number | boolean | null | undefined;
export type QueryParams = Record<string, QueryValue>;

export type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  query?: QueryParams;
  /** Telo koje se šalje kao JSON. */
  json?: unknown;
  /** Multipart telo; Content-Type (sa boundary-jem) postavlja browser. */
  formData?: FormData;
  /** false za zahteve bez prijave (prijava, registracija, refresh, odjava). */
  auth?: boolean;
  keepalive?: boolean;
  signal?: AbortSignal;
};

// Access token se osvežava malo pre isteka, da ne istekne dok je zahtev na putu do BE-a
const EXPIRY_MARGIN_MS = 10_000;

/** API_BASE_URL + putanja + query string; null/undefined parametri se izostavljaju. */
export const buildUrl = (path: string, query?: QueryParams): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== null && value !== undefined) {
      params.append(key, String(value));
    }
  }

  const search = params.toString();
  return `${API_BASE_URL}${path}${search ? `?${search}` : ""}`;
};

const parseBody = async (response: Response): Promise<unknown> => {
  const text = await response.text();
  if (!text) {
    return null;
  }

  if ((response.headers.get("content-type") ?? "").includes("json")) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  return text;
};

const isAbortError = (error: unknown) =>
  error instanceof DOMException && error.name === "AbortError";

/** Jedan zahtev bez osvežavanja tokena; svaki odgovor van 2xx postaje ApiError. */
const send = async <T>(
  path: string,
  options: RequestOptions,
  accessToken?: string,
): Promise<T> => {
  const headers = new Headers();
  let body: BodyInit | undefined;

  if (options.formData) {
    body = options.formData;
  } else if (options.json !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(options.json);
  }

  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? "GET",
      headers,
      body,
      keepalive: options.keepalive,
      signal: options.signal,
    });
  } catch (error) {
    // Otkazan upit (npr. TanStack Query pri promeni ključa) se prosleđuje neizmenjen
    if (isAbortError(error)) {
      throw error;
    }
    throw toNetworkError(error);
  }

  const data = await parseBody(response);
  if (!response.ok) {
    throw toApiError(response.status, data);
  }

  return data as T;
};

const sessionExpired = () =>
  new ApiError("Session expired.", { code: "NOT_AUTHENTICATED", status: 401 });

const isExpiringSoon = (accessToken: string): boolean => {
  try {
    const { exp } = jwtDecode<JwtPayload>(accessToken);
    return exp * 1000 - Date.now() < EXPIRY_MARGIN_MS;
  } catch {
    return true;
  }
};

// Refresh token se posle upotrebe poništava (rotacija + blacklist), pa svi zahtevi kojima treba nov
// access token čekaju isti refresh umesto da svaki pošalje svoj (zakasneli bi dobili 401 i odjavu).
let refreshInFlight: Promise<AuthTokens | null> | null = null;

/**
 * Nov par tokena ili null kada BE odbije refresh token (sesija je istekla ili je poništena).
 * Mrežna greška, 5xx i 429 se bacaju dalje: korisnik ostaje prijavljen i može da pokuša ponovo.
 */
const refreshTokens = (used: AuthTokens): Promise<AuthTokens | null> => {
  refreshInFlight ??= (async () => {
    try {
      const tokens = await send<AuthTokens>("/api/token/refresh/", {
        method: "POST",
        json: { refresh: used.refresh },
      });
      tokenStore.setTokens(tokens);
      return tokens;
    } catch (error) {
      // Drugi tab je u međuvremenu osvežio tokene, pa je ovaj refresh token već poništen
      const current = tokenStore.getTokens();
      if (current && current.refresh !== used.refresh) {
        return current;
      }
      if (
        error instanceof ApiError &&
        (error.status === 400 || error.status === 401)
      ) {
        return null;
      }
      throw error;
    }
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
};

const refreshOrEndSession = async (used: AuthTokens): Promise<AuthTokens> => {
  const tokens = await refreshTokens(used);
  if (!tokens) {
    // Odjava: PrivateRoute vodi na /prijava, a keš upita se briše zajedno sa tokenima
    tokenStore.clear();
    throw sessionExpired();
  }
  return tokens;
};

const getValidTokens = async (): Promise<AuthTokens> => {
  const tokens = tokenStore.getTokens();
  if (!tokens) {
    throw sessionExpired();
  }
  if (!isExpiringSoon(tokens.access)) {
    return tokens;
  }
  return refreshOrEndSession(tokens);
};

/**
 * Osvežava tokene odmah, bez obzira na istek: BE pri refresh-u upisuje trenutno korisničko ime i
 * ulogu, pa se tako u tokenu vidi izmena profila. Odbijen refresh odjavljuje korisnika.
 */
export const refreshSession = async (): Promise<void> => {
  const tokens = tokenStore.getTokens();
  if (!tokens) {
    throw sessionExpired();
  }
  await refreshOrEndSession(tokens);
};

/** Tokeni za ponovljen zahtev posle 401 na zahtev poslat sa `used` tokenima. */
const getTokensAfterUnauthorized = async (
  used: AuthTokens,
): Promise<AuthTokens> => {
  const current = tokenStore.getTokens();
  if (!current) {
    throw sessionExpired();
  }
  // Drugi zahtev je u međuvremenu već dobio nov access token
  if (current.access !== used.access) {
    return current;
  }
  return refreshOrEndSession(current);
};

/**
 * Zahtev ka API-ju. Prijavljeni zahtevi nose access token; token se osvežava pre isteka, a na 401
 * se jednom osvežava i zahtev ponavlja. Baca ApiError za svaki odgovor van 2xx i za mrežnu grešku.
 */
export const request = async <T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> => {
  if (options.auth === false) {
    return send<T>(path, options);
  }

  const tokens = await getValidTokens();
  try {
    return await send<T>(path, options, tokens.access);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) {
      throw error;
    }
  }

  const retryTokens = await getTokensAfterUnauthorized(tokens);
  try {
    return await send<T>(path, options, retryTokens.access);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      tokenStore.clear();
    }
    throw error;
  }
};
