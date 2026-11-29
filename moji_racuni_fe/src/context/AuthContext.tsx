import {
  createContext,
  useCallback,
  useMemo,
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
import type { JwtPayload, RegistrationInput } from "../types/api";

export type AuthContextValue = {
  user: JwtPayload | null;
  /** Baca ApiError (401 za pogrešne podatke, 429 za previše pokušaja). */
  login: (username: string, password: string) => Promise<void>;
  /** Registracija pa prijava; baca ApiError (400 sa greškama po poljima, 409, 429). */
  register: (input: RegistrationInput) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export default AuthContext;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const navigate = useNavigate();
  // Korisnik se menja zajedno sa tokenima (prijava, odjava, neuspešan refresh, drugi tab)
  const user = useSyncExternalStore(tokenStore.subscribe, tokenStore.getUser);

  const login = useCallback(
    async (username: string, password: string) => {
      tokenStore.setTokens(await obtainTokens(username, password));
      navigate("/");
    },
    [navigate],
  );

  const register = useCallback(
    async (input: RegistrationInput) => {
      await registerUser(input);
      await login(input.username, input.password);
    },
    [login],
  );

  const logout = useCallback(() => {
    const refresh = tokenStore.getTokens()?.refresh;
    tokenStore.clear();
    // Ishod se ne čeka: korisnik je odjavljen i ako poništavanje refresh tokena ne uspe
    if (refresh) {
      blacklistRefreshToken(refresh).catch(() => undefined);
    }
    navigate("/prijava");
  }, [navigate]);

  const value = useMemo(
    () => ({ user, login, register, logout }),
    [user, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
