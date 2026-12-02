import { describe, expect, it } from "vitest";
import type { z } from "zod";
import {
  emailSchema,
  loginSchema,
  passwordChangeSchema,
  passwordSchema,
  profileInfoSchema,
  receiptImportSchema,
  receiptLinkSchema,
  receiptReportSchema,
  registrationSchema,
  reportResponseSchema,
  usernameSchema,
} from "@/lib/validation/schemas";

/** Prva poruka po polju, kao što je prikazuje forma (zodResolver, criteriaMode "firstError"). */
const errorsOf = (schema: z.ZodType, value: unknown) => {
  const result = schema.safeParse(value);
  const errors: Record<string, string> = {};
  for (const issue of result.error?.issues ?? []) {
    const path = issue.path.join(".");
    errors[path] ??= issue.message;
  }
  return errors;
};

const firstError = (schema: z.ZodType, value: unknown) =>
  schema.safeParse(value).error?.issues[0]?.message ?? "";

describe("receiptLinkSchema", () => {
  it.each([
    "https://suf.purs.gov.rs/v/?vl=abc",
    "https://suf.purs.gov.rs/v?vl=abc",
    "HTTPS://SUF.PURS.GOV.RS/v/?vl=abc",
    "  https://suf.purs.gov.rs/v/?vl=abc  ",
  ])("prihvata link računa sa PURS-a: %s", (link) => {
    expect(receiptLinkSchema.safeParse(link).success).toBe(true);
  });

  it("vraća link bez razmaka na krajevima", () => {
    expect(receiptLinkSchema.parse("  https://suf.purs.gov.rs/v/?vl=a  ")).toBe(
      "https://suf.purs.gov.rs/v/?vl=a",
    );
  });

  it("odbija prazan unos", () => {
    expect(firstError(receiptLinkSchema, "   ")).toBe(
      "Polje za unos računa ne sme biti prazno!",
    );
  });

  it.each([
    "http://suf.purs.gov.rs/v/?vl=abc",
    "https://example.com/v/?vl=abc",
    "https://suf.purs.gov.rs.example.com/v/?vl=abc",
    "https://suf.purs.gov.rs/",
    "https://suf.purs.gov.rs/Error/Forbidden",
    "suf.purs.gov.rs/v/?vl=abc",
    "nije link",
  ])("odbija link koji nije link računa: %s", (link) => {
    expect(firstError(receiptLinkSchema, link)).toBe(
      "Uneti link nije validan!",
    );
  });
});

describe("usernameSchema", () => {
  it.each([
    ["", "Korisničko ime ne može biti prazno!"],
    ["   ", "Korisničko ime ne može biti prazno!"],
    ["ab", "Korisničko ime je previše kratko!"],
    [" a1 ", "Korisničko ime je previše kratko!"],
    ["12", "Korisničko ime je previše kratko!"],
    ["123", "Korisničko ime mora sadržati barem jedno slovo!"],
    ["1_2", "Korisničko ime mora sadržati barem jedno slovo!"],
  ])("%j -> %s", (username, message) => {
    expect(firstError(usernameSchema, username)).toBe(message);
  });

  it.each(["qa_regular", "ana", "đura", "a12"])("prihvata %j", (username) => {
    expect(usernameSchema.safeParse(username).success).toBe(true);
  });
});

describe("emailSchema", () => {
  it.each([
    ["", "Email ne može biti prazan!"],
    ["  ", "Email ne može biti prazan!"],
    ["qa", "Email nije validan!"],
    ["qa@example", "Email nije validan!"],
    ["qa@@example.com", "Email nije validan!"],
  ])("%j -> %s", (email, message) => {
    expect(firstError(emailSchema, email)).toBe(message);
  });

  it("prihvata email i uklanja razmake na krajevima", () => {
    expect(emailSchema.parse(" qa@example.com ")).toBe("qa@example.com");
  });
});

describe("passwordSchema", () => {
  it("odbija praznu lozinku i lozinku od samih razmaka", () => {
    expect(firstError(passwordSchema, "")).toBe("Lozinka ne može biti prazna!");
    expect(firstError(passwordSchema, "   ")).toBe(
      "Lozinka ne može biti prazna!",
    );
  });

  it("ne menja lozinku (razmaci su deo lozinke)", () => {
    expect(passwordSchema.parse(" tajna ")).toBe(" tajna ");
  });
});

