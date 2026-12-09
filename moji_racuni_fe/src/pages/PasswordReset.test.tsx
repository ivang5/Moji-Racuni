import { StrictMode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import PasswordReset from "@/pages/PasswordReset";
import {
  checkPasswordResetLink,
  confirmPasswordReset,
} from "@/services/authService";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/authService", () => ({
  checkPasswordResetLink: vi.fn(),
  confirmPasswordReset: vi.fn(),
}));

afterEach(() => {
  vi.clearAllMocks();
});

const LINK = "/nova-lozinka#uid=Nw&token=d2x9a1-abc123";

const LoginPage = () => {
  const { state } = useLocation();
  return <p>Stranica za prijavu {JSON.stringify(state)}</p>;
};

const renderPage = (entry = LINK, auth: Partial<AuthContextValue> = {}) => {
  const value: AuthContextValue = {
    user: null,
    loggedOut: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    ...auth,
  };
  render(
    // StrictMode pokreće efekte dva puta: link se ipak proverava jednom
    <StrictMode>
      <QueryClientProvider client={new QueryClient()}>
        <AuthContext.Provider value={value}>
          <MemoryRouter initialEntries={[entry]}>
            <Routes>
              <Route path="/nova-lozinka" element={<PasswordReset />} />
              <Route path="/prijava" element={<LoginPage />} />
              <Route path="/" element={<p>Početna strana</p>} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>
    </StrictMode>,
  );
};

const apiError = (
  code:
    "TOKEN_EXPIRED" | "TOKEN_INVALID" | "VALIDATION_ERROR" | "NETWORK_ERROR",
  fieldErrors: Record<string, string[]> = {},
) =>
  new ApiError(code, {
    code,
    status: code === "NETWORK_ERROR" ? null : 400,
    fieldErrors,
  });

const validLink = () =>
  vi.mocked(checkPasswordResetLink).mockResolvedValue({ username: "qa_novi" });

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const fillPasswords = (password = "Nova-lozinka-456", repeat = password) => {
  type("Nova lozinka", password);
  type("Ponovite novu lozinku", repeat);
};

const save = () =>
  fireEvent.click(screen.getByRole("button", { name: "Sačuvaj lozinku" }));

