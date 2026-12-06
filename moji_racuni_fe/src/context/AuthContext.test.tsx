import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import { tokenStore } from "@/api/tokenStore";
import { AuthProvider, type AuthContextValue } from "@/context/AuthContext";
import useAuth from "@/hooks/useAuth";
import {
  blacklistRefreshToken,
  obtainTokens,
  registerUser,
} from "@/services/authService";

vi.mock("@/services/authService", () => ({
  obtainTokens: vi.fn(),
  registerUser: vi.fn(),
  blacklistRefreshToken: vi.fn().mockResolvedValue(null),
}));

const base64url = (value: object) =>
  btoa(JSON.stringify(value))
    .replace(/=+$/, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

const accessToken = (username: string) =>
  [
    base64url({ alg: "HS256", typ: "JWT" }),
    base64url({
      user_id: "5",
      username,
      role: "REGULAR",
      exp: Math.floor(Date.now() / 1000) + 1800,
      iat: Math.floor(Date.now() / 1000),
    }),
    "potpis",
  ].join(".");

const renderAuth = (entry = "/prijava") => {
  const auth: { current: AuthContextValue | null } = { current: null };
  const Capture = () => {
    auth.current = useAuth();
    return null;
  };
  render(
    <MemoryRouter initialEntries={[entry]}>
      <AuthProvider>
        <Capture />
        <Routes>
          <Route path="/prijava" element={<p>Prijava</p>} />
          <Route path="/" element={<p>Početna strana</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
  return auth as { current: AuthContextValue };
};

afterEach(() => {
  tokenStore.clear();
  vi.clearAllMocks();
});

describe("AuthContext", () => {
  // Preusmerenje posle prijave radi stranica /prijava (vidi PrivateRoute.test.tsx)
  it("login čuva tokene i ne menja stranu", async () => {
    vi.mocked(obtainTokens).mockResolvedValue({
      access: accessToken("qa_regular"),
      refresh: "refresh",
    });
    const auth = renderAuth();

    await act(() =>
      auth.current.login({ username: "qa_regular", password: "tajna" }),
    );

    expect(obtainTokens).toHaveBeenCalledWith({
      username: "qa_regular",
      password: "tajna",
    });
    expect(auth.current.user?.username).toBe("qa_regular");
    expect(screen.getByText("Prijava")).toBeInTheDocument();
  });

  it("login prosleđuje ApiError i ne menja stranu", async () => {
    const error = new ApiError("Unauthorized", {
      code: "AUTHENTICATION_FAILED",
      status: 401,
    });
    vi.mocked(obtainTokens).mockRejectedValueOnce(error);
    const auth = renderAuth();

    await expect(
      auth.current.login({ username: "qa", password: "x" }),
    ).rejects.toBe(error);
    expect(auth.current.user).toBeNull();
    expect(screen.getByText("Prijava")).toBeInTheDocument();
  });

  it("register pravi nalog pa prijavljuje korisnika", async () => {
    vi.mocked(obtainTokens).mockResolvedValue({
      access: accessToken("qa_novi"),
      refresh: "refresh",
    });
    const auth = renderAuth();
    const input = {
      email: "qa@example.com",
      username: "qa_novi",
      password: "QaLozinka-2026",
    };

    let result: { loggedIn: boolean } | undefined;
    await act(async () => {
      result = await auth.current.register(input);
    });

    expect(registerUser).toHaveBeenCalledWith(input);
    expect(obtainTokens).toHaveBeenCalledWith({
      username: "qa_novi",
      password: "QaLozinka-2026",
    });
    expect(result).toEqual({ loggedIn: true });
    expect(auth.current.user?.username).toBe("qa_novi");
  });

  it("greška registracije se prosleđuje bez pokušaja prijave", async () => {
    const error = new ApiError("Podaci nisu ispravni.", {
      code: "VALIDATION_ERROR",
      status: 400,
      fieldErrors: { username: ["Korisničko ime je zauzeto."] },
    });
    vi.mocked(registerUser).mockRejectedValueOnce(error);
    const auth = renderAuth();

    await expect(
      auth.current.register({
        email: "qa@example.com",
        username: "qa_regular",
        password: "QaLozinka-2026",
      }),
    ).rejects.toBe(error);
    expect(obtainTokens).not.toHaveBeenCalled();
  });

  it("neuspešna prijava posle registracije vraća loggedIn: false", async () => {
    vi.mocked(obtainTokens).mockRejectedValueOnce(
      new ApiError("Throttled", { code: "THROTTLED", status: 429 }),
    );
    const auth = renderAuth();

    const result = await auth.current.register({
      email: "qa@example.com",
      username: "qa_novi",
      password: "QaLozinka-2026",
    });

    expect(result).toEqual({ loggedIn: false });
    expect(auth.current.user).toBeNull();
  });

  it("logout briše tokene, vodi na prijavu i označava odjavu do sledeće prijave", async () => {
    vi.mocked(obtainTokens).mockResolvedValue({
      access: accessToken("qa_regular"),
      refresh: "refresh",
    });
    tokenStore.setTokens({
      access: accessToken("qa_regular"),
      refresh: "refresh-1",
    });
    const auth = renderAuth("/");
    expect(auth.current.loggedOut).toBe(false);

    act(() => auth.current.logout());

    expect(auth.current.user).toBeNull();
    expect(auth.current.loggedOut).toBe(true);
    expect(blacklistRefreshToken).toHaveBeenCalledWith("refresh-1");
    expect(screen.getByText("Prijava")).toBeInTheDocument();

    await act(() =>
      auth.current.login({ username: "qa_regular", password: "tajna" }),
    );

    expect(auth.current.loggedOut).toBe(false);
  });

  it("istek sesije nije odjava", () => {
    tokenStore.setTokens({
      access: accessToken("qa_regular"),
      refresh: "refresh",
    });
    const auth = renderAuth("/");

    act(() => tokenStore.clear());

    expect(auth.current.user).toBeNull();
    expect(auth.current.loggedOut).toBe(false);
  });
});
