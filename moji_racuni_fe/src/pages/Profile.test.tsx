import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import { refreshSession } from "@/api/http";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import Profile from "@/pages/Profile";
import {
  deleteAccount,
  getUser,
  updateUser,
  updateUserPassword,
} from "@/services/userService";
import type { User, UserRole } from "@/types/api";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/userService", () => ({
  getUser: vi.fn(),
  filterUsers: vi.fn(),
  updateUser: vi.fn(),
  updateUserPassword: vi.fn(),
  deleteAccount: vi.fn(),
}));
vi.mock("@/api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/http")>()),
  refreshSession: vi.fn().mockResolvedValue(undefined),
}));

const makeUser = (overrides: Partial<User> = {}): User => ({
  id: 7,
  username: "qa_korisnik",
  email: "qa@example.com",
  role: "REGULAR",
  date_joined: "2026-01-15T00:30:00+01:00",
  is_active: true,
  emailVerified: true,
  pendingEmail: "",
  ...overrides,
});

const renderProfile = (role: UserRole = "REGULAR") => {
  const auth: AuthContextValue = {
    user: { user_id: "7", username: "qa_korisnik", role, exp: 0, iat: 0 },
    loggedOut: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  };
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={["/profil"]}>
          <Profile />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  return auth;
};

const validationError = (fieldErrors: Record<string, string[]>) =>
  new ApiError("Podaci nisu ispravni.", {
    code: "VALIDATION_ERROR",
    status: 400,
    detail: "Podaci nisu ispravni.",
    fieldErrors,
  });

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const openDialog = async (button: string, title: string) => {
  fireEvent.click(await screen.findByRole("button", { name: button }));
  return screen.findByRole("dialog", { name: title });
};

afterEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("Profil", () => {
  it("prikazuje podatke naloga i link na prijave za REGULAR-a", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser());
    renderProfile();

    await screen.findByText("qa@example.com");
    const details = screen.getAllByRole("definition");
    expect(details.map((item) => item.textContent)).toEqual([
      "qa_korisnik",
      "qa@example.com",
      "15/01/2026",
      "Korisnik",
    ]);
    expect(screen.getByRole("link", { name: "Moje prijave" })).toHaveAttribute(
      "href",
      "/prijave",
    );
  });

  it("ADMIN vidi ulogu Administrator i nema link na svoje prijave", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser({ role: "ADMIN" }));
    renderProfile("ADMIN");

    expect(await screen.findByText("Administrator")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Moje prijave" }),
    ).not.toBeInTheDocument();
  });

  it("greška pri učitavanju nudi ponovni pokušaj", async () => {
    vi.mocked(getUser)
      .mockRejectedValueOnce(
        new ApiError("Server error.", { code: "SERVER_ERROR" }),
      )
      .mockResolvedValueOnce(makeUser());
    renderProfile();

    fireEvent.click(
      await screen.findByRole("button", { name: "Pokušaj ponovo" }),
    );

    expect(await screen.findByText("qa@example.com")).toBeInTheDocument();
  });
});

