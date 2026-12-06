import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  type InitialEntry,
} from "react-router";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import Login from "@/pages/Login";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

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
    register: vi.fn().mockResolvedValue({ loggedIn: true }),
    logout: vi.fn(),
    ...auth,
  };
  render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/prijava" element={<Login />} />
          <Route path="/" element={<p>Početna strana</p>} />
          <Route path="*" element={<CurrentPage />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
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

  it("kada prijava posle registracije ne uspe, vodi na prijavu sa popunjenim imenom", async () => {
    renderLogin({
      register: vi.fn().mockResolvedValue({ loggedIn: false }),
    });
    openRegistration();

    type("Email", "qa@example.com");
    type("Korisničko ime", "qa_novi");
    type("Lozinka", "QaLozinka-2026");
    type("Ponovite lozinku", "QaLozinka-2026");
    fireEvent.click(screen.getByRole("button", { name: "Registruj se" }));

    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Prijava" })).toHaveAttribute(
        "aria-selected",
        "true",
      ),
    );
    expect(screen.getByLabelText("Korisničko ime")).toHaveValue("qa_novi");
    expect(screen.getByLabelText("Lozinka")).toHaveFocus();
  });
});
