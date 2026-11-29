import { describe, expect, it } from "vitest";
import { parsePageParam } from "./usePaginatedListState";

describe("parsePageParam", () => {
  it("bez parametra je prva strana", () => {
    expect(parsePageParam(undefined)).toBe(1);
  });

  it("prihvata samo pozitivne cele brojeve", () => {
    expect(parsePageParam("1")).toBe(1);
    expect(parsePageParam("12")).toBe(12);
    for (const invalid of ["0", "-2", "2abc", "1.5", "", "01", "strana"]) {
      expect(parsePageParam(invalid)).toBeNull();
    }
  });
});
