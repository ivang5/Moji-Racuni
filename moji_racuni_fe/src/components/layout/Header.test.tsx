import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Header from "@/components/layout/Header";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import { reportKeys } from "@/services/queryKeys";
import { filterReports } from "@/services/reportService";
import type { UserRole } from "@/types/api";

vi.mock("@/services/reportService", () => ({ filterReports: vi.fn() }));

const unseen = (count: number) => ({
  results: [],
  page: 1,
  pageCount: count > 0 ? 1 : 0,
  count,
});

let queryClient: QueryClient;

const renderHeader = (role: UserRole, path = "/") => {
  const logout = vi.fn();
  const auth: AuthContextValue = {
    user: { user_id: "1", username: "qa_korisnik", role, exp: 0, iat: 0 },
    loggedOut: false,
    login: vi.fn(),
    register: vi.fn(),
    logout,
  };
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[path]}>
          <Header />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
  return { logout };
};

beforeEach(() => {
  vi.mocked(filterReports).mockResolvedValue(unseen(0));
});

afterEach(() => {
  vi.clearAllMocks();
});

const mainNavLinks = () =>
  within(screen.getByRole("navigation", { name: "Glavni meni" }))
    .getAllByRole("link")
    .map((link) => link.textContent);

describe("Header", () => {
  it("REGULAR vidi stavke bez Korisnika i Prijava", () => {
    renderHeader("REGULAR");
    expect(mainNavLinks()).toEqual([
      "Početna",
      "Statistika",
      "Računi",
      "Preduzeća",
    ]);
  });

  it("ADMIN vidi i Korisnike i Prijave", () => {
    renderHeader("ADMIN");
    expect(mainNavLinks()).toEqual([
      "Početna",
      "Statistika",
      "Računi",
      "Preduzeća",
      "Korisnici",
      "Prijave",
    ]);
  });

  it("aktivna stranica ima aria-current, i na pod-putanji liste", () => {
    renderHeader("ADMIN", "/racuni/strana/2");
    expect(screen.getByRole("link", { name: "Računi" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Početna" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("korisnički meni prikazuje ime i odjavljuje korisnika", async () => {
    const { logout } = renderHeader("REGULAR");
    fireEvent.click(
      screen.getByRole("button", { name: "Korisnički meni: Qa_korisnik" }),
    );

    expect(
      await screen.findByRole("menuitem", { name: "Moje prijave" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: "Odjavi se" }));
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it("REGULAR vidi broj neviđenih odgovora uz Moje prijave", async () => {
    vi.mocked(filterReports).mockResolvedValue(unseen(2));
    renderHeader("REGULAR");

    const trigger = await screen.findByRole("button", {
      name: "Korisnički meni: Qa_korisnik, 2 nova odgovora",
    });
    expect(filterReports).toHaveBeenCalledWith({ status: "unseen" });
    expect(
      screen.getByRole("button", { name: "Otvori meni, 2 nova odgovora" }),
    ).toBeInTheDocument();

    fireEvent.click(trigger);
    const item = await screen.findByRole("menuitem", {
      name: "Moje prijave, 2 nova odgovora",
    });
    expect(item).toHaveTextContent("Moje prijave2");
  });

  it("broj se osvežava posle invalidacije listi prijava (npr. viđen odgovor)", async () => {
    vi.mocked(filterReports).mockResolvedValue(unseen(1));
    renderHeader("REGULAR");
    await screen.findByRole("button", {
      name: "Korisnički meni: Qa_korisnik, 1 nov odgovor",
    });

    vi.mocked(filterReports).mockResolvedValue(unseen(0));
    await act(() =>
      queryClient.invalidateQueries({ queryKey: reportKeys.lists() }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Korisnički meni: Qa_korisnik" }),
      ).toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", { name: "Otvori meni" }),
    ).toBeInTheDocument();
  });

  it("ADMIN nema bedž i ne šalje zahtev za neviđene odgovore", () => {
    renderHeader("ADMIN");

    expect(
      screen.getByRole("button", { name: "Korisnički meni: Qa_korisnik" }),
    ).toBeInTheDocument();
    expect(filterReports).not.toHaveBeenCalled();
  });

  it("mobilni meni prikazuje broj uz Moje prijave", async () => {
    vi.mocked(filterReports).mockResolvedValue(unseen(5));
    renderHeader("REGULAR");
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Otvori meni, 5 novih odgovora",
      }),
    );

    const dialog = await screen.findByRole("dialog", { name: "Meni" });
    expect(
      within(dialog).getByRole("link", {
        name: "Moje prijave, 5 novih odgovora",
      }),
    ).toBeInTheDocument();
  });

  it.each<UserRole>(["REGULAR", "ADMIN"])(
    "%s ima stranicu o podacima u korisničkom meniju",
    async (role) => {
      renderHeader(role, "/podaci");
      const trigger = screen.getByRole("button", {
        name: "Korisnički meni: Qa_korisnik",
      });
      // Stranica iz korisničkog menija: dugme menija je istaknuto
      expect(trigger).toHaveClass("bg-accent");
      fireEvent.click(trigger);

      expect(
        await screen.findByRole("menuitem", { name: "O podacima" }),
      ).toHaveAttribute("href", "/podaci");
    },
  );

  it("mobilni meni se otvara dugmetom", async () => {
    renderHeader("REGULAR");
    fireEvent.click(screen.getByRole("button", { name: "Otvori meni" }));

    const dialog = await screen.findByRole("dialog", { name: "Meni" });
    expect(
      within(dialog).getByRole("link", { name: "Profil" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("link", { name: "O podacima" }),
    ).toHaveAttribute("href", "/podaci");
    expect(
      within(dialog).getByRole("button", { name: "Odjavi se" }),
    ).toBeInTheDocument();
  });
});
