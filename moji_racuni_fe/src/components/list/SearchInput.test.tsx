import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SearchInput, { SEARCH_DEBOUNCE_MS } from "@/components/list/SearchInput";

const renderSearch = (value?: string) => {
  const onChange = vi.fn();
  const view = render(
    <SearchInput
      id="pretraga"
      label="Pretraga računa"
      placeholder="Prodavnica ili PIB"
      value={value}
      onChange={onChange}
    />,
  );
  const input = screen.getByRole("searchbox", { name: "Pretraga računa" });
  const rerender = (nextValue?: string) =>
    view.rerender(
      <SearchInput
        id="pretraga"
        label="Pretraga računa"
        placeholder="Prodavnica ili PIB"
        value={nextValue}
        onChange={onChange}
      />,
    );
  return { input, onChange, rerender };
};

describe("SearchInput", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("primenjuje pretragu posle pauze u kucanju, bez razmaka na krajevima", () => {
    const { input, onChange } = renderSearch();

    fireEvent.change(input, { target: { value: "ma" } });
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 50));
    fireEvent.change(input, { target: { value: " maxi " } });
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 50));
    expect(onChange).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(50));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("maxi");
  });

  it("Enter primenjuje odmah, a Escape briše pretragu", () => {
    const { input, onChange } = renderSearch("idea");

    fireEvent.change(input, { target: { value: "idea 2" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenLastCalledWith("idea 2");

    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveValue("");
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it("dugme briše pretragu i vraća fokus u polje", () => {
    const { input, onChange } = renderSearch("idea");

    fireEvent.click(screen.getByRole("button", { name: "Obriši pretragu" }));

    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it("pretraga promenjena spolja (nazad, Obriši sve) se prikazuje u polju", () => {
    const { input, onChange, rerender } = renderSearch("idea");

    rerender("maxi");
    expect(input).toHaveValue("maxi");

    rerender(undefined);
    expect(input).toHaveValue("");
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("primenjena pretraga ne briše razmak koji se upravo kuca", () => {
    const { input, onChange, rerender } = renderSearch();

    fireEvent.change(input, { target: { value: "idea " } });
    act(() => vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS));
    expect(onChange).toHaveBeenCalledWith("idea");

    rerender("idea");
    expect(input).toHaveValue("idea ");
  });
});
