import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import { describe, expect, it } from "vitest";
import useListSearchParams from "@/hooks/useListSearchParams";
import { receiptListSchema } from "@/lib/lists/receipts";

const renderAt = (url: string) =>
  renderHook(
    () => ({
      list: useListSearchParams(receiptListSchema),
      location: useLocation(),
      navigate: useNavigate(),
    }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
      ),
    },
  );

const url = (location: { pathname: string; search: string }) =>
  `${location.pathname}${location.search}`;

describe("useListSearchParams", () => {
  it("čita parametre i stranu iz URL-a", () => {
    const { result } = renderAt(
      "/racuni?q=idea&cenaOd=500&sort=iznos&strana=3",
    );

    expect(result.current.list.params).toEqual({
      q: "idea",
      cenaOd: 500,
      sort: "iznos",
    });
    expect(result.current.list.page).toBe(3);
  });

  it("neispravne vrednosti iz URL-a ne obaraju listu", () => {
    const { result } = renderAt("/racuni?od=juce&sort=xyz&strana=abc");

    expect(result.current.list.params).toEqual({ sort: "-datum" });
    expect(result.current.list.page).toBe(1);
  });

  it("izmena filtera vraća na prvu stranu i ne upisuje podrazumevane vrednosti", () => {
    const { result } = renderAt("/racuni?q=idea&strana=4");

    act(() => result.current.list.setParams({ od: "2026-01-01" }));
    expect(url(result.current.location)).toBe("/racuni?q=idea&od=2026-01-01");

    act(() => result.current.list.setParams({ sort: "-datum", q: undefined }));
    expect(url(result.current.location)).toBe("/racuni?od=2026-01-01");
  });

  it("nazad i napred vraćaju prethodne filtere", () => {
    const { result } = renderAt("/racuni");

    act(() => result.current.list.setParams({ sort: "iznos" }));
    act(() => result.current.list.setParams({ cenaDo: 1000 }));
    expect(result.current.list.params).toEqual({ sort: "iznos", cenaDo: 1000 });

    act(() => result.current.navigate(-1));
    expect(result.current.list.params).toEqual({ sort: "iznos" });

    act(() => result.current.navigate(1));
    expect(result.current.list.params).toEqual({ sort: "iznos", cenaDo: 1000 });
  });

  it("pretraga sa replace ne pravi novi unos u istoriji", () => {
    const { result } = renderAt("/racuni?sort=iznos");

    act(() => result.current.list.setParams({ q: "m" }, { replace: true }));
    act(() => result.current.list.setParams({ q: "ma" }, { replace: true }));
    expect(url(result.current.location)).toBe("/racuni?q=ma&sort=iznos");

    act(() => result.current.navigate(-1));
    // Prethodni unos u istoriji ne postoji, pa ostaje isti URL
    expect(url(result.current.location)).toBe("/racuni?q=ma&sort=iznos");
  });

  it("brisanje filtera zadržava sortiranje", () => {
    const { result } = renderAt(
      "/racuni?q=idea&od=2026-01-01&cenaDo=50&sort=-pdv&strana=2",
    );

    act(() => result.current.list.clearFilters());

    expect(url(result.current.location)).toBe("/racuni?sort=-pdv");
  });

  it("strana i linkovi ka stranama čuvaju filtere", () => {
    const { result } = renderAt("/racuni?q=idea&strana=2");

    expect(result.current.list.getPageHref(1)).toBe("/racuni?q=idea");
    expect(result.current.list.getPageHref(5)).toBe("/racuni?q=idea&strana=5");

    act(() => result.current.list.setPage(3));
    expect(url(result.current.location)).toBe("/racuni?q=idea&strana=3");
    expect(result.current.list.page).toBe(3);
  });
});
