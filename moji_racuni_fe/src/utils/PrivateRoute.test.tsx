import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/api/queryClient";
import { tokenStore } from "@/api/tokenStore";
import { AuthProvider } from "@/context/AuthContext";
import useAuth from "@/hooks/useAuth";
import { isNewUserState } from "@/lib/authNavigation";
import EmailVerification from "@/pages/EmailVerification";
import Login from "@/pages/Login";
import {
  blacklistRefreshToken,
  obtainTokens,
  registerUser,
  verifyEmail,
} from "@/services/authService";
import PrivateRoute from "@/utils/PrivateRoute";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/authService", () => ({
  obtainTokens: vi.fn(),
  registerUser: vi.fn(),
  verifyEmail: vi.fn(),
  resendVerificationEmail: vi.fn().mockResolvedValue(null),
  blacklistRefreshToken: vi.fn().mockResolvedValue(null),
}));

const base64url = (value: object) =>
  btoa(JSON.stringify(value))
    .replace(/=+$/, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

const tokens = (username = "qa_regular") => ({
  access: [
    base64url({ alg: "HS256", typ: "JWT" }),
    base64url({
      user_id: "5",
      username,
      role: "REGULAR",
      exp: Math.floor(Date.now() / 1000) + 1800,
      iat: Math.floor(Date.now() / 1000),
    }),
    "potpis",
  ].join("."),
  refresh: "refresh",
});

/** Zaštićena stranica: prikazuje svoju adresu i ima dugme za odjavu. */
const ProtectedPage = () => {
  const { logout } = useAuth();
  const { pathname, search, hash, state } = useLocation();
  return (
    <>
      <p>Stranica {pathname + search + hash}</p>
      {isNewUserState(state) && <p>Novi korisnik</p>}
      <button type="button" onClick={() => logout()}>
        Odjavi se
      </button>
      <button type="button" onClick={() => logout({ revoke: false })}>
        Odjava obrisanog naloga
      </button>
    </>
  );
};

// Isti QueryClient kao u aplikaciji: promena korisnika ga briše (tokenStore)
const renderApp = (entry: string) =>
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[entry]}>
        <AuthProvider>
          <Routes>
            <Route element={<PrivateRoute />}>
              <Route path="*" element={<ProtectedPage />} />
            </Route>
            <Route path="prijava" element={<Login />} />
            <Route path="potvrda-emaila" element={<EmailVerification />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const logIn = async () => {
  await screen.findByRole("heading", { name: "Prijavite se na svoj nalog" });
  type("Korisničko ime", "qa_regular");
  type("Lozinka", "QaLozinka-2026");
  fireEvent.click(screen.getByRole("button", { name: "Prijavi se" }));
};

beforeEach(() => {
  vi.mocked(obtainTokens).mockResolvedValue(tokens());
});

afterEach(() => {
  tokenStore.clear();
  vi.clearAllMocks();
});

describe("Povratak posle prijave", () => {
  it("neprijavljen korisnik se posle prijave vraća na traženu stranicu sa parametrima", async () => {
    renderApp("/statistika?od=2026-01-01&prikaz=racuni#tabela");

    await logIn();

    expect(
      await screen.findByText(
        "Stranica /statistika?od=2026-01-01&prikaz=racuni#tabela",
      ),
    ).toBeInTheDocument();
  });

  it("posle isteka sesije se vraća na stranicu na kojoj je bio", async () => {
    tokenStore.setTokens(tokens());
    renderApp("/racuni?q=mleko");
    expect(screen.getByText("Stranica /racuni?q=mleko")).toBeInTheDocument();

    act(() => tokenStore.clear());
    await logIn();

    expect(
      await screen.findByText("Stranica /racuni?q=mleko"),
    ).toBeInTheDocument();
  });

  it("posle odjave sledeća prijava vodi na početnu stranu", async () => {
    tokenStore.setTokens(tokens());
    renderApp("/racuni?q=mleko");

    fireEvent.click(screen.getByRole("button", { name: "Odjavi se" }));
    expect(blacklistRefreshToken).toHaveBeenCalledWith("refresh");
    await logIn();

    expect(await screen.findByText("Stranica /")).toBeInTheDocument();
  });

  it("odjava obrisanog naloga ne šalje refresh token na crnu listu i ne pamti stranicu", async () => {
    tokenStore.setTokens(tokens());
    renderApp("/profil");

    fireEvent.click(
      screen.getByRole("button", { name: "Odjava obrisanog naloga" }),
    );
    expect(tokenStore.getTokens()).toBeNull();
    expect(blacklistRefreshToken).not.toHaveBeenCalled();
    await logIn();

    expect(await screen.findByText("Stranica /")).toBeInTheDocument();
  });

  it("registracija ne prijavljuje korisnika: ostaje na prijavi i traži potvrdu email-a", async () => {
    vi.mocked(registerUser).mockResolvedValue({
      id: 9,
      email: "qa@example.com",
      username: "qa_novi",
      verificationEmailSent: true,
    } as Awaited<ReturnType<typeof registerUser>>);
    renderApp("/statistika");
    await screen.findByRole("heading", { name: "Prijavite se na svoj nalog" });

    fireEvent.click(screen.getByRole("tab", { name: "Registracija" }));
    type("Email", "qa@example.com");
    type("Korisničko ime", "qa_novi");
    type("Lozinka", "QaLozinka-2026");
    type("Ponovite lozinku", "QaLozinka-2026");
    fireEvent.click(screen.getByRole("button", { name: "Registruj se" }));

    expect(
      await screen.findByRole("heading", { name: "Proverite email" }),
    ).toBeInTheDocument();
    expect(obtainTokens).not.toHaveBeenCalled();
    expect(tokenStore.getTokens()).toBeNull();
  });

  it("prijava posle potvrde email-a vodi na početnu stranu sa pozdravom za novog korisnika", async () => {
    vi.mocked(verifyEmail).mockResolvedValue({
      username: "qa_novi",
      email: "qa@example.com",
      result: "verified",
    });
    vi.mocked(obtainTokens).mockResolvedValue(tokens("qa_novi"));
    renderApp("/potvrda-emaila?token=potpisan-token");

    await screen.findByRole("heading", { name: "Email adresa je potvrđena" });
    expect(screen.getByLabelText("Korisničko ime")).toHaveValue("qa_novi");
    type("Lozinka", "QaLozinka-2026");
    fireEvent.click(screen.getByRole("button", { name: "Prijavi se" }));

    // Prijava briše keš upita, a rezultat potvrde ostaje (token se ne šalje ponovo)
    expect(await screen.findByText("Stranica /")).toBeInTheDocument();
    expect(screen.getByText("Novi korisnik")).toBeInTheDocument();
    expect(verifyEmail).toHaveBeenCalledTimes(1);
  });

  it("prijavljen korisnik koji otvori /prijava ide na početnu stranu", async () => {
    tokenStore.setTokens(tokens());
    renderApp("/prijava");

    expect(await screen.findByText("Stranica /")).toBeInTheDocument();
  });
});