describe("Nova lozinka", () => {
  it("proverava link iz fragmenta jednom i nudi formu za nalog iz linka", async () => {
    validLink();
    renderPage();

    expect(screen.getByText("Proveravamo link...")).toBeInTheDocument();
    const password = await screen.findByLabelText("Nova lozinka");
    expect(password).toHaveFocus();
    expect(password).toHaveAttribute("autocomplete", "new-password");
    expect(checkPasswordResetLink).toHaveBeenCalledTimes(1);
    expect(vi.mocked(checkPasswordResetLink).mock.calls[0]?.[0]).toEqual({
      uid: "Nw",
      token: "d2x9a1-abc123",
    });
    expect(screen.getByText(/Unesite novu lozinku za nalog/)).toHaveTextContent(
      "qa_novi",
    );
    // Menadžer lozinki čuva novu lozinku uz korisničko ime
    expect(
      document.querySelector('input[autocomplete="username"]'),
    ).toHaveValue("qa_novi");
    expect(password).toHaveAccessibleDescription(
      expect.stringContaining("Najmanje 8 znakova."),
    );
  });

  it("čuva lozinku, javlja uspeh i vodi na prijavu sa korisničkim imenom", async () => {
    validLink();
    vi.mocked(confirmPasswordReset).mockResolvedValue({ username: "qa_novi" });
    renderPage();

    await screen.findByLabelText("Nova lozinka");
    fillPasswords();
    save();

    expect(await screen.findByText(/Stranica za prijavu/)).toHaveTextContent(
      '{"resetUsername":"qa_novi"}',
    );
    expect(vi.mocked(confirmPasswordReset).mock.calls[0]?.[0]).toEqual({
      uid: "Nw",
      token: "d2x9a1-abc123",
      password: "Nova-lozinka-456",
    });
    expect(toast.success).toHaveBeenCalledWith(
      "Lozinka je promenjena. Prijavite se novom lozinkom.",
    );
  });

  it("različite lozinke daju grešku bez zahteva", async () => {
    validLink();
    renderPage();

    await screen.findByLabelText("Nova lozinka");
    fillPasswords("Nova-lozinka-456", "Druga-lozinka-789");
    save();

    await waitFor(() =>
      expect(
        screen.getByLabelText("Ponovite novu lozinku"),
      ).toHaveAccessibleDescription("Lozinke moraju biti iste!"),
    );
    expect(confirmPasswordReset).not.toHaveBeenCalled();
  });

  it("slaba lozinka: poruke sa BE-a su uz polje, a forma ostaje", async () => {
    validLink();
    vi.mocked(confirmPasswordReset).mockRejectedValue(
      apiError("VALIDATION_ERROR", {
        password: ["Ova lozinka sadrži samo cifre."],
      }),
    );
    renderPage();

    await screen.findByLabelText("Nova lozinka");
    fillPasswords("12345678");
    save();

    await waitFor(() =>
      expect(screen.getByLabelText("Nova lozinka")).toHaveAccessibleDescription(
        expect.stringContaining("Ova lozinka sadrži samo cifre."),
      ),
    );
    expect(screen.getByLabelText("Nova lozinka")).toHaveFocus();
  });

  it("istekao link: poruka i link za nov zahtev", async () => {
    vi.mocked(checkPasswordResetLink).mockRejectedValue(
      apiError("TOKEN_EXPIRED"),
    );
    renderPage();

    const heading = await screen.findByRole("heading", {
      name: "Link je istekao",
    });
    expect(heading).toHaveFocus();
    expect(
      screen.getByRole("link", { name: "Zatraži nov link" }),
    ).toHaveAttribute("href", "/zaboravljena-lozinka");
    expect(
      screen.getByRole("link", { name: "Nazad na prijavu" }),
    ).toHaveAttribute("href", "/prijava");
    expect(screen.queryByLabelText("Nova lozinka")).not.toBeInTheDocument();
  });

  it.each([
    ["iskorišćen", apiError("TOKEN_INVALID")],
    ["nepotpun", apiError("VALIDATION_ERROR", { uid: ["Polje je obavezno."] })],
  ])("%s link: poruka da link nije ispravan", async (_, error) => {
    vi.mocked(checkPasswordResetLink).mockRejectedValue(error);
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Link nije ispravan" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/već iskorišćen/)).toBeInTheDocument();
  });

  it("link bez uid-a ili tokena se ne šalje BE-u", () => {
    renderPage("/nova-lozinka?uid=Nw&token=d2x9a1-abc123");

    expect(
      screen.getByRole("heading", { name: "Link nije ispravan" }),
    ).toBeInTheDocument();
    expect(checkPasswordResetLink).not.toHaveBeenCalled();
  });

  it("link koji prestane da važi dok je forma otvorena prikazuje poruku", async () => {
    validLink();
    vi.mocked(confirmPasswordReset).mockRejectedValue(
      apiError("TOKEN_EXPIRED"),
    );
    renderPage();

    await screen.findByLabelText("Nova lozinka");
    fillPasswords();
    save();

    expect(
      await screen.findByRole("heading", { name: "Link je istekao" }),
    ).toHaveFocus();
  });

  it("greška mreže pri proveri nudi ponovni pokušaj", async () => {
    vi.mocked(checkPasswordResetLink)
      .mockRejectedValueOnce(apiError("NETWORK_ERROR"))
      .mockResolvedValueOnce({ username: "qa_novi" });
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Provera linka nije uspela" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pokušaj ponovo" }));

    expect(await screen.findByLabelText("Nova lozinka")).toBeInTheDocument();
    expect(checkPasswordResetLink).toHaveBeenCalledTimes(2);
  });

  it("prijavljen korisnik ide na početnu", () => {
    renderPage(LINK, {
      user: { user_id: "7", username: "qa", role: "REGULAR", exp: 0, iat: 0 },
    });

    expect(screen.getByText("Početna strana")).toBeInTheDocument();
    expect(checkPasswordResetLink).not.toHaveBeenCalled();
  });
});
