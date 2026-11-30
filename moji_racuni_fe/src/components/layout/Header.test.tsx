import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import Header from "@/components/layout/Header";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import type { UserRole } from "@/types/api";

const renderHeader = (role: UserRole, path = "/") => {
  const logout = vi.fn();
  const auth: AuthContextValue = {
    user: { user_id: "1", username: "qa_korisnik", role, exp: 0, iat: 0 },
    login: vi.fn(),
    register: vi.fn(),
    logout,
  };
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Header />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return { logout };
};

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

  it("mobilni meni se otvara dugmetom", async () => {
    renderHeader("REGULAR");
    fireEvent.click(screen.getByRole("button", { name: "Otvori meni" }));

    const dialog = await screen.findByRole("dialog", { name: "Meni" });
    expect(
      within(dialog).getByRole("link", { name: "Profil" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Odjavi se" }),
    ).toBeInTheDocument();
  });
});
