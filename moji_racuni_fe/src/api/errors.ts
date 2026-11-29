export type ApiErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "TOO_MANY_REQUESTS"
  | "SERVER_ERROR"
  | "NETWORK_ERROR"
  | "UNKNOWN_ERROR";

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number | null;
  /** Telo odgovora (npr. greške validacije po poljima ili { code, detail }). */
  readonly details: unknown;

  constructor(
    message: string,
    options: {
      code: ApiErrorCode;
      status?: number | null;
      details?: unknown;
    },
  ) {
    super(message);
    this.name = "ApiError";
    this.code = options.code;
    this.status = options.status ?? null;
    this.details = options.details ?? null;
  }
}

const CODE_BY_STATUS: Record<number, ApiErrorCode> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  429: "TOO_MANY_REQUESTS",
};

const getCodeByStatus = (status: number): ApiErrorCode =>
  CODE_BY_STATUS[status] ?? (status >= 500 ? "SERVER_ERROR" : "UNKNOWN_ERROR");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const getErrorMessage = (payload: unknown, fallback: string): string => {
  if (isRecord(payload)) {
    if (typeof payload.detail === "string") {
      return payload.detail;
    }
    if (typeof payload.message === "string") {
      return payload.message;
    }
  }

  return fallback;
};

export const toApiError = (status: number, payload: unknown): ApiError =>
  new ApiError(getErrorMessage(payload, `Request failed (${status}).`), {
    code: getCodeByStatus(status),
    status,
    details: payload,
  });

export const toNetworkError = (cause?: unknown): ApiError =>
  new ApiError("Network request failed.", {
    code: "NETWORK_ERROR",
    details: cause,
  });

/** Poruke greške validacije za jedno polje ({ polje: ["poruka", ...] }), spojene u jedan tekst. */
export const fieldError = (error: unknown, field: string): string => {
  if (!(error instanceof ApiError) || !isRecord(error.details)) {
    return "";
  }

  const messages = error.details[field];
  return Array.isArray(messages) ? messages.join(" ") : "";
};
