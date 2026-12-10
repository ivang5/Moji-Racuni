import { z } from "zod";

/** Host i putanja stranice računa na PURS-u (ista pravila proverava i BE pri uvozu). */
const RECEIPT_HOST = "suf.purs.gov.rs";
const RECEIPT_PATHS = ["/v/", "/v"];

const isReceiptUrl = (value: string) => {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === RECEIPT_HOST &&
      RECEIPT_PATHS.includes(url.pathname)
    );
  } catch {
    return false;
  }
};

const isBlank = (value: string) => value.trim() === "";

/** Link sa QR koda fiskalnog računa (`https://suf.purs.gov.rs/v/?vl=...`). */
export const receiptLinkSchema = z
  .string()
  .trim()
  .min(1, "Polje za unos računa ne sme biti prazno!")
  .refine(isReceiptUrl, "Uneti link nije validan!");

export const usernameSchema = z
  .string()
  .trim()
  .min(1, "Korisničko ime ne može biti prazno!")
  .min(3, "Korisničko ime je previše kratko!")
  .regex(/\p{L}/u, "Korisničko ime mora sadržati barem jedno slovo!");

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Email ne može biti prazan!")
  .pipe(z.email("Email nije validan!"));

/**
 * Pravila za novu lozinku koja proverava BE (Django validatori: dužina, česte lozinke, samo cifre,
 * sličnost sa podacima korisnika). Prikazuju se unapred; FE proverava samo da lozinka nije prazna.
 */
export const PASSWORD_RULES =
  "Najmanje 8 znakova. Ne sme biti česta lozinka, samo od cifara ni slična korisničkom imenu ili email-u.";

/** Lozinka se ne skraćuje (razmaci su deo lozinke), ali ne sme biti prazna. */
export const passwordSchema = z
  .string()
  .refine((value) => !isBlank(value), "Lozinka ne može biti prazna!");

type PasswordPair = { password: string; passwordRepeat: string };

const hasPasswordPair = (value: unknown): value is PasswordPair =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as PasswordPair).password === "string" &&
  typeof (value as PasswordPair).passwordRepeat === "string";

/** Ponovljena lozinka mora biti ista kao lozinka. */
const checkPasswordRepeat = (
  { password, passwordRepeat }: PasswordPair,
  ctx: z.core.$RefinementCtx<PasswordPair>,
) => {
  let message = "";
  if (isBlank(passwordRepeat)) {
    message = isBlank(password)
      ? "Lozinka ne može biti prazna!"
      : "Morate ponoviti lozinku!";
  } else if (password !== passwordRepeat) {
    message = "Lozinke moraju biti iste!";
  }
  if (message) {
    ctx.addIssue({ code: "custom", path: ["passwordRepeat"], message });
  }
};

/** Provera se radi i kada druga polja forme nisu ispravna, da bi se sve greške prikazale odjednom. */
const passwordRepeatParams = {
  when: (payload: z.core.ParsePayload) => hasPasswordPair(payload.value),
};

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Korisničko ime ne može biti prazno!"),
  password: passwordSchema,
});

export const registrationSchema = z
  .object({
    email: emailSchema,
    username: usernameSchema,
    password: passwordSchema,
    passwordRepeat: z.string(),
  })
  .superRefine(checkPasswordRepeat, passwordRepeatParams);

export const emailVerificationResendSchema = z.object({
  email: emailSchema,
});

export const passwordResetRequestSchema = z.object({
  email: emailSchema,
});

/** Nova lozinka iz linka poslatog email-om (bez trenutne lozinke). */
export const passwordResetSchema = z
  .object({
    password: passwordSchema,
    passwordRepeat: z.string(),
  })
  .superRefine(checkPasswordRepeat, passwordRepeatParams);

export const profileInfoSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
});

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, "Unesite trenutnu lozinku!"),
    password: passwordSchema,
    passwordRepeat: z.string(),
  })
  .superRefine(checkPasswordRepeat, passwordRepeatParams);

/** Potvrda brisanja naloga lozinkom (tačnost proverava BE). */
export const accountDeleteSchema = z.object({
  password: z.string().min(1, "Unesite lozinku!"),
});

export const receiptImportSchema = z.object({
  url: receiptLinkSchema,
});

/** Najveća dužina teksta prijave i odgovora (isto ograničenje proverava i BE). */
export const REPORT_TEXT_MAX_LENGTH = 1000;
const REPORT_TEXT_MIN_LENGTH = 10;

const reportTextSchema = (emptyMessage: string) =>
  z
    .string()
    .trim()
    .min(1, emptyMessage)
    .min(
      REPORT_TEXT_MIN_LENGTH,
      `Unesite bar ${REPORT_TEXT_MIN_LENGTH} karaktera.`,
    )
    .max(
      REPORT_TEXT_MAX_LENGTH,
      `Unesite najviše ${REPORT_TEXT_MAX_LENGTH} karaktera.`,
    );

/** Prijava nepravilnosti na računu (REGULAR). */
export const receiptReportSchema = z.object({
  request: reportTextSchema("Opišite nepravilnost na računu."),
});

/** Odgovor administratora na prijavu. */
export const reportResponseSchema = z.object({
  response: reportTextSchema("Unesite odgovor na prijavu."),
});

/** Najveće dužine naziva i opisa tipa preduzeća (ista ograničenja proverava i BE). */
export const COMPANY_TYPE_NAME_MAX_LENGTH = 150;
export const COMPANY_TYPE_DESCRIPTION_MAX_LENGTH = 300;

/** Lični tip preduzeća (npr. "Market"); opis je opcion. */
export const companyTypeSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Unesite naziv tipa.")
    .max(
      COMPANY_TYPE_NAME_MAX_LENGTH,
      `Unesite najviše ${COMPANY_TYPE_NAME_MAX_LENGTH} karaktera.`,
    ),
  description: z
    .string()
    .trim()
    .max(
      COMPANY_TYPE_DESCRIPTION_MAX_LENGTH,
      `Unesite najviše ${COMPANY_TYPE_DESCRIPTION_MAX_LENGTH} karaktera.`,
    ),
});

/** Logo preduzeća: formati i najveća veličina fajla koje prihvata BE. */
export const COMPANY_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const COMPANY_IMAGE_MAX_SIZE = 2 * 1024 * 1024;

export const companyImageSchema = z.object({
  image: z
    .file("Izaberite sliku.")
    .mime(COMPANY_IMAGE_TYPES, "Dozvoljeni formati slike su JPG, PNG i WEBP.")
    .max(COMPANY_IMAGE_MAX_SIZE, "Slika može imati najviše 2 MB."),
});
