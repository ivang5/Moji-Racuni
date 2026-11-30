import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError, type ApiErrorCode } from "@/api/errors";

/** Greška forme koja nije vezana za polje (prikazuje se iznad dugmeta za slanje). */
export const SERVER_ERROR = "root.serverError" as const;

type ApplyApiErrorsOptions<T extends FieldValues> = {
  /** Polja forme koja mogu dobiti grešku sa BE-a; greške ostalih polja idu u `root.serverError`. */
  fields: readonly Path<T>[];
  /** Ime polja na BE-u -> polje forme, kada se razlikuju (npr. `{ img: "image" }`). */
  fieldMap?: Partial<Record<string, Path<T>>>;
  /** Poruke po kodu greške; imaju prednost nad porukom sa BE-a (npr. `{ THROTTLED: "..." }`). */
  messages?: Partial<Record<ApiErrorCode, string>>;
  /** Poruka kada greška nema poruku za korisnika (mrežna greška, 500...). */
  fallback: string;
};

/**
 * Upisuje grešku API-ja u React Hook Form: `fieldErrors` uz odgovarajuća polja (fokus na prvo
 * po redosledu `fields`), a ostalo (`detail`, poruka po kodu ili `fallback`) u `root.serverError`.
 *
 * BE šalje `fieldErrors` samo uz `VALIDATION_ERROR`; tada je `detail` opšti tekst ("Podaci nisu
 * ispravni."), pa se ne prikazuje kada je bar jedna greška upisana uz polje.
 */
export const applyApiErrors = <T extends FieldValues>(
  setError: UseFormSetError<T>,
  error: unknown,
  { fields, fieldMap, messages, fallback }: ApplyApiErrorsOptions<T>,
) => {
  if (!(error instanceof ApiError)) {
    setError(SERVER_ERROR, { type: "server", message: fallback });
    return;
  }

  const matched: [Path<T>, string][] = [];
  const unmatched: string[] = [];
  for (const [name, fieldMessages] of Object.entries(error.fieldErrors)) {
    const field = fieldMap?.[name] ?? (name as Path<T>);
    if (fields.includes(field)) {
      matched.push([field, fieldMessages.join(" ")]);
    } else {
      unmatched.push(...fieldMessages);
    }
  }
  matched
    .sort(([a], [b]) => fields.indexOf(a) - fields.indexOf(b))
    .forEach(([field, message], index) =>
      setError(
        field,
        { type: "server", message },
        { shouldFocus: index === 0 },
      ),
    );

  const message =
    messages?.[error.code] ??
    (matched.length > 0
      ? unmatched.join(" ")
      : unmatched.join(" ") || error.detail || fallback);
  if (message) {
    setError(SERVER_ERROR, { type: "server", message });
  }
};
