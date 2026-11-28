import { ApiError } from "../api/errors";

// Kodovi grešaka uvoza računa (telo odgovora BE-a: { code, detail })
export type ReceiptImportErrorCode =
  | "INVALID_URL"
  | "DUPLICATE"
  | "NOT_AVAILABLE"
  | "UNSUPPORTED_TYPE"
  | "PARSE_ERROR"
  | "PURS_UNAVAILABLE";

export const RECEIPT_IMPORT_ERROR_MESSAGES: Record<
  ReceiptImportErrorCode,
  string
> = {
  INVALID_URL:
    "Uneti link nije validan! Unesite ceo link koji dobijete skeniranjem QR koda sa fiskalnog računa.",
  DUPLICATE: "Ovaj račun ste već uneli!",
  NOT_AVAILABLE:
    "Račun još uvek nije dostupan u sistemu Poreske uprave, pokušajte kasnije.",
  UNSUPPORTED_TYPE:
    "Mogu se uneti samo fiskalni računi prodaje (ne refundacije, kopije, predračuni, avansni računi ni računi za obuku).",
  PARSE_ERROR:
    "Podaci o računu sa sajta Poreske uprave nisu u očekivanom formatu, pa račun trenutno ne može da se unese.",
  PURS_UNAVAILABLE:
    "Sajt Poreske uprave trenutno nije dostupan, pokušajte ponovo kasnije.",
};

export const RECEIPT_IMPORT_THROTTLED_MESSAGE =
  "Previše pokušaja unosa računa, pokušajte ponovo za minut.";

export const RECEIPT_IMPORT_GENERIC_MESSAGE =
  "Došlo je do greške pri unosu računa, pokušajte ponovo!";

const isImportErrorCode = (code: unknown): code is ReceiptImportErrorCode =>
  typeof code === "string" && code in RECEIPT_IMPORT_ERROR_MESSAGES;

export const getReceiptImportErrorMessage = (error: unknown): string => {
  if (!(error instanceof ApiError)) {
    return RECEIPT_IMPORT_GENERIC_MESSAGE;
  }

  const details = error.details as { code?: unknown } | null;
  if (
    details &&
    typeof details === "object" &&
    isImportErrorCode(details.code)
  ) {
    return RECEIPT_IMPORT_ERROR_MESSAGES[details.code];
  }

  if (error.status === 429) {
    return RECEIPT_IMPORT_THROTTLED_MESSAGE;
  }

  return RECEIPT_IMPORT_GENERIC_MESSAGE;
};