describe("loginSchema", () => {
  it("traži korisničko ime i lozinku", () => {
    expect(errorsOf(loginSchema, { username: "", password: "" })).toEqual({
      username: "Korisničko ime ne može biti prazno!",
      password: "Lozinka ne može biti prazna!",
    });
  });

  it("ne proverava dužinu korisničkog imena (postojeći nalozi)", () => {
    expect(
      loginSchema.safeParse({ username: "ab", password: "x" }).success,
    ).toBe(true);
  });
});

describe("registrationSchema", () => {
  const valid = {
    email: "qa@example.com",
    username: "qa_novi",
    password: "QaLozinka-2026",
    passwordRepeat: "QaLozinka-2026",
  };

  it("prihvata ispravne podatke", () => {
    expect(registrationSchema.safeParse(valid).success).toBe(true);
  });

  it("prijavljuje sve greške odjednom, i ponovljenu lozinku", () => {
    expect(
      errorsOf(registrationSchema, {
        email: "",
        username: "ab",
        password: "jedna",
        passwordRepeat: "druga",
      }),
    ).toEqual({
      email: "Email ne može biti prazan!",
      username: "Korisničko ime je previše kratko!",
      passwordRepeat: "Lozinke moraju biti iste!",
    });
  });

  it.each([
    ["", "", "Lozinka ne može biti prazna!"],
    ["tajna", "", "Morate ponoviti lozinku!"],
    ["tajna", "   ", "Morate ponoviti lozinku!"],
    ["tajna", "tajna ", "Lozinke moraju biti iste!"],
  ])(
    "lozinka %j i ponovljena %j -> %s",
    (password, passwordRepeat, message) => {
      expect(
        errorsOf(registrationSchema, { ...valid, password, passwordRepeat })
          .passwordRepeat,
      ).toBe(message);
    },
  );
});

describe("profileInfoSchema", () => {
  it("proverava korisničko ime i email", () => {
    expect(
      errorsOf(profileInfoSchema, { username: "123", email: "qa" }),
    ).toEqual({
      username: "Korisničko ime mora sadržati barem jedno slovo!",
      email: "Email nije validan!",
    });
  });
});

describe("passwordChangeSchema", () => {
  it("traži trenutnu lozinku, novu lozinku i ponovljenu lozinku", () => {
    expect(
      errorsOf(passwordChangeSchema, {
        currentPassword: "",
        password: "",
        passwordRepeat: "",
      }),
    ).toEqual({
      currentPassword: "Unesite trenutnu lozinku!",
      password: "Lozinka ne može biti prazna!",
      passwordRepeat: "Lozinka ne može biti prazna!",
    });
  });

  it("prihvata ispravne podatke", () => {
    expect(
      passwordChangeSchema.safeParse({
        currentPassword: "stara",
        password: "nova-lozinka",
        passwordRepeat: "nova-lozinka",
      }).success,
    ).toBe(true);
  });
});

describe("receiptImportSchema", () => {
  it("proverava polje url", () => {
    expect(errorsOf(receiptImportSchema, { url: "" })).toEqual({
      url: "Polje za unos računa ne sme biti prazno!",
    });
  });
});

describe("receiptReportSchema i reportResponseSchema", () => {
  it.each([
    ["", "Opišite nepravilnost na računu."],
    ["   ", "Opišite nepravilnost na računu."],
    ["123456789", "Unesite bar 10 karaktera."],
    // Razmaci na krajevima se ne računaju
    ["  123456789  ", "Unesite bar 10 karaktera."],
    ["a".repeat(1001), "Unesite najviše 1000 karaktera."],
  ])("prijava %j: %s", (request, message) => {
    expect(errorsOf(receiptReportSchema, { request })).toEqual({
      request: message,
    });
  });

  it("prijava: prihvata 10 i 1000 karaktera i skraćuje razmake", () => {
    expect(receiptReportSchema.parse({ request: "  1234567890  " })).toEqual({
      request: "1234567890",
    });
    expect(
      receiptReportSchema.safeParse({ request: "a".repeat(1000) }).success,
    ).toBe(true);
  });

  it("odgovor ima istu dužinu i svoju poruku za prazno polje", () => {
    expect(errorsOf(reportResponseSchema, { response: " " })).toEqual({
      response: "Unesite odgovor na prijavu.",
    });
    expect(errorsOf(reportResponseSchema, { response: "kratko" })).toEqual({
      response: "Unesite bar 10 karaktera.",
    });
    expect(
      reportResponseSchema.safeParse({ response: "Hvala na prijavi." }).success,
    ).toBe(true);
  });
});
