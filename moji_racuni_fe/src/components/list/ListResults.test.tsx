import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import ListResults from "@/components/list/ListResults";

type Row = { id: number };

const query = (
  overrides: Partial<Parameters<typeof ListResults<Row>>[0]["query"]> = {},
) => ({
  data: { results: [{ id: 1 }, { id: 2 }], page: 1, pageCount: 3, count: 26 },
  isError: false,
  isFetching: false,
  isPlaceholderData: false,
  refetch: vi.fn(),
  ...overrides,
});

const renderResults = (
  props: Partial<Parameters<typeof ListResults<Row>>[0]> = {},
) => {
  const onPageCorrection = vi.fn();
  const onClearFilters = vi.fn();
  render(
    <MemoryRouter>
      <ListResults<Row>
        query={query()}
        page={1}
        onPageCorrection={onPageCorrection}
        getPageHref={(page) => `/racuni?strana=${page}`}
        countForms={{
          one: "Pronađen {n} račun",
          few: "Pronađena {n} računa",
          other: "Pronađeno {n} računa",
        }}
        filtered={false}
        onClearFilters={onClearFilters}
        emptyTitle="Još nemate nijedan račun"
        errorTitle="Računi nisu učitani"
        {...props}
      >
        {(rows) => (
          <ul>
            {rows.map((row) => (
              <li key={row.id}>Račun {row.id}</li>
            ))}
          </ul>
        )}
      </ListResults>
    </MemoryRouter>,
  );
  return { onPageCorrection, onClearFilters };
};

describe("ListResults", () => {
  it("prikazuje broj rezultata, redove i strane", () => {
    renderResults();

    expect(screen.getByRole("status")).toHaveTextContent("Pronađeno 26 računa");
    expect(screen.getAllByText(/^Račun \d$/)).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Strana 3" })).toHaveAttribute(
      "href",
      "/racuni?strana=3",
    );
  });

  it.each([
    [1, "Pronađen 1 račun"],
    [3, "Pronađena 3 računa"],
    [12, "Pronađeno 12 računa"],
    [22, "Pronađena 22 računa"],
    [12345, "Pronađeno 12.345 računa"],
  ])("oblik teksta za %s", (count, text) => {
    renderResults({
      query: query({
        data: { results: [{ id: 1 }], page: 1, pageCount: 1, count },
      }),
    });

    expect(screen.getByRole("status")).toHaveTextContent(text);
  });

  it("strana veća od poslednje: BE vraća prvu, URL se ispravlja", () => {
    const { onPageCorrection } = renderResults({ page: 9 });

    expect(onPageCorrection).toHaveBeenCalledWith(1);
  });

  it("dok se učitavaju novi rezultati, prethodni ostaju prikazani", () => {
    const { onPageCorrection } = renderResults({
      page: 2,
      query: query({ isFetching: true, isPlaceholderData: true }),
    });

    expect(screen.getAllByText(/^Račun \d$/)).toHaveLength(2);
    expect(screen.getByText("Račun 1").closest("[aria-busy]")).toHaveAttribute(
      "aria-busy",
      "true",
    );
    // Stari podaci (strana 1) ne ispravljaju URL dok nova strana ne stigne
    expect(onPageCorrection).not.toHaveBeenCalled();
  });

  it("bez rezultata za pretragu nudi brisanje filtera", () => {
    const { onClearFilters } = renderResults({
      filtered: true,
      query: query({
        data: { results: [], page: 1, pageCount: 1, count: 0 },
      }),
    });

    expect(screen.getByText("Nema rezultata")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Obriši filtere" }));
    expect(onClearFilters).toHaveBeenCalled();
  });

  it("prazna lista bez filtera", () => {
    renderResults({
      query: query({
        data: { results: [], page: 1, pageCount: 1, count: 0 },
      }),
    });

    expect(screen.getByText("Još nemate nijedan račun")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Obriši filtere" }),
    ).not.toBeInTheDocument();
  });

  it("greška pri učitavanju nudi ponovni pokušaj", () => {
    const refetch = vi.fn();
    renderResults({
      query: query({ data: undefined, isError: true, refetch }),
    });

    expect(screen.getByText("Računi nisu učitani")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Pokušaj ponovo" }));
    expect(refetch).toHaveBeenCalled();
  });
});
