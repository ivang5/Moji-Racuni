import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PriceRangeFilter from "@/components/list/PriceRangeFilter";

describe("PriceRangeFilter", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const renderFilter = (from?: number, to?: number) => {
    const onChange = vi.fn();
    const view = render(
      <PriceRangeFilter id="cena" from={from} to={to} onChange={onChange} />,
    );
    return {
      onChange,
      view,
      fromInput: screen.getByRole("textbox", { name: "Od" }),
      toInput: screen.getByRole("textbox", { name: "Do" }),
    };
  };

  it("primenjuje opseg posle pauze; prihvata decimalni zarez", () => {
    const { onChange, fromInput, toInput } = renderFilter();

    fireEvent.change(fromInput, { target: { value: "500" } });
    fireEvent.change(toInput, { target: { value: "1500,50" } });
    act(() => vi.advanceTimersByTime(500));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(500, 1500.5);
  });

  it("neispravan iznos i obrnut opseg se ne primenjuju i imaju poruku", () => {
    const { onChange, fromInput, toInput } = renderFilter();

    fireEvent.change(fromInput, { target: { value: "abc" } });
    act(() => vi.advanceTimersByTime(500));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unesite iznos u dinarima",
    );
    expect(fromInput).toHaveAttribute("aria-invalid", "true");
    expect(fromInput).toHaveAccessibleDescription(
      "Unesite iznos u dinarima, npr. 1500 ili 1500,50.",
    );

    fireEvent.change(fromInput, { target: { value: "2000" } });
    fireEvent.change(toInput, { target: { value: "100" } });
    act(() => vi.advanceTimersByTime(500));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Cena do ne može biti manja od cene od.",
    );
    expect(toInput).toHaveAttribute("aria-invalid", "true");
  });

  it("opseg uklonjen spolja (chip) prazni polja", () => {
    const { onChange, view, fromInput, toInput } = renderFilter(500, 1000);
    expect(fromInput).toHaveValue("500");

    view.rerender(<PriceRangeFilter id="cena" onChange={onChange} />);

    expect(fromInput).toHaveValue("");
    expect(toInput).toHaveValue("");
    act(() => vi.advanceTimersByTime(500));
    expect(onChange).not.toHaveBeenCalled();
  });
});
