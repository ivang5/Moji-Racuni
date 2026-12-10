import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/api/queryClient";
import { tokenStore } from "@/api/tokenStore";
import App from "@/App";
import { CONTACT_EMAIL, SOURCE_CODE_URL } from "@/config";
import { filterReports } from "@/services/reportService";

vi.mock("@/services/reportService", () => ({ filterReports: vi.fn() }));

const base64url = (value: object) =>
  btoa(JSON.stringify(value))
    .replace(/=+$/, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

const signIn = () =>
  tokenStore.setTokens({
    access: [
      base64url({ alg: "HS256", typ: "JWT" }),
      base64url({
        user_id: "7",
        username: "qa_regular",
        role: "REGULAR",
        exp: Math.floor(Date.now() / 1000) + 3600,
        iat: Math.floor(Date.now() / 1000),
      }),
      "potpis",
    ].join("."),
    refresh: "refresh",
  });

// Cela aplikacija sa pravim rutama: stranica mora biti dostupna i bez prijave
const renderApp = (path = "/podaci") => {
  window.history.pushState({}, "", path);
  render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>,
  );
};

afterEach(() => {
  tokenStore.clear();
  vi.clearAllMocks();
});

describe("O podacima", () => {
  it("dostupna je bez prijave, sa linkom za prijavu i kontakt adresom", async () => {
    renderApp();

    expect(
      await screen.findByRole("heading", { level: 1, name: "O podacima" }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe("/podaci");
    expect(screen.getByRole("link", { name: "Prijava" })).toHaveAttribute(
      "href",
      "/prijava",
    );
    expect(
      screen.queryByRole("navigation", { name: "Glavni meni" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: CONTACT_EMAIL })).toHaveAttribute(
      "href",
      `mailto:${CONTACT_EMAIL}`,
    );
    expect(screen.getByRole("link", { name: "Profil" })).toHaveAttribute(
      "href",
      "/profil",
    );
  });

  it("kaže šta se čuva, ko vidi podatke i kako se nalog briše", async () => {
    renderApp();

    await screen.findByRole("heading", { level: 1, name: "O podacima" });
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
    ).toEqual([
      "Šta se čuva",
      "U vašem browser-u",
      "Ko vidi podatke",
      "Kome se podaci daju",
      "Koliko dugo se čuvaju",
      "Brisanje naloga",
      "Otvoren kod i sopstvena kopija",
      "Kontakt",
    ]);
    expect(
      screen.getByText(/Administrator vidi podatke svih korisnika/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "GitHub-u" })).toHaveAttribute(
      "href",
      SOURCE_CODE_URL,
    );
  });

  it("prijavljen korisnik je vidi sa zaglavljem aplikacije", async () => {
    vi.mocked(filterReports).mockResolvedValue({
      results: [],
      page: 1,
      pageCount: 0,
      count: 0,
    });
    signIn();
    renderApp();

    expect(
      await screen.findByRole("heading", { level: 1, name: "O podacima" }),
    ).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Glavni meni" });
    expect(within(nav).getByRole("link", { name: "Početna" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(
      screen.queryByRole("link", { name: "Prijava" }),
    ).not.toBeInTheDocument();
  });
});
