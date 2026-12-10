import {
  createContext,
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router";
import { tokenStore } from "../api/tokenStore";
import {
  blacklistRefreshToken,
  obtainTokens,
  registerUser,
} from "../services/authService";
import type {
  JwtPayload,
  LoginInput,
  RegistrationInput,
  RegistrationResult,
} from "../types/api";

type LogoutOptions = {
  /**
   * false: sesija je već poništena na serveru (obrisan nalog), pa se refresh token ne šalje na crnu
   * listu; BE bi ga tada ponovo upisao u bazu.
   */
  revoke?: boolean;
};

export type AuthContextValue = {
  user: JwtPayload | null;
  /**
   * Korisnik se odjavio sam (ne zbog isteka sesije) i još se nije ponovo prijavio: /prijava se tada
   * otvara bez stranice za povratak posle prijave.
   */
  loggedOut: boolean;
  /**
   * Prijava; dalje preusmerava stranica /prijava kada vidi prijavljenog korisnika.
   * Baca ApiError (401 za pogrešne podatke, 403 EMAIL_NOT_VERIFIED za nepotvrđenu email adresu uz
   * tačnu lozinku, 429 za previše pokušaja).
   */
  login: (input: LoginInput) => Promise<void>;
  /**
   * Registracija: nalog sa nepotvrđenom email adresom, bez prijave (prijava je moguća posle potvrde
   * linkom iz email-a). Baca ApiError kada registracija ne uspe (400 sa greškama po poljima, 429).
   */
  register: (input: RegistrationInput) => Promise<RegistrationResult>;
  logout: (options?: LogoutOptions) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export default AuthContext;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const navigate = useNavigate();
  // Korisnik se menja zajedno sa tokenima (prijava, odjava, neuspešan refresh, drugi tab)
  const user = useSyncExternalStore(tokenStore.subscribe, tokenStore.getUser);
  const [loggedOut, setLoggedOut] = useState(false);
  // Prijava (i u drugom tabu) briše oznaku odjave
  if (user && loggedOut) {
    setLoggedOut(false);
  }

  // Posle prijave se ne poziva navigate: korisnik se pojavljuje u renderu pre promene adrese, pa bi
  // preusmerenje stranice /prijava (Navigate) ionako odredilo gde se ide
  const login = useCallback(async (input: LoginInput) => {
    tokenStore.setTokens(await obtainTokens(input));
  }, []);

  const register = useCallback(
    (input: RegistrationInput) => registerUser(input),
    [],
  );

  const logout = useCallback(
    ({ revoke = true }: LogoutOptions = {}) => {
      const refresh = tokenStore.getTokens()?.refresh;
      // U istom renderu u kom korisnik nestaje, pa PrivateRoute ne pamti stranicu za povratak
      setLoggedOut(true);
      tokenStore.clear();
      // Ishod se ne čeka: korisnik je odjavljen i ako poništavanje refresh tokena ne uspe
      if (refresh && revoke) {
        blacklistRefreshToken(refresh).catch(() => undefined);
      }
      navigate("/prijava");
    },
    [navigate],
  );

  const value = useMemo(
    () => ({ user, loggedOut, login, register, logout }),
    [user, loggedOut, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
