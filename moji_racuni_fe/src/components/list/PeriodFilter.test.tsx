import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PeriodFilter from "@/components/list/PeriodFilter";

describe("PeriodFilter", () => {
  it("ime dugmeta je oznaka sa izabranim periodom", () => {
    const { rerender } = render(
      <PeriodFilter id="racuni-period" onChange={vi.fn()} />,
    );

    expect(screen.getByRole("button", { name: "Period Sve" })).toBeVisible();

    rerender(
      <PeriodFilter
        id="racuni-period"
        from="2026-01-01"
        to="2026-03-31"
        onChange={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Period 01/01/2026 – 31/03/2026" }),
    ).toBeVisible();
  });
});
