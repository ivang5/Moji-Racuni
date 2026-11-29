import { jwtDecode } from "jwt-decode";
import type { AuthTokens, JwtPayload } from "../types/api";
import { queryClient } from "./queryClient";

// Isti ključ kao ranije, da postojeće sesije ostanu prijavljene
const STORAGE_KEY = "authTokens";

type Listener = () => void;

const readRaw = (): string | null => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};

const parseTokens = (raw: string | null): AuthTokens | null => {
  if (!raw) {
    return null;
  }

  try {
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === "object" &&
      value !== null &&
      "access" in value &&
      "refresh" in value &&
      typeof value.access === "string" &&
      typeof value.refresh === "string"
    ) {
      return { access: value.access, refresh: value.refresh };
    }
  } catch {
    // Neispravan sadržaj se tretira kao da tokena nema
  }

  return null;
};

const decodeUser = (tokens: AuthTokens | null): JwtPayload | null => {
  if (!tokens) {
    return null;
  }

  try {
    return jwtDecode<JwtPayload>(tokens.access);
  } catch {
    return null;
  }
};

const userKey = (user: JwtPayload | null) =>
  user ? String(user.user_id) : null;

const isSameUser = (a: JwtPayload | null, b: JwtPayload | null) =>
  userKey(a) === userKey(b) &&
  a?.username === b?.username &&
  a?.role === b?.role;

const listeners = new Set<Listener>();
let currentUser = decodeUser(parseTokens(readRaw()));

// Poziva se posle svake izmene tokena (u ovom ili drugom tabu). Keš upita pripada prijavljenom
// korisniku, pa se briše pre nego što React prikaže novog (ili nijednog) korisnika.
const update = () => {
  const nextUser = decodeUser(parseTokens(readRaw()));

  if (userKey(nextUser) !== userKey(currentUser)) {
    queryClient.clear();
  }

  // Osvežen token istog korisnika ne menja objekat, pa se komponente ne renderuju ponovo
  if (!isSameUser(currentUser, nextUser)) {
    currentUser = nextUser;
  }

  listeners.forEach((listener) => listener());
};

const handleStorage = (event: StorageEvent) => {
  if (event.key === STORAGE_KEY || event.key === null) {
    update();
  }
};

export const tokenStore = {
  /** Tokeni iz localStorage-a, uključujući one koje je u međuvremenu upisao drugi tab. */
  getTokens(): AuthTokens | null {
    return parseTokens(readRaw());
  },

  /** Prijavljeni korisnik (claim-ovi access tokena); stabilan objekat za useSyncExternalStore. */
  getUser(): JwtPayload | null {
    return currentUser;
  },

  setTokens(tokens: AuthTokens) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tokens));
    update();
  },

  clear() {
    localStorage.removeItem(STORAGE_KEY);
    update();
  },

  subscribe(listener: Listener) {
    if (listeners.size === 0) {
      window.addEventListener("storage", handleStorage);
    }
    listeners.add(listener);

    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        window.removeEventListener("storage", handleStorage);
      }
    };
  },
};
