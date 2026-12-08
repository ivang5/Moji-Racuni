import { StrictMode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import EmailVerification from "@/pages/EmailVerification";
import { resendVerificationEmail, verifyEmail } from "@/services/authService";
import type { EmailVerificationResult } from "@/types/api";

vi.mock("@/services/authService", () => ({
  verifyEmail: vi.fn(),
  resendVerificationEmail: vi.fn().mockResolvedValue(null),
}));

afterEach(() => {
  vi.clearAllMocks();
});

const LOGGED_IN = {
  user_id: "7",
  username: "qa_korisnik",
  role: "REGULAR",
  exp: 0,
  iat: 0,
} as const;

const renderPage = (
  entry = "/potvrda-emaila?token=potpisan-token",
  auth: Partial<AuthContextValue> = {},
) => {
  const value: AuthContextValue = {
    user: null,
    loggedOut: false,
    login: vi.fn().mockResolvedValue(undefined),
    register: vi.fn(),
    logout: vi.fn(),
    ...auth,
  };
  render(
    // StrictMode pokreće efekte dva puta: token se ipak šalje jednom
    <StrictMode>
      <QueryClientProvider client={new QueryClient()}>
        <AuthContext.Provider value={value}>
          <MemoryRouter initialEntries={[entry]}>
            <Routes>
              <Route path="/potvrda-emaila" element={<EmailVerification />} />
              <Route path="*" element={<p>Druga stranica</p>} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>
    </StrictMode>,
  );
  return value;
};

const verified = (
  result: EmailVerificationResult["result"],
  email = "qa@example.com",
) =>
  vi.mocked(verifyEmail).mockResolvedValue({
    username: "qa_novi",
    email,
    result,
  });

const tokenError = (code: "TOKEN_EXPIRED" | "TOKEN_INVALID" | "EMAIL_TAKEN") =>
  vi.mocked(verifyEmail).mockRejectedValue(
    new ApiError(code, {
      code,
      status: code === "EMAIL_TAKEN" ? 409 : 400,
      detail:
        code === "EMAIL_TAKEN"
          ? "Ova email adresa je u međuvremenu iskorišćena za drugi nalog."
          : "",
    }),
  );

describe("Potvrda email adrese", () => {
  it("šalje token jednom i posle potvrde nudi prijavu sa popunjenim imenom", async () => {
    verified("verified");
    renderPage();

    expect(screen.getByText("Potvrđujemo email adresu...")).toBeInTheDocument();
    const heading = await screen.findByRole("heading", {
      name: "Email adresa je potvrđena",
    });
    expect(heading).toHaveFocus();
    expect(verifyEmail).toHaveBeenCalledTimes(1);
    expect(vi.mocked(verifyEmail).mock.calls[0]?.[0]).toBe("potpisan-token");
    expect(
      screen.getByText(/je potvrđena\. Prijavite se lozinkom\./),
    ).toHaveTextContent("qa@example.com");
    expect(screen.getByLabelText("Korisničko ime")).toHaveValue("qa_novi");
  });

  it("ponovo otvoren link kaže da je adresa već potvrđena", async () => {
    verified("already_verified");
    renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "Email adresa je već potvrđena",
      }),
    ).toBeInTheDocument();
  });

  it("prijavljen korisnik posle potvrde nove adrese ide na Profil (bez forme za prijavu)", async () => {
    verified("email_changed", "novo@example.com");
    renderPage(undefined, { user: LOGGED_IN });

    expect(
      await screen.findByRole("heading", {
        name: "Nova email adresa je potvrđena",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Nalog sada koristi adresu/)).toHaveTextContent(
      "novo@example.com",
    );
    expect(screen.getByRole("link", { name: "Na profil" })).toHaveAttribute(
      "href",
      "/profil",
    );
    expect(screen.queryByLabelText("Lozinka")).not.toBeInTheDocument();
  });

  it("istekao link nudi nov link na unetu adresu", async () => {
    tokenError("TOKEN_EXPIRED");
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Link je istekao" }),
    ).toHaveFocus();

    fireEvent.change(screen.getByLabelText("Email adresa naloga"), {
      target: { value: "qa@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Pošalji nov link" }));

    // BE odgovara isto i za nepostojeći nalog, pa ni poruka ne tvrdi da je link poslat
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Ako nalog sa ovom adresom postoji i nije potvrđen, poslali smo nov link.",
      ),
    );
    expect(vi.mocked(resendVerificationEmail).mock.calls[0]?.[0]).toEqual({
      email: "qa@example.com",
    });
  });

  it("nevalidna adresa u formi za nov link se ne šalje", async () => {
    tokenError("TOKEN_EXPIRED");
    renderPage();
    await screen.findByRole("heading", { name: "Link je istekao" });

    fireEvent.change(screen.getByLabelText("Email adresa naloga"), {
      target: { value: "qa" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Pošalji nov link" }));

    await waitFor(() =>
      expect(
        screen.getByLabelText("Email adresa naloga"),
      ).toHaveAccessibleDescription("Email nije validan!"),
    );
    expect(resendVerificationEmail).not.toHaveBeenCalled();
  });

  it("neispravan link", async () => {
    tokenError("TOKEN_INVALID");
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Link nije ispravan" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email adresa naloga")).toBeInTheDocument();
  });

  it("link bez tokena se ne šalje BE-u", () => {
    renderPage("/potvrda-emaila");

    expect(
      screen.getByRole("heading", { name: "Link nije ispravan" }),
    ).toBeInTheDocument();
    expect(verifyEmail).not.toHaveBeenCalled();
  });

  it("nova adresa koju je u međuvremenu uzeo drugi nalog", async () => {
    tokenError("EMAIL_TAKEN");
    renderPage(undefined, { user: LOGGED_IN });

    expect(
      await screen.findByRole("heading", { name: "Adresa je zauzeta" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Ova email adresa je u međuvremenu iskorišćena za drugi nalog.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Na profil" })).toBeInTheDocument();
  });

  it("mrežna greška nudi ponovni pokušaj", async () => {
    vi.mocked(verifyEmail)
      .mockRejectedValueOnce(new ApiError("Network", { code: "NETWORK_ERROR" }))
      .mockResolvedValueOnce({
        username: "qa_novi",
        email: "qa@example.com",
        result: "verified",
      });
    renderPage();

    await screen.findByRole("heading", { name: "Potvrda nije uspela" });
    fireEvent.click(screen.getByRole("button", { name: "Pokušaj ponovo" }));

    expect(
      await screen.findByRole("heading", { name: "Email adresa je potvrđena" }),
    ).toBeInTheDocument();
    expect(verifyEmail).toHaveBeenCalledTimes(2);
  });
});
