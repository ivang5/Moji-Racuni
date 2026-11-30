import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useParams } from "react-router";
import { describe, expect, it } from "vitest";
import ListPagination from "@/components/common/ListPagination";

const ListPage = () => {
  const page = Number(useParams().page ?? 1);
  return (
    <>
      <p>Trenutna strana: {page}</p>
      <ListPagination
        page={page}
        pageCount={12}
        getHref={(nextPage) => `/racuni/strana/${nextPage}`}
      />
    </>
  );
};

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="racuni/strana/:page" element={<ListPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe("ListPagination", () => {
  it("prikazuje linkove strana i označava trenutnu", () => {
    renderAt("/racuni/strana/1");

    expect(screen.getByRole("navigation", { name: "Strane" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Strana 1" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Strana 12" })).toHaveAttribute(
      "href",
      "/racuni/strana/12",
    );
    // Na prvoj strani nema prethodne
    const previous = screen.getByRole("link", { name: "Prethodna strana" });
    expect(previous).toHaveAttribute("aria-disabled", "true");
    expect(previous).not.toHaveAttribute("href");
  });

  it("klik navigira kroz router", () => {
    renderAt("/racuni/strana/5");

    fireEvent.click(screen.getByRole("link", { name: "Sledeća strana" }));
    expect(screen.getByText("Trenutna strana: 6")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Strana 6" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("ne prikazuje se kada postoji jedna strana", () => {
    const { container } = render(
      <MemoryRouter>
        <ListPagination page={1} pageCount={1} getHref={String} />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