describe("Profil: izmena podataka", () => {
  it("forma je popunjena; čuva izmene i osvežava token", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser());
    vi.mocked(updateUser).mockResolvedValue(makeUser({ username: "qa_novo" }));
    renderProfile();

    const dialog = await openDialog("Izmeni podatke", "Izmena podataka");
    expect(within(dialog).getByLabelText("Korisničko ime")).toHaveValue(
      "qa_korisnik",
    );
    expect(within(dialog).getByLabelText("Email")).toHaveValue(
      "qa@example.com",
    );

    type("Korisničko ime", "qa_novo");
    fireEvent.click(within(dialog).getByRole("button", { name: "Sačuvaj" }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Podaci su uspešno promenjeni.",
      ),
    );
    expect(updateUser).toHaveBeenCalledWith(7, {
      username: "qa_novo",
      email: "qa@example.com",
    });
    // Novo korisničko ime u tokenu (zaglavlje)
    expect(refreshSession).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Izmena podataka" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("zauzeto korisničko ime prikazuje uz polje, dijalog ostaje otvoren", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser());
    vi.mocked(updateUser).mockRejectedValue(
      validationError({ username: ["Korisničko ime je zauzeto."] }),
    );
    renderProfile();

    const dialog = await openDialog("Izmeni podatke", "Izmena podataka");
    type("Korisničko ime", "qa_admin");
    fireEvent.click(within(dialog).getByRole("button", { name: "Sačuvaj" }));

    const username = within(dialog).getByLabelText("Korisničko ime");
    await waitFor(() => expect(username).toHaveFocus());
    expect(username).toHaveAccessibleDescription(/Korisničko ime je zauzeto\./);
    expect(refreshSession).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("nova email adresa čeka potvrdu: poruka kaže gde je poslat link", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser());
    vi.mocked(updateUser).mockResolvedValue(
      makeUser({ pendingEmail: "novo@example.com" }),
    );
    renderProfile();

    const dialog = await openDialog("Izmeni podatke", "Izmena podataka");
    const email = within(dialog).getByLabelText("Email");
    expect(email).toHaveAccessibleDescription(
      "Nova adresa važi kada je potvrdite linkom koji ćemo poslati na nju.",
    );
    type("Email", "novo@example.com");
    fireEvent.click(within(dialog).getByRole("button", { name: "Sačuvaj" }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Poslali smo link za potvrdu na novo@example.com. Email će se promeniti kada ga otvorite.",
      ),
    );
  });

  it("neuspelo slanje linka: poruka sa BE-a ispod forme, dijalog ostaje otvoren", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser());
    vi.mocked(updateUser).mockRejectedValue(
      new ApiError("Service unavailable", {
        code: "EMAIL_UNAVAILABLE",
        status: 503,
        detail:
          "Slanje email-a trenutno ne radi, pokušajte ponovo za nekoliko minuta.",
      }),
    );
    renderProfile();

    const dialog = await openDialog("Izmeni podatke", "Izmena podataka");
    type("Email", "novo@example.com");
    fireEvent.click(within(dialog).getByRole("button", { name: "Sačuvaj" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Slanje email-a trenutno ne radi",
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("odustajanje vraća sačuvane vrednosti", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser());
    renderProfile();

    let dialog = await openDialog("Izmeni podatke", "Izmena podataka");
    type("Korisničko ime", "nesto_drugo");
    fireEvent.click(within(dialog).getByRole("button", { name: "Odustani" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Izmena podataka" }),
      ).not.toBeInTheDocument(),
    );

    dialog = await openDialog("Izmeni podatke", "Izmena podataka");
    expect(within(dialog).getByLabelText("Korisničko ime")).toHaveValue(
      "qa_korisnik",
    );
  });
});

