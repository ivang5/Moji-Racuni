import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tokenStore } from "@/api/tokenStore";
import { AuthProvider } from "@/context/AuthContext";
import useAuth from "@/hooks/useAuth";
import { isNewUserState } from "@/lib/authNavigation";
import Login from "@/pages/Login";
import { obtainTokens, registerUser } from "@/services/authService";
import PrivateRoute from "@/utils/PrivateRoute";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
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
      <button type="button" onClick={logout}>
        Odjavi se
      </button>
    </>
  );
};

const renderApp = (entry: string) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <AuthProvider>
        <Routes>
          <Route element={<PrivateRoute />}>
            <Route path="*" element={<ProtectedPage />} />
          </Route>
          <Route path="prijava" element={<Login />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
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
    await logIn();

    expect(await screen.findByText("Stranica /")).toBeInTheDocument();
  });

  it("registracija vodi na početnu stranu sa pozdravom za novog korisnika", async () => {
    vi.mocked(registerUser).mockResolvedValue({
      id: 9,
      email: "qa@example.com",
      username: "qa_novi",
    } as Awaited<ReturnType<typeof registerUser>>);
    renderApp("/statistika");
    await screen.findByRole("heading", { name: "Prijavite se na svoj nalog" });

    fireEvent.click(screen.getByRole("tab", { name: "Registracija" }));
    type("Email", "qa@example.com");
    type("Korisničko ime", "qa_novi");
    type("Lozinka", "QaLozinka-2026");
    type("Ponovite lozinku", "QaLozinka-2026");
    fireEvent.click(screen.getByRole("button", { name: "Registruj se" }));

    expect(await screen.findByText("Stranica /")).toBeInTheDocument();
    expect(screen.getByText("Novi korisnik")).toBeInTheDocument();
  });

  it("prijavljen korisnik koji otvori /prijava ide na početnu stranu", async () => {
    tokenStore.setTokens(tokens());
    renderApp("/prijava");

    expect(await screen.findByText("Stranica /")).toBeInTheDocument();
  });
});
