import { describe, expect, it, vi } from "vitest";
import type { UseFormSetError } from "react-hook-form";
import { ApiError } from "@/api/errors";
import { applyApiErrors, SERVER_ERROR } from "@/lib/validation/applyApiErrors";

type Values = { username: string; email: string; image: string };

const setup = () => {
  const setError = vi.fn() as unknown as UseFormSetError<Values> & {
    mock: { calls: unknown[][] };
  };
  return setError;
};

const validationError = (fieldErrors: Record<string, string[]>) =>
  new ApiError("Podaci nisu ispravni.", {
    code: "VALIDATION_ERROR",
    status: 400,
    detail: "Podaci nisu ispravni.",
    fieldErrors,
  });

const options = {
  fields: ["username", "email", "image"] as const,
  fallback: "Došlo je do greške.",
};

describe("applyApiErrors", () => {
  it("greške po poljima upisuje uz polja i fokusira prvo", () => {
    const setError = setup();
    applyApiErrors(
      setError,
      validationError({
        username: ["Korisničko ime je zauzeto."],
        email: ["Email je zauzet.", "Email nije validan."],
      }),
      options,
    );

    expect(setError.mock.calls).toEqual([
      [
        "username",
        { type: "server", message: "Korisničko ime je zauzeto." },
        { shouldFocus: true },
      ],
      [
        "email",
        { type: "server", message: "Email je zauzet. Email nije validan." },
        { shouldFocus: false },
      ],
    ]);
  });

  it("fokusira prvo polje po redosledu forme, ne po redosledu odgovora", () => {
    const setError = setup();
    applyApiErrors(
      setError,
      validationError({
        email: ["Email je zauzet."],
        username: ["Korisničko ime je zauzeto."],
      }),
      options,
    );

    expect(setError.mock.calls.map(([field, , opts]) => [field, opts])).toEqual(
      [
        ["username", { shouldFocus: true }],
        ["email", { shouldFocus: false }],
      ],
    );
  });

  it("mapira ime polja sa BE-a na polje forme", () => {
    const setError = setup();
    applyApiErrors(
      setError,
      validationError({ img: ["Slika je prevelika."] }),
      {
        ...options,
        fieldMap: { img: "image" },
      },
    );

    expect(setError.mock.calls).toEqual([
      [
        "image",
        { type: "server", message: "Slika je prevelika." },
        { shouldFocus: true },
      ],
    ]);
  });

  it("greške polja kojih nema u formi idu u root.serverError", () => {
    const setError = setup();
    applyApiErrors(
      setError,
      validationError({
        username: ["Korisničko ime je zauzeto."],
        password: ["Lozinka je prekratka."],
      }),
      options,
    );

    expect(setError.mock.calls).toContainEqual([
      SERVER_ERROR,
      { type: "server", message: "Lozinka je prekratka." },
    ]);
  });

  it("bez grešaka po poljima prikazuje detail sa BE-a", () => {
    const setError = setup();
    applyApiErrors(
      setError,
      new ApiError("Ovaj račun ste već uneli!", {
        code: "DUPLICATE",
        status: 409,
        detail: "Ovaj račun ste već uneli!",
      }),
      options,
    );

    expect(setError.mock.calls).toEqual([
      [SERVER_ERROR, { type: "server", message: "Ovaj račun ste već uneli!" }],
    ]);
  });

  it("poruka po kodu greške ima prednost nad detail-om", () => {
    const setError = setup();
    applyApiErrors(
      setError,
      new ApiError("Throttled.", {
        code: "THROTTLED",
        status: 429,
        detail: "Request was throttled.",
      }),
      { ...options, messages: { THROTTLED: "Previše pokušaja." } },
    );

    expect(setError.mock.calls).toEqual([
      [SERVER_ERROR, { type: "server", message: "Previše pokušaja." }],
    ]);
  });

  it("bez poruke za korisnika koristi rezervnu poruku", () => {
    const setError = setup();
    applyApiErrors(
      setError,
      new ApiError("Server error.", { code: "SERVER_ERROR", status: 500 }),
      options,
    );
    applyApiErrors(setError, new Error("Nešto drugo"), options);

    expect(setError.mock.calls).toEqual([
      [SERVER_ERROR, { type: "server", message: "Došlo je do greške." }],
      [SERVER_ERROR, { type: "server", message: "Došlo je do greške." }],
    ]);
  });
});
