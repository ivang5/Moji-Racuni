/*
 * Oblici zahteva i odgovora API-ja. Izvedeni su iz OpenAPI šeme BE-a (openapi.gen.ts, `npm run gen:api`),
 * pa ih ne treba ručno usklađivati sa BE-om.
 *
 * DECIMAL (iznosi, količine) je broj. Datum i vreme su ISO 8601 sa pomakom lokalne zone
 * (npr. "2025-01-06T09:15:00+01:00"); prikazuju se po vremenu u Srbiji (utils/utils.ts).
 */
import type { components, operations } from "./openapi.gen";

type Schemas = components["schemas"];
type QueryOf<Operation extends keyof operations> = NonNullable<
  operations[Operation]["parameters"]["query"]
>;

export type UserRole = Schemas["RoleEnum"];

// --- Prijava ---

export type AuthTokens = Schemas["AuthTokens"];

export interface JwtPayload {
  // Novi tokeni nose string, a ranije započete sesije broj (rotacija refresh tokena kopira claim-ove)
  user_id: string | number;
  username: string;
  role: UserRole;
  exp: number;
  iat: number;
}

export type LoginInput = Schemas["MyTokenObtainPairRequest"];
export type RegistrationInput = Schemas["RegistrationRequest"];
/** Napravljen nalog (još bez prijave); verificationEmailSent false = link nije poslat. */
export type RegistrationResult = Schemas["RegistrationResult"];
export type EmailVerificationResult = Schemas["EmailVerificationResult"];
/** Email adresa ili korisničko ime naloga (tačno jedno). */
export type EmailVerificationResendInput =
  Schemas["EmailVerificationResendRequest"];
/** Email adresa naloga kojem treba nova lozinka. */
export type PasswordResetRequestInput = Schemas["PasswordResetRequest"];
/** Id naloga i token iz linka za novu lozinku. */
export type PasswordResetLink = Schemas["PasswordResetCheckRequest"];
export type PasswordResetConfirmInput = Schemas["PasswordResetConfirmRequest"];
/** Nalog iz linka za novu lozinku. */
export type PasswordResetResult = Schemas["PasswordResetResult"];

// --- Korisnici ---

export type User = Schemas["User"];
/** is_active menja samo ADMIN (blokiranje korisnika). */
export type UserUpdateInput = Schemas["AdminUserUpdateRequest"];
export type PasswordChangeInput = Schemas["PasswordChangeRequest"];
/** Brisanje sopstvenog naloga (samo REGULAR) uz lozinku. */
export type AccountDeleteInput = Schemas["AccountDeleteRequest"];

// --- Računi i stavke ---

/** Red liste računa: sve što kartica prikazuje. */
export type ReceiptListRow = Schemas["ReceiptList"];
/** Račun sa stavkama, prodajnim mestom i preduzećem (detalj, poslednji račun, odgovor uvoza). */
export type ReceiptDetail = Schemas["ReceiptDetail"];

// --- Preduzeća ---

export type CompanyListRow = Schemas["CompanyList"];
export type CompanyDetail = Schemas["CompanyDetail"];
export type CompanyType = Schemas["CompanyType"];
export type CompanyTypeInput = Schemas["CompanyTypeRequest"];

// --- Prijave ---

export type Report = Schemas["Report"];
export type ReportCreateInput = Schemas["ReportCreateRequest"];
export type ReportResponseInput = Schemas["ReportResponseRequest"];

// --- Liste ---

export type ReceiptPage = Schemas["PaginatedReceiptListList"];
export type ReportPage = Schemas["PaginatedReportList"];
export type CompanyPage = Schemas["PaginatedCompanyListList"];
export type UserPage = Schemas["PaginatedUserList"];

// Parametri lista (pretraga `q`, filteri, `sort`, `page`) su opcioni; parametar koji nije poslat ne filtrira
export type ReceiptFilterParams = QueryOf<"receipts_list">;
export type ReportFilterParams = QueryOf<"reports_list">;
export type CompanyFilterParams = QueryOf<"companies_list">;
export type UserFilterParams = QueryOf<"users_list">;

// --- Statistika ---

/** Period u formatu GGGG-MM-DD (uključive granice). */
export type DateRange = QueryOf<"stats_summary_retrieve">;

export type StatsSummary = Schemas["Summary"];
export type CompanyStat = Schemas["CompanyStat"];
export type CompanyTypeStat = Schemas["CompanyTypeStat"];
export type ValuableItem = Schemas["ValuableItem"];

export type TimeUnit = QueryOf<"stats_time_series_list">["unit"];
export type TimeSeriesValue = "count" | "spent";
/** Kanta vremenske serije: sat (0-23), ISO dan u nedelji (1 = ponedeljak) ili mesec (1-12). */
export type TimeSeriesPoint = Schemas["TimeSeriesPoint"];
/** Rangiranje preduzeća i tipova: po potrošnji ili po broju računa. */
export type TopOrder = QueryOf<"stats_companies_list">["order"];

/** PNG grafikoni za PDF (base64). */
export type StatPlots = Schemas["StatPlots"];
