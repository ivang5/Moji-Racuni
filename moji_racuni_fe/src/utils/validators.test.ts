import { describe, expect, it } from "vitest";
import { validateReceiptLink } from "@/utils/validators";

describe("validateReceiptLink", () => {
  it("prihvata link sa PURS-a", () => {
    expect(validateReceiptLink("https://suf.purs.gov.rs/v/?vl=abc")).toBe("");
    expect(validateReceiptLink("  https://suf.purs.gov.rs/v/?vl=abc  ")).toBe(
      "",
    );
  });

  it("odbija prazan unos", () => {
    expect(validateReceiptLink("   ")).toBe(
      "Polje za unos računa ne sme biti prazno!",
    );
  });

  it("odbija link koji nije sa PURS-a", () => {
    expect(validateReceiptLink("https://example.com/v/?vl=abc")).toBe(
      "Uneti link nije validan!",
    );
    expect(validateReceiptLink("http://suf.purs.gov.rs/v/?vl=abc")).toBe(
      "Uneti link nije validan!",
    );
  });
});
