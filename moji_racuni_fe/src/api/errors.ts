/**
 * Kodovi grešaka. BE vraća { code, detail, fieldErrors? } (moji_racuni_be/exceptions.py); kada telo
 * nema kod (npr. HTML stranica za 500 ili 502 sa proxy-ja), kod se određuje po HTTP statusu.
 */
export type ApiErrorCode =
  // Opšte greške BE-a
  | "VALIDATION_ERROR"
  | "BAD_REQUEST"
  | "NOT_AUTHENTICATED"
  | "AUTHENTICATION_FAILED"
  | "PERMISSION_DENIED"
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "THROTTLED"
  // Nalog i potvrda email adrese
  | "EMAIL_NOT_VERIFIED"
  | "TOKEN_INVALID"
  | "TOKEN_EXPIRED"
  | "EMAIL_TAKEN"
  | "EMAIL_UNAVAILABLE"
  // Uvoz računa
  | "INVALID_URL"
  | "DUPLICATE"
  | "NOT_AVAILABLE"
  | "UNSUPPORTED_TYPE"
  | "PARSE_ERROR"
  | "PURS_UNAVAILABLE"
  // Bez koda u odgovoru ili bez odgovora
  | "SERVER_ERROR"
  | "NETWORK_ERROR"
  | "UNKNOWN_ERROR";

/** Greške validacije po poljima: { polje: ["poruka", ...] }. */
export type FieldErrors = Record<string, string[]>;

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number | null;
  /** Poruka za korisnika (na srpskom) kada je BE pošalje, inače prazan tekst. */
  readonly detail: string;
  readonly fieldErrors: FieldErrors;

  constructor(
    message: string,
    options: {
      code: ApiErrorCode;
      status?: number | null;
      detail?: string;
      fieldErrors?: FieldErrors;
      cause?: unknown;
    },
  ) {
    super(message, { cause: options.cause });
    this.name = "ApiError";
    this.code = options.code;
    this.status = options.status ?? null;
    this.detail = options.detail ?? "";
    this.fieldErrors = options.fieldErrors ?? {};
  }
}

const CODE_BY_STATUS: Record<number, ApiErrorCode> = {
  400: "BAD_REQUEST",
  401: "NOT_AUTHENTICATED",
  403: "PERMISSION_DENIED",
  404: "NOT_FOUND",
  405: "METHOD_NOT_ALLOWED",
  415: "UNSUPPORTED_MEDIA_TYPE",
  429: "THROTTLED",
};

const getCodeByStatus = (status: number): ApiErrorCode =>
  CODE_BY_STATUS[status] ?? (status >= 500 ? "SERVER_ERROR" : "UNKNOWN_ERROR");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const toFieldErrors = (value: unknown): FieldErrors => {
  if (!isRecord(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter((entry): entry is [string, unknown[]] => Array.isArray(entry[1]))
      .map(([field, messages]) => [field, messages.map(String)]),
  );
};

export const toApiError = (status: number, payload: unknown): ApiError => {
  const body = isRecord(payload) ? payload : {};
  const detail = typeof body.detail === "string" ? body.detail : "";
  const code =
    typeof body.code === "string"
      ? (body.code as ApiErrorCode)
      : getCodeByStatus(status);

  return new ApiError(detail || `Request failed (${status}).`, {
    code,
    status,
    detail,
    fieldErrors: toFieldErrors(body.fieldErrors),
  });
};

export const toNetworkError = (cause?: unknown): ApiError =>
  new ApiError("Network request failed.", { code: "NETWORK_ERROR", cause });

/** Poruke greške validacije za jedno polje, spojene u jedan tekst ("" kada ih nema). */
export const fieldError = (error: unknown, field: string): string =>
  error instanceof ApiError ? (error.fieldErrors[field] ?? []).join(" ") : "";

/** Poruka za korisnika: `detail` sa BE-a ili zadata rezervna poruka. */
export const errorMessage = (error: unknown, fallback: string): string =>
  error instanceof ApiError && error.detail ? error.detail : fallback;