describe("Profil: promena lozinke", () => {
  it("proverava ponovljenu lozinku pre slanja", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser());
    renderProfile();

    const dialog = await openDialog("Promeni lozinku", "Promena lozinke");
    type("Trenutna lozinka", "stara");
    type("Nova lozinka", "NovaLozinka-2026");
    type("Ponovite novu lozinku", "NovaLozinka-2027");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Promeni lozinku" }),
    );

    await waitFor(() =>
      expect(
        within(dialog).getByLabelText("Ponovite novu lozinku"),
      ).toHaveAccessibleDescription("Lozinke moraju biti iste!"),
    );
    expect(updateUserPassword).not.toHaveBeenCalled();
  });

  it("pogrešna trenutna lozinka sa BE-a stoji uz polje", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser());
    vi.mocked(updateUserPassword).mockRejectedValue(
      validationError({ currentPassword: ["Trenutna lozinka nije ispravna."] }),
    );
    renderProfile();

    const dialog = await openDialog("Promeni lozinku", "Promena lozinke");
    type("Trenutna lozinka", "pogresna");
    type("Nova lozinka", "NovaLozinka-2026");
    type("Ponovite novu lozinku", "NovaLozinka-2026");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Promeni lozinku" }),
    );

    const current = within(dialog).getByLabelText("Trenutna lozinka");
    await waitFor(() => expect(current).toHaveFocus());
    expect(current).toHaveAccessibleDescription(
      "Trenutna lozinka nije ispravna.",
    );
  });

  it("šalje trenutnu i novu lozinku i zatvara dijalog", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser());
    vi.mocked(updateUserPassword).mockResolvedValue({
      access: "novi-access",
      refresh: "novi-refresh",
    });
    renderProfile();

    const dialog = await openDialog("Promeni lozinku", "Promena lozinke");
    expect(
      within(dialog).getByLabelText("Nova lozinka"),
    ).toHaveAccessibleDescription(/Najmanje 8 znakova/);
    type("Trenutna lozinka", "stara");
    type("Nova lozinka", "NovaLozinka-2026");
    type("Ponovite novu lozinku", "NovaLozinka-2026");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Promeni lozinku" }),
    );

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Lozinka je uspešno promenjena.",
      ),
    );
    expect(updateUserPassword).toHaveBeenCalledWith(7, {
      currentPassword: "stara",
      password: "NovaLozinka-2026",
    });
    // Nov par tokena sa BE-a (ostali refresh tokeni su poništeni)
    expect(JSON.parse(localStorage.getItem("authTokens") ?? "null")).toEqual({
      access: "novi-access",
      refresh: "novi-refresh",
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Promena lozinke" }),
      ).not.toBeInTheDocument(),
    );
  });
});

describe("Profil: nova email adresa čeka potvrdu", () => {
  const pending = () => makeUser({ pendingEmail: "novo@example.com" });

  it("prikazuje novu adresu; trenutna adresa ostaje u podacima naloga", async () => {
    vi.mocked(getUser).mockResolvedValue(pending());
    renderProfile();

    expect(
      await screen.findByText("Nova email adresa čeka potvrdu"),
    ).toBeInTheDocument();
    expect(screen.getByText("novo@example.com")).toBeInTheDocument();
    expect(screen.getAllByRole("definition")[1]).toHaveTextContent(
      "qa@example.com",
    );
    // Trajno stanje naloga se ne najavljuje kao upozorenje pri otvaranju stranice
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("„Pošalji link ponovo” šalje istu novu adresu", async () => {
    vi.mocked(getUser).mockResolvedValue(pending());
    vi.mocked(updateUser).mockResolvedValue(pending());
    renderProfile();

    fireEvent.click(
      await screen.findByRole("button", { name: "Pošalji link ponovo" }),
    );

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Poslali smo nov link na novo@example.com.",
      ),
    );
    expect(updateUser).toHaveBeenCalledWith(7, {
      username: "qa_korisnik",
      email: "novo@example.com",
    });
  });

  it("„Otkaži izmenu” šalje trenutnu adresu", async () => {
    vi.mocked(getUser).mockResolvedValue(pending());
    vi.mocked(updateUser).mockResolvedValue(makeUser());
    renderProfile();

    fireEvent.click(
      await screen.findByRole("button", { name: "Otkaži izmenu" }),
    );

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Izmena email adrese je otkazana.",
      ),
    );
    expect(updateUser).toHaveBeenCalledWith(7, {
      username: "qa_korisnik",
      email: "qa@example.com",
    });
  });

  it("greška: poruka sa BE-a", async () => {
    vi.mocked(getUser).mockResolvedValue(pending());
    vi.mocked(updateUser).mockRejectedValue(
      new ApiError("Throttled", {
        code: "THROTTLED",
        status: 429,
        detail: "Previše zahteva, pokušajte ponovo za 60 s.",
      }),
    );
    renderProfile();

    fireEvent.click(
      await screen.findByRole("button", { name: "Pošalji link ponovo" }),
    );

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Previše zahteva, pokušajte ponovo za 60 s.",
      ),
    );
  });
});

