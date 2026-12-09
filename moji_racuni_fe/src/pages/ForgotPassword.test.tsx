import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import ForgotPassword from "@/pages/ForgotPassword";
import { requestPasswordReset } from "@/services/authService";

vi.mock("@/services/authService", () => ({
  requestPasswordReset: vi.fn().mockResolvedValue(null),
}));

afterEach(() => {
  vi.clearAllMocks();
});

const renderPage = (auth: Partial<AuthContextValue> = {}) => {
  const value: AuthContextValue = {
    user: null,
    loggedOut: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    ...auth,
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthContext.Provider value={value}>
        <MemoryRouter initialEntries={["/zaboravljena-lozinka"]}>
          <Routes>
            <Route path="/zaboravljena-lozinka" element={<ForgotPassword />} />
            <Route path="/prijava" element={<p>Stranica za prijavu</p>} />
            <Route path="/" element={<p>Početna strana</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
};

const typeEmail = (value: string) =>
  fireEvent.change(screen.getByLabelText("Email adresa"), {
    target: { value },
  });

const submit = () =>
  fireEvent.click(screen.getByRole("button", { name: "Pošalji link" }));

describe("Zaboravljena lozinka", () => {
  it("fokusira polje za email i ima link nazad na prijavu", () => {
    renderPage();

    expect(
      screen.getByRole("heading", { name: "Zaboravljena lozinka" }),
    ).toBeInTheDocument();
    const email = screen.getByLabelText("Email adresa");
    expect(email).toHaveFocus();
    expect(email).toHaveAttribute("autocomplete", "email");
    expect(
      screen.getByRole("link", { name: "Nazad na prijavu" }),
    ).toHaveAttribute("href", "/prijava");
  });

  it("prazna i neispravna adresa daju grešku uz polje bez zahteva", async () => {
    renderPage();

    submit();
    const email = screen.getByLabelText("Email adresa");
    await waitFor(() =>
      expect(email).toHaveAccessibleDescription("Email ne može biti prazan!"),
    );

    typeEmail("nije-adresa");
    submit();
    await waitFor(() =>
      expect(email).toHaveAccessibleDescription("Email nije validan!"),
    );
    expect(requestPasswordReset).not.toHaveBeenCalled();
  });

  it("posle slanja kaže da je link poslat ako nalog postoji, a forma ostaje popunjena", async () => {
    renderPage();

    typeEmail(" qa@example.com ");
    submit();

    const heading = await screen.findByRole("heading", {
      name: "Proverite email",
    });
    expect(heading).toHaveFocus();
    expect(vi.mocked(requestPasswordReset).mock.calls[0]?.[0]).toEqual({
      email: "qa@example.com",
    });
    expect(
      screen.getByText(/poslali smo na nju link za novu lozinku/),
    ).toHaveTextContent(
      "Ako postoji nalog sa adresom qa@example.com, poslali smo na nju link za novu lozinku.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Pošalji ponovo" }));

    const email = screen.getByLabelText("Email adresa");
    expect(email).toHaveValue("qa@example.com");
    expect(email).toHaveFocus();
  });

  it("greška pri slanju (npr. previše zahteva) se prikazuje ispod polja", async () => {
    vi.mocked(requestPasswordReset).mockRejectedValueOnce(
      new ApiError("THROTTLED", {
        code: "THROTTLED",
        status: 429,
        detail: "Previše zahteva, pokušajte ponovo za 120 s.",
      }),
    );
    renderPage();

    typeEmail("qa@example.com");
    submit();

    expect(
      await screen.findByText("Previše zahteva, pokušajte ponovo za 120 s."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Proverite email" }),
    ).not.toBeInTheDocument();
  });

  it("prijavljen korisnik ide na početnu", () => {
    renderPage({
      user: {
        user_id: "7",
        username: "qa",
        role: "REGULAR",
        exp: 0,
        iat: 0,
      },
    });

    expect(screen.getByText("Početna strana")).toBeInTheDocument();
  });
});
