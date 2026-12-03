import { describe, expect, it } from "vitest";
import { ApiError, toApiError } from "@/api/errors";
import {
  RECEIPT_IMPORT_ERROR_MESSAGES,
  RECEIPT_IMPORT_GENERIC_MESSAGE,
  RECEIPT_IMPORT_THROTTLED_MESSAGE,
  getReceiptImportErrorMessage,
  isReceiptLinkError,
} from "@/utils/receiptImportErrors";

describe("getReceiptImportErrorMessage", () => {
  it.each([
    [400, "INVALID_URL"],
    [409, "DUPLICATE"],
    [422, "NOT_AVAILABLE"],
    [422, "UNSUPPORTED_TYPE"],
    [422, "PARSE_ERROR"],
    [502, "PURS_UNAVAILABLE"],
  ] as const)("HTTP %i sa kodom %s daje poruku tog koda", (status, code) => {
    const error = toApiError(status, { code, detail: "poruka sa BE-a" });

    expect(getReceiptImportErrorMessage(error)).toBe(
      RECEIPT_IMPORT_ERROR_MESSAGES[code],
    );
  });

  it("poruka za račun koji još nije dostupan", () => {
    const error = toApiError(422, { code: "NOT_AVAILABLE", detail: "..." });

    expect(getReceiptImportErrorMessage(error)).toBe(
      "Račun još uvek nije dostupan u sistemu Poreske uprave, pokušajte kasnije.",
    );
  });

  it.each([
    ["kod BE-a", { code: "THROTTLED", detail: "Previše zahteva." }],
    ["bez tela", null],
  ])("previše zahteva (429, %s)", (_name, body) => {
    const error = toApiError(429, body);

    expect(getReceiptImportErrorMessage(error)).toBe(
      RECEIPT_IMPORT_THROTTLED_MESSAGE,
    );
  });

  it.each([
    ["nepoznat kod", toApiError(422, { code: "NESTO_NOVO", detail: "x" })],
    ["bez tela", toApiError(500, null)],
    ["telo nije objekat", toApiError(500, "Server Error")],
    [
      "mrežna greška",
      new ApiError("Network request failed.", { code: "NETWORK_ERROR" }),
    ],
    ["obična greška", new TypeError("Failed to fetch")],
    ["nije greška", undefined],
  ])("%s -> opšta poruka", (_name, error) => {
    expect(getReceiptImportErrorMessage(error)).toBe(
      RECEIPT_IMPORT_GENERIC_MESSAGE,
    );
  });
});

describe("isReceiptLinkError", () => {
  it.each([
    [400, "INVALID_URL", true],
    [409, "DUPLICATE", true],
    [422, "UNSUPPORTED_TYPE", true],
    [422, "NOT_AVAILABLE", false],
    [422, "PARSE_ERROR", false],
    [502, "PURS_UNAVAILABLE", false],
    [429, "THROTTLED", false],
  ] as const)("HTTP %i sa kodom %s -> %s", (status, code, expected) => {
    const error = toApiError(status, { code, detail: "poruka sa BE-a" });

    expect(isReceiptLinkError(error)).toBe(expected);
  });

  it("mrežna greška nije greška linka", () => {
    expect(isReceiptLinkError(new TypeError("Failed to fetch"))).toBe(false);
  });
});