describe("Profil: brisanje naloga", () => {
  const openDeleteDialog = async () => {
    fireEvent.click(
      await screen.findByRole("button", { name: "Obriši nalog" }),
    );
    return screen.findByRole("alertdialog", { name: "Obrisati nalog?" });
  };

  it("REGULAR vidi šta se briše i link na stranicu o podacima", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser());
    renderProfile();

    expect(await screen.findByText("Brisanje naloga")).toBeInTheDocument();
    expect(
      screen.getByText(/Preduzeća i prodajna mesta ostaju/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "O podacima" })).toHaveAttribute(
      "href",
      "/podaci",
    );
  });

  it("ADMIN nema dugme za brisanje naloga", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser({ role: "ADMIN" }));
    renderProfile("ADMIN");

    await screen.findByText("Administrator");
    expect(
      screen.queryByRole("button", { name: "Obriši nalog" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Brisanje naloga")).not.toBeInTheDocument();
  });

  it("dijalog opisuje posledice; bez lozinke ne šalje zahtev", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser());
    renderProfile();

    const dialog = await openDeleteDialog();
    expect(dialog).toHaveAccessibleDescription(
      /svi računi sa stavkama, prijave i tipovi preduzeća biće trajno obrisani/,
    );
    const password = within(dialog).getByLabelText("Lozinka");
    expect(password).toHaveAttribute("autocomplete", "current-password");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Obriši nalog" }),
    );

    await waitFor(() =>
      expect(password).toHaveAccessibleDescription(/Unesite lozinku!/),
    );
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("pogrešna lozinka sa BE-a stoji uz polje, korisnik ostaje prijavljen", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser());
    vi.mocked(deleteAccount).mockRejectedValue(
      validationError({ password: ["Lozinka nije ispravna."] }),
    );
    const auth = renderProfile();

    const dialog = await openDeleteDialog();
    type("Lozinka", "pogresna");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Obriši nalog" }),
    );

    const password = within(dialog).getByLabelText("Lozinka");
    await waitFor(() => expect(password).toHaveFocus());
    expect(password).toHaveAccessibleDescription(/Lozinka nije ispravna\./);
    expect(auth.logout).not.toHaveBeenCalled();
    expect(dialog).toBeInTheDocument();
  });

  it("previše pokušaja: poruka sa BE-a ispod forme", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser());
    vi.mocked(deleteAccount).mockRejectedValue(
      new ApiError("Throttled", {
        code: "THROTTLED",
        status: 429,
        detail: "Previše zahteva, pokušajte ponovo za 3600 s.",
      }),
    );
    renderProfile();

    const dialog = await openDeleteDialog();
    type("Lozinka", "pogresna");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Obriši nalog" }),
    );

    expect(
      await within(dialog).findByText(
        "Previše zahteva, pokušajte ponovo za 3600 s.",
      ),
    ).toBeInTheDocument();
  });

  it("briše nalog, odjavljuje bez crne liste i prikazuje poruku", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser());
    vi.mocked(deleteAccount).mockResolvedValue(undefined);
    const auth = renderProfile();

    const dialog = await openDeleteDialog();
    type("Lozinka", "Moja-lozinka-1");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Obriši nalog" }),
    );

    await waitFor(() => expect(auth.logout).toHaveBeenCalledTimes(1));
    expect(deleteAccount).toHaveBeenCalledWith(7, {
      password: "Moja-lozinka-1",
    });
    // Tokene naloga je obrisao BE; slanje na crnu listu bi ih ponovo upisalo u bazu
    expect(auth.logout).toHaveBeenCalledWith({ revoke: false });
    expect(toast.success).toHaveBeenCalledWith(
      "Nalog i svi vaši podaci su obrisani.",
    );
  });

  it("odustajanje briše unetu lozinku", async () => {
    vi.mocked(getUser).mockResolvedValue(makeUser());
    renderProfile();

    let dialog = await openDeleteDialog();
    type("Lozinka", "nesto");
    fireEvent.click(within(dialog).getByRole("button", { name: "Odustani" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("alertdialog", { name: "Obrisati nalog?" }),
      ).not.toBeInTheDocument(),
    );

    dialog = await openDeleteDialog();
    expect(within(dialog).getByLabelText("Lozinka")).toHaveValue("");
    expect(deleteAccount).not.toHaveBeenCalled();
  });
});
