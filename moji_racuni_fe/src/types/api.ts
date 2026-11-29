/*
 * Oblici zahteva i odgovora API-ja.
 *
 * Serializer-i modela (detalj, uvoz računa, poslednji račun/prijava) vraćaju DECIMAL kao string, a
 * statistika i redovi lista kao broj. Redovi lista imaju bool kao 0/1 i datum bez vremenske zone.
 */

/** DECIMAL koji serializer vraća kao string, npr. "1234.50". */
export type DecimalString = string;

/** Bool kolona u redu liste. */
export type ListFlag = 0 | 1;

export type SortDirection = "asc" | "desc";

export type UserRole = "ADMIN" | "REGULAR";

// --- Prijava ---

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface JwtPayload {
  // Novi tokeni nose string, a ranije započete sesije broj (rotacija refresh tokena kopira claim-ove)
  user_id: string | number;
  username: string;
  role: UserRole;
  exp: number;
  iat: number;
}

export interface RegistrationInput {
  email: string;
  username: string;
  password: string;
}

// --- Korisnici ---

export interface User {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  date_joined: string;
  is_active: boolean;
}

export type UserListRow = Omit<User, "is_active"> & { is_active: ListFlag };

export interface UserUpdateInput {
  username: string;
  email: string;
  /** Menja samo ADMIN (blokiranje korisnika). */
  is_active?: boolean;
}

export interface PasswordChangeInput {
  currentPassword: string;
  password: string;
}

// --- Računi i stavke ---

export interface Receipt {
  id: number;
  date: string;
  link: string;
  // PFR broj računa; null za račune unete pre nego što se čuvao
  invoiceNumber: string | null;
  user: number;
  totalPrice: DecimalString;
  totalVat: DecimalString;
  companyUnit: number | null;
}

export type ReceiptListRow = Omit<Receipt, "totalPrice" | "totalVat"> & {
  totalPrice: number;
  totalVat: number;
};

export interface Item {
  id: number;
  measurementUnit: string;
  vatType: number;
  name: string;
  price: DecimalString;
  quantity: DecimalString;
  receipt: number;
}

// --- Preduzeća ---

export interface Company {
  tin: number;
  name: string;
  /** URL slike (npr. "/media/images/..."). */
  image: string | null;
}

export interface CompanyListRow {
  tin: number;
  name: string;
  /** Putanja slike u odnosu na MEDIA_URL (npr. "images/..."). */
  image: string | null;
}

export interface CompanyUnit {
  id: number;
  name: string;
  address: string;
  place: string;
  municipality: string;
  category: string;
  company: number | null;
}

export interface CompanyType {
  id: number;
  name: string;
  description: string;
  user: number;
}

export interface CompanyTypeInput {
  name: string;
  description: string;
}

export interface CompanyVisits {
  visits: number;
  spent: number | null;
}

// --- Prijave ---

export interface Report {
  id: number;
  date: string;
  request: string;
  response: string | null;
  closed: boolean;
  seen: boolean;
  receipt: number;
  user: number;
}

export type ReportListRow = Omit<Report, "closed" | "seen"> & {
  closed: ListFlag;
  seen: ListFlag;
};

export interface ReportCreateInput {
  receipt: number;
  request: string;
}

export interface ReportResponseInput {
  response: string;
  closed: boolean;
}

// --- Liste ---

export type Page<TKey extends string, TRow> = {
  pageCount: number;
  pageNum: number;
} & Record<TKey, TRow[]>;

export type ReceiptPage = Page<"receipts", ReceiptListRow>;
export type ReportPage = Page<"reports", ReportListRow>;
export type CompanyPage = Page<"companies", CompanyListRow>;
export type UserPage = Page<"users", UserListRow>;

interface ListParams {
  orderBy: string;
  ascendingOrder: SortDirection;
  page: number;
}

// U poljima pretrage "%" znači "bez filtera"
export interface ReceiptFilterParams extends ListParams, DateRange {
  id: string;
  unitName: string;
  tin: string;
  priceFrom: number;
  priceTo: number;
}

export interface ReportFilterParams extends ListParams, DateRange {
  id: string;
  receipt: string;
  user: string;
  request: string;
}

export interface CompanyFilterParams extends ListParams {
  name: string;
  tin: string;
  type: string;
}

export interface UserFilterParams extends ListParams {
  id: string;
  username: string;
  email: string;
}

// --- Statistika ---

/** Period u formatu GGGG-MM-DD (uključive granice). */
export interface DateRange {
  dateFrom: string;
  dateTo: string;
}

export interface TotalSpentStats {
  totalSpent: number | null;
  totalSpentVat: number | null;
  receiptsCount: number;
  mostSpentReceipt: number | null;
  avgSpentReceipt: number | null;
}

export interface MostSpentInADayStats {
  mostSpent: number | null;
}

export interface VisitedCompaniesStats {
  companyCount: number;
  unitCount: number;
}

export interface MostItemsStats {
  mostItems: number | null;
  avgItems: number | null;
}

export interface CompanyStat {
  companyTin: number;
  companyName: string;
  receiptCount: number;
  priceSum: number;
  unitCount: number;
}

export interface CompanyTypeStat {
  companyType: string;
  receiptCount: number;
  priceSum: number;
}

export type ValuableItem = Omit<Item, "price" | "quantity"> & {
  price: number;
  quantity: number;
};

export type TimeUnit = "hours" | "weekdays" | "months";
export type TimeSeriesValue = "count" | "spent";

/** Jedna kanta vremenske serije, npr. { hourNum: 9, count: 2 } ili { monthNum: 3, spent: 1500 }. */
export interface TimeSeriesPoint {
  hourNum?: number;
  dayofweek?: number;
  monthNum?: number;
  count?: number;
  spent?: number;
}

/** PNG grafikoni za PDF (base64). */
export interface StatPlots {
  receipts: string;
  spending: string;
  companies: string;
  types: string;
  items: string;
}

// --- Podaci sastavljeni od više poziva ---

/** Račun sa stavkama, prodajnim mestom i preduzećem; isti oblik vraća i uvoz računa. */
export interface ReceiptFull {
  receipt: Receipt;
  items: Item[];
  unit: CompanyUnit;
  company: Company;
}

export interface CompanyFull {
  company: Company;
  units: CompanyUnit[];
  type: CompanyType | null;
  visits: CompanyVisits;
}

export interface BaseStats {
  totalSpent: TotalSpentStats;
  visitedCompaniesInfo: VisitedCompaniesStats;
  mostVisitedCompaniesInfo: CompanyStat[];
  mostValuableItems: ValuableItem[];
  mostItems: MostItemsStats;
  mostSpentInADay: MostSpentInADayStats;
}
