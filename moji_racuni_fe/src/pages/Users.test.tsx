import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import Users from "@/pages/Users";
import { filterUsers, updateUser } from "@/services/userService";
import type { User, UserRole } from "@/types/api";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/userService", () => ({
  filterUsers: vi.fn(),
  updateUser: vi.fn(),
}));

const MARKO: User = {
  id: 12,
  username: "marko",
  email: "marko@example.com",
  role: "REGULAR",
  date_joined: "2026-12-01T10:00:00+01:00",
  is_active: true,
  emailVerified: true,
  pendingEmail: "",
};
const ANA: User = {
  id: 9,
  username: "ana",
  email: "ana@example.com",
  role: "REGULAR",
  date_joined: "2026-11-28T23:30:00+01:00",
  is_active: false,
  emailVerified: true,
  pendingEmail: "",
};

const renderUsers = (role: UserRole = "ADMIN") => {
  const auth: AuthContextValue = {
    user: { user_id: "1", username: "admin", role, exp: 0, iat: 0 },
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
        <MemoryRouter initialEntries={["/korisnici"]}>
          <Routes>
            <Route path="/korisnici" element={<Users />} />
            <Route path="/not-found" element={<p>Nije pronađeno</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
};

const statusSwitch = (username: string) =>
  screen.findByRole("switch", { name: `Aktivan nalog: ${username}` });

beforeEach(() => {
  vi.mocked(filterUsers).mockResolvedValue({
    results: [MARKO, ANA],
    page: 1,
    pageCount: 1,
    count: 2,
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("Korisnici", () => {
  it("tabela: ID, korisnik, email, datum registracije i status", async () => {
    renderUsers();

    const table = await screen.findByRole("table");
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveTextContent("12");
    expect(rows[1]).toHaveTextContent("marko@example.com");
    expect(rows[1]).toHaveTextContent("01/12/2026");
    expect(rows[1]).toHaveTextContent("Aktivan");
    expect(rows[2]).toHaveTextContent("Blokiran");
    expect(await statusSwitch("marko")).toBeChecked();
    expect(await statusSwitch("ana")).not.toBeChecked();
    expect(screen.queryByText("Email nije potvrđen")).not.toBeInTheDocument();
  });

  it("korisnik sa nepotvrđenom email adresom ima oznaku", async () => {
    vi.mocked(filterUsers).mockResolvedValue({
      results: [{ ...MARKO, emailVerified: false }],
      page: 1,
      pageCount: 1,
      count: 1,
    });
    renderUsers();

    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("row")[1]).toHaveTextContent(
      "Email nije potvrđen",
    );
  });

  it("blokiranje traži potvrdu i šalje is_active: false", async () => {
    vi.mocked(updateUser).mockResolvedValue({ ...MARKO, is_active: false });
    renderUsers();

    fireEvent.click(await statusSwitch("marko"));
    const confirm = await screen.findByRole("alertdialog", {
      name: "Blokirati korisnika marko?",
    });
    expect(updateUser).not.toHaveBeenCalled();
    fireEvent.click(within(confirm).getByRole("button", { name: "Blokiraj" }));

    await waitFor(() =>
      expect(updateUser).toHaveBeenCalledWith(12, {
        username: "marko",
        email: "marko@example.com",
        is_active: false,
      }),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Korisnik marko je blokiran."),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("odustajanje ne menja status", async () => {
    renderUsers();

    fireEvent.click(await statusSwitch("ana"));
    const confirm = await screen.findByRole("alertdialog", {
      name: "Odblokirati korisnika ana?",
    });
    fireEvent.click(within(confirm).getByRole("button", { name: "Odustani" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(updateUser).not.toHaveBeenCalled();
    expect(await statusSwitch("ana")).not.toBeChecked();
  });

  it("neuspela izmena: poruka, potvrda ostaje otvorena", async () => {
    vi.mocked(updateUser).mockRejectedValue(
      new ApiError("Greška", { code: "SERVER_ERROR", status: 500 }),
    );
    renderUsers();

    fireEvent.click(await statusSwitch("ana"));
    const confirm = await screen.findByRole("alertdialog", {
      name: "Odblokirati korisnika ana?",
    });
    fireEvent.click(
      within(confirm).getByRole("button", { name: "Odblokiraj" }),
    );

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Status korisnika nije promenjen, pokušajte ponovo.",
      ),
    );
    expect(
      screen.getByRole("alertdialog", { name: "Odblokirati korisnika ana?" }),
    ).toBeInTheDocument();
  });

  it("REGULAR se preusmerava i lista se ne učitava", async () => {
    renderUsers("REGULAR");

    expect(await screen.findByText("Nije pronađeno")).toBeInTheDocument();
    expect(filterUsers).not.toHaveBeenCalled();
  });
});
