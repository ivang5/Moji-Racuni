import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  type InitialEntry,
} from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import Login from "@/pages/Login";
import { resendVerificationEmail } from "@/services/authService";
import type { RegistrationResult } from "@/types/api";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/authService", () => ({
  resendVerificationEmail: vi.fn().mockResolvedValue(null),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

const registration = (
  overrides: Partial<RegistrationResult> = {},
): RegistrationResult => ({
  id: 9,
  username: "qa_novi",
  email: "qa@example.com",
  role: "REGULAR",
  date_joined: "2026-12-08T18:00:00+01:00",
  is_active: true,
  emailVerified: false,
  pendingEmail: "",
  verificationEmailSent: true,
  ...overrides,
});

const CurrentPage = () => {
  const { pathname, search } = useLocation();
  return <p>Stranica {pathname + search}</p>;
};

const renderLogin = (
  auth: Partial<AuthContextValue> = {},
  entry: InitialEntry = "/prijava",
) => {
  const value: AuthContextValue = {
    user: null,
    loggedOut: false,
    login: vi.fn().mockResolvedValue(undefined),
    register: vi.fn().mockResolvedValue(registration()),
    logout: vi.fn(),
    ...auth,
  };
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={value}>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route path="/prijava" element={<Login />} />
            <Route path="/" element={<p>Početna strana</p>} />
            <Route path="*" element={<CurrentPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  return value;
};

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const validationError = (fieldErrors: Record<string, string[]>) =>
  new ApiError("Podaci nisu ispravni.", {
    code: "VALIDATION_ERROR",
    status: 400,
    detail: "Podaci nisu ispravni.",
    fieldErrors,
  });

const openRegistration = () =>
  fireEvent.click(screen.getByRole("tab", { name: "Registracija" }));

describe("Prijava", () => {
  it("fokusira korisničko ime i ima autocomplete atribute", () => {
    renderLogin();

    const username = screen.getByLabelText("Korisničko ime");
    expect(username).toHaveFocus();
    expect(username).toHaveAttribute("autocomplete", "username");
    expect(screen.getByLabelText("Lozinka")).toHaveAttribute(
      "autocomplete",
      "current-password",
    );
  });

  it("ima link za zaboravljenu lozinku", () => {
    renderLogin();

    expect(
      screen.getByRole("link", { name: "Zaboravili ste lozinku?" }),
    ).toHaveAttribute("href", "/zaboravljena-lozinka");
  });

  it("ima link na stranicu o podacima", () => {
    renderLogin();

    expect(screen.getByRole("link", { name: "O podacima" })).toHaveAttribute(
      "href",
      "/podaci",
    );
  });

  it("posle nove lozinke popunjava korisničko ime i fokusira lozinku", () => {
    renderLogin(
      {},
      { pathname: "/prijava", state: { resetUsername: "qa_novi" } },
    );

    expect(screen.getByLabelText("Korisničko ime")).toHaveValue("qa_novi");
    expect(screen.getByLabelText("Lozinka")).toHaveFocus();
  });

  it("prazna forma prikazuje greške uz polja i ne šalje zahtev", async () => {
    const { login } = renderLogin();

    fireEvent.click(screen.getByRole("button", { name: "Prijavi se" }));

    const username = screen.getByLabelText("Korisničko ime");
    await waitFor(() =>
      expect(username).toHaveAttribute("aria-invalid", "true"),
    );
    expect(username).toHaveAccessibleDescription(
      "Korisničko ime ne može biti prazno!",
    );
    expect(screen.getByLabelText("Lozinka")).toHaveAccessibleDescription(
      "Lozinka ne može biti prazna!",
    );
    expect(login).not.toHaveBeenCalled();
  });

  it("šalje korisničko ime (bez razmaka na krajevima) i lozinku", async () => {
    const { login } = renderLogin();

    type("Korisničko ime", " qa_regular ");
    type("Lozinka", "QaLozinka-2026");
    fireEvent.click(screen.getByRole("button", { name: "Prijavi se" }));

    await waitFor(() =>
      expect(login).toHaveBeenCalledWith({
        username: "qa_regular",
        password: "QaLozinka-2026",
      }),
    );
  });

  it("pogrešni podaci daju poruku sa BE-a ispod forme", async () => {
    renderLogin({
      login: vi.fn().mockRejectedValue(
        new ApiError("Unauthorized", {
          code: "AUTHENTICATION_FAILED",
          status: 401,
          detail: "Pogrešno korisničko ime ili lozinka.",
        }),
      ),
    });

    type("Korisničko ime", "qa_regular");
    type("Lozinka", "pogresna");
    fireEvent.click(screen.getByRole("button", { name: "Prijavi se" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Pogrešno korisničko ime ili lozinka.",
    );
  });

  it("mrežna greška daje rezervnu poruku", async () => {
    renderLogin({
      login: vi
        .fn()
        .mockRejectedValue(
          new ApiError("Failed to fetch", { code: "NETWORK_ERROR" }),
        ),
    });

    type("Korisničko ime", "qa_regular");
    type("Lozinka", "tajna");
    fireEvent.click(screen.getByRole("button", { name: "Prijavi se" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Došlo je do greške, pokušajte ponovo za nekoliko minuta.",
    );
  });

  it("nepotvrđen email: obaveštenje i nov link po korisničkom imenu", async () => {
    renderLogin({
      login: vi.fn().mockRejectedValue(
        new ApiError("Forbidden", {
          code: "EMAIL_NOT_VERIFIED",
          status: 403,
          detail: "Email adresa nije potvrđena.",
        }),
      ),
    });

    type("Korisničko ime", " qa_novi ");
    type("Lozinka", "QaLozinka-2026");
    fireEvent.click(screen.getByRole("button", { name: "Prijavi se" }));

    const notice = await screen.findByRole("alert");
    expect(notice).toHaveTextContent("Email adresa nije potvrđena");
    expect(notice).toHaveTextContent(
      "Otvorite link koji smo poslali na email adresu naloga",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Pošalji link ponovo" }),
    );

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Poslali smo nov link na email adresu naloga.",
      ),
    );
    expect(vi.mocked(resendVerificationEmail).mock.calls[0]?.[0]).toEqual({
      username: "qa_novi",
    });
    // Dugme za nov link je van forme: klik ne šalje ponovo prijavu
    expect(
      screen.getByRole("button", { name: "Pošalji link ponovo" }),
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("dugme prikazuje i sakriva lozinku", () => {
    renderLogin();
    const password = screen.getByLabelText("Lozinka");
    const toggle = screen.getByRole("button", { name: "Prikaži lozinku" });

    expect(password).toHaveAttribute("type", "password");
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(toggle);
    expect(password).toHaveAttribute("type", "text");
    expect(toggle).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(toggle);
    expect(password).toHaveAttribute("type", "password");
  });

  it("prijavljen korisnik se preusmerava na početnu stranu", () => {
    renderLogin({
      user: {
        user_id: "1",
        username: "qa_regular",
        role: "REGULAR",
        exp: 0,
        iat: 0,
      },
    });

    expect(screen.getByText("Početna strana")).toBeInTheDocument();
  });

  it("prijavljen korisnik ide na stranicu sa koje je poslat na prijavu", () => {
    renderLogin(
      {
        user: {
          user_id: "1",
          username: "qa_regular",
          role: "REGULAR",
          exp: 0,
          iat: 0,
        },
      },
      {
        pathname: "/prijava",
        state: { from: { pathname: "/racuni", search: "?q=mleko", hash: "" } },
      },
    );

    expect(screen.getByText("Stranica /racuni?q=mleko")).toBeInTheDocument();
  });
});

describe("Registracija", () => {
  it("upućuje na stranicu o podacima pre registracije", () => {
    renderLogin();
    openRegistration();

    expect(
      screen.getByRole("link", {
        name: "šta aplikacija čuva i ko vidi podatke",
      }),
    ).toHaveAttribute("href", "/podaci");
  });

  it("prikazuje pravila za lozinku i sve greške odjednom", async () => {
    const { register } = renderLogin();
    openRegistration();

    expect(screen.getByLabelText("Lozinka")).toHaveAccessibleDescription(
      /Najmanje 8 znakova/,
    );

    type("Email", "qa");
    type("Korisničko ime", "ab");
    type("Lozinka", "jedna");
    type("Ponovite lozinku", "druga");
    fireEvent.click(screen.getByRole("button", { name: "Registruj se" }));

    await waitFor(() =>
      expect(screen.getByLabelText("Email")).toHaveAccessibleDescription(
        "Email nije validan!",
      ),
    );
    expect(screen.getByLabelText("Korisničko ime")).toHaveAccessibleDescription(
      /Korisničko ime je previše kratko!/,
    );
    expect(
      screen.getByLabelText("Ponovite lozinku"),
    ).toHaveAccessibleDescription("Lozinke moraju biti iste!");
    expect(register).not.toHaveBeenCalled();
  });

  it("šalje email, korisničko ime i lozinku (bez ponovljene lozinke)", async () => {
    const { register } = renderLogin();
    openRegistration();

    type("Email", "qa@example.com");
    type("Korisničko ime", "qa_novi");
    type("Lozinka", "QaLozinka-2026");
    type("Ponovite lozinku", "QaLozinka-2026");
    fireEvent.click(screen.getByRole("button", { name: "Registruj se" }));

    await waitFor(() =>
      expect(register).toHaveBeenCalledWith({
        email: "qa@example.com",
        username: "qa_novi",
        password: "QaLozinka-2026",
      }),
    );
  });

  it("greške sa BE-a prikazuje uz polja i fokusira prvo", async () => {
    renderLogin({
      register: vi.fn().mockRejectedValue(
        validationError({
          username: ["Korisničko ime je zauzeto."],
          password: ["Lozinka je previše kratka.", "Lozinka je previše česta."],
        }),
      ),
    });
    openRegistration();

    type("Email", "qa@example.com");
    type("Korisničko ime", "qa_regular");
    type("Lozinka", "lozinka");
    type("Ponovite lozinku", "lozinka");
    fireEvent.click(screen.getByRole("button", { name: "Registruj se" }));

    const username = screen.getByLabelText("Korisničko ime");
    await waitFor(() => expect(username).toHaveFocus());
    expect(username).toHaveAccessibleDescription(/Korisničko ime je zauzeto\./);
    expect(screen.getByLabelText("Lozinka")).toHaveAccessibleDescription(
      /Lozinka je previše kratka\. Lozinka je previše česta\./,
    );
  });

  it("previše pokušaja daje poruku sa BE-a", async () => {
    renderLogin({
      register: vi.fn().mockRejectedValue(
        new ApiError("Throttled", {
          code: "THROTTLED",
          status: 429,
          detail: "Previše zahteva, pokušajte ponovo za 60 s.",
        }),
      ),
    });
    openRegistration();

    type("Email", "qa@example.com");
    type("Korisničko ime", "qa_novi");
    type("Lozinka", "QaLozinka-2026");
    type("Ponovite lozinku", "QaLozinka-2026");
    fireEvent.click(screen.getByRole("button", { name: "Registruj se" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Previše zahteva, pokušajte ponovo za 60 s.",
    );
  });

  const submitRegistration = () => {
    openRegistration();
    type("Email", "qa@example.com");
    type("Korisničko ime", "qa_novi");
    type("Lozinka", "QaLozinka-2026");
    type("Ponovite lozinku", "QaLozinka-2026");
    fireEvent.click(screen.getByRole("button", { name: "Registruj se" }));
  };

  it("posle registracije traži potvrdu email-a umesto prijave", async () => {
    const { login } = renderLogin();

    submitRegistration();

    const heading = await screen.findByRole("heading", {
      name: "Proverite email",
    });
    // Forma je nestala, pa fokus prelazi na naslov (čitač ekrana ga najavljuje)
    expect(heading).toHaveFocus();
    expect(
      screen.getByText(/Poslali smo link za potvrdu na/),
    ).toHaveTextContent("qa@example.com");
    expect(login).not.toHaveBeenCalled();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    // Link je upravo poslat: nov se može zatražiti posle minuta (dugme ostaje u redosledu fokusa)
    expect(
      screen.getByRole("button", { name: "Pošalji link ponovo" }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByText("Nov link možete zatražiti za 60 s."),
    ).toBeInTheDocument();
  });

  it("dugme za nov link radi posle minuta i šalje email adresu", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderLogin();
    submitRegistration();
    await screen.findByRole("heading", { name: "Proverite email" });

    // Svaka sekunda je poseban timer (zakazuje ga sledeći render)
    for (let second = 0; second < 60; second++) {
      act(() => vi.advanceTimersByTime(1000));
    }

    const resend = screen.getByRole("button", { name: "Pošalji link ponovo" });
    expect(resend).toHaveAttribute("aria-disabled", "false");
    expect(
      screen.queryByText(/Nov link možete zatražiti/),
    ).not.toBeInTheDocument();
    fireEvent.click(resend);

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Poslali smo nov link na qa@example.com.",
      ),
    );
    expect(vi.mocked(resendVerificationEmail).mock.calls[0]?.[0]).toEqual({
      email: "qa@example.com",
    });
  });

  it("kada link nije poslat, nov se može zatražiti odmah", async () => {
    renderLogin({
      register: vi
        .fn()
        .mockResolvedValue(registration({ verificationEmailSent: false })),
    });

    submitRegistration();

    expect(
      await screen.findByRole("heading", { name: "Link nije poslat" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Pošalji link ponovo" }),
    ).toHaveAttribute("aria-disabled", "false");
  });

  it("„Nazad na prijavu” vodi na prijavu sa popunjenim imenom", async () => {
    renderLogin();
    submitRegistration();
    await screen.findByRole("heading", { name: "Proverite email" });

    fireEvent.click(screen.getByRole("button", { name: "Nazad na prijavu" }));

    expect(screen.getByRole("tab", { name: "Prijava" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByLabelText("Korisničko ime")).toHaveValue("qa_novi");
    expect(screen.getByLabelText("Lozinka")).toHaveFocus();
  });
});
