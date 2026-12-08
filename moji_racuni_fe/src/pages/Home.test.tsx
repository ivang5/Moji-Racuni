import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter, type InitialEntry } from "react-router";
import type { MouseEvent } from "react";
import { toast, type Action } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, toApiError } from "@/api/errors";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import { NEW_USER_STATE } from "@/lib/authNavigation";
import Home from "@/pages/Home";
import {
  getLastReceipt,
  getReceipt,
  importReceipt,
} from "@/services/receiptService";
import { getLastReport } from "@/services/reportService";
import { getStatsSummary } from "@/services/statsService";
import type {
  CompanyStat,
  DateRange,
  ReceiptDetail,
  Report,
  StatsSummary,
  UserRole,
  ValuableItem,
} from "@/types/api";
import { getAllTime, getLastMonth, getThisMonth } from "@/utils/utils";
import {
  RECEIPT_IMPORT_ERROR_MESSAGES,
  RECEIPT_IMPORT_GENERIC_MESSAGE,
  RECEIPT_IMPORT_THROTTLED_MESSAGE,
} from "@/utils/receiptImportErrors";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/receiptService", () => ({
  getLastReceipt: vi.fn(),
  getReceipt: vi.fn(),
  importReceipt: vi.fn(),
  deleteReceipt: vi.fn(),
}));
vi.mock("@/services/reportService", () => ({
  getLastReport: vi.fn(),
  createReport: vi.fn(),
}));
vi.mock("@/services/statsService", () => ({ getStatsSummary: vi.fn() }));

const RECEIPT: ReceiptDetail = {
  id: 699,
  date: "2026-11-25T07:49:28+01:00",
  link: "https://suf.purs.gov.rs/v/?vl=SEED-1",
  invoiceNumber: "ABCD1234-ABCD1234-100",
  totalPrice: 2082.08,
  totalVat: 272.72,
  items: [
    {
      id: 1,
      name: "Deterdžent",
      measurementUnit: "KOM",
      vatType: 20,
      price: 1101.29,
      quantity: 1,
    },
  ],
  companyUnit: {
    id: 3,
    name: "Market Šumadija 2",
    address: "Kralja Petra I 5",
    place: "Beograd",
    municipality: "Stari grad",
    category: "Promet",
  },
  company: { tin: 900000001, name: "Market Šumadija", image: null },
};

const IMPORTED: ReceiptDetail = {
  ...RECEIPT,
  id: 700,
  items: [
    {
      id: 2,
      name: "Kafa u zrnu",
      measurementUnit: "KOM",
      vatType: 20,
      price: 1299.99,
      quantity: 1,
    },
  ],
};

const REPORT: Report = {
  id: 40,
  date: "2026-12-02T17:08:02+01:00",
  request: "Cena deterdženta ne odgovara ceni na polici.",
  response: null,
  closed: false,
  seen: false,
  receipt: 699,
  user: 38,
  username: "qa_regular",
};

const company = (overrides: Partial<CompanyStat>): CompanyStat => ({
  companyTin: 900000001,
  companyName: "Market Šumadija",
  receiptCount: 1,
  priceSum: 100,
  unitCount: 1,
  ...overrides,
});

const item = (overrides: Partial<ValuableItem>): ValuableItem => ({
  id: 1,
  measurementUnit: "KOM",
  vatType: 20,
  name: "Kafa",
  price: 100,
  quantity: 1,
  receipt: 699,
  ...overrides,
});

const summary = (overrides: Partial<StatsSummary> = {}): StatsSummary => ({
  totalSpent: 1000,
  totalSpentVat: 150,
  receiptsCount: 4,
  mostSpentReceipt: 500,
  avgSpentReceipt: 250,
  mostSpentInADay: 600,
  companyCount: 2,
  unitCount: 3,
  mostItems: 10,
  avgItems: 5,
  topCompany: company({ receiptCount: 2, priceSum: 1000 }),
  topItem: item({ price: 300 }),
  ...overrides,
});

const EMPTY_SUMMARY = summary({
  totalSpent: null,
  totalSpentVat: null,
  receiptsCount: 0,
  mostSpentReceipt: null,
  avgSpentReceipt: null,
  mostSpentInADay: null,
  companyCount: 0,
  unitCount: 0,
  mostItems: null,
  avgItems: null,
  topCompany: null,
  topItem: null,
});

/** Tekući mesec u odnosu na prošli (summary()): +50%, -25%, 0%, +50%, -10%, +50%. */
const THIS_MONTH = summary({
  totalSpent: 1500,
  receiptsCount: 3,
  unitCount: 3,
  topCompany: company({
    companyName: "Pekara Klas",
    receiptCount: 3,
    priceSum: 900,
  }),
  topItem: item({ name: "Kafa u zrnu", price: 450 }),
});

const ALL_TIME = summary({ totalSpent: 25000, receiptsCount: 40 });

const sameRange = (a: DateRange, b: DateRange) =>
  a.dateFrom === b.dateFrom && a.dateTo === b.dateTo;

/** Odgovor statistike po periodu; nepoznat period nema računa. */
const mockSummaries = (byPeriod: {
  thisMonth?: StatsSummary;
  lastMonth?: StatsSummary;
  all?: StatsSummary;
}) =>
  vi.mocked(getStatsSummary).mockImplementation(async (range) => {
    if (sameRange(range, getThisMonth())) {
      return byPeriod.thisMonth ?? EMPTY_SUMMARY;
    }
    if (sameRange(range, getLastMonth())) {
      return byPeriod.lastMonth ?? EMPTY_SUMMARY;
    }
    if (sameRange(range, getAllTime())) {
      return byPeriod.all ?? EMPTY_SUMMARY;
    }
    return EMPTY_SUMMARY;
  });

const renderHome = (role: UserRole = "REGULAR", entry: InitialEntry = "/") => {
  const auth: AuthContextValue = {
    user: { user_id: "7", username: "qa_korisnik", role, exp: 0, iat: 0 },
    loggedOut: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  };
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[entry]}>
          <Home />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
};

/** Kartica statistike po naslovu. */
const statCard = async (title: string) => {
  const heading = await screen.findByRole("heading", { name: title });
  return heading.closest<HTMLElement>("[data-slot=card]")!;
};

/** Trend bedževi kartice: tekst bez opisa za čitače ekrana, smer i da li je upozorenje. */
const trends = (card: HTMLElement) =>
  Array.from(card.querySelectorAll<HTMLElement>("[data-trend]")).map(
    (badge) => ({
      text: badge.textContent,
      trend: badge.dataset.trend,
      tone: badge.className.includes("bg-warning")
        ? "warning"
        : badge.dataset.variant,
    }),
  );

const linkInput = () => screen.getByLabelText("Link fiskalnog računa");

const submitLink = (value: string) => {
  fireEvent.change(linkInput(), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Dodaj račun" }));
};

const VALID_LINK = "https://suf.purs.gov.rs/v/?vl=NOVI-RACUN";

beforeEach(() => {
  vi.mocked(getLastReceipt).mockResolvedValue(RECEIPT);
  vi.mocked(getLastReport).mockResolvedValue(REPORT);
  vi.mocked(getReceipt).mockResolvedValue(IMPORTED);
  mockSummaries({ thisMonth: THIS_MONTH, lastMonth: summary(), all: ALL_TIME });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("Početna: statistika", () => {
  it("prikazuje vrednosti tekućeg meseca i promene u odnosu na prošli", async () => {
    renderHome();

    const total = await statCard("Ukupno potrošeno");
    expect(within(total).getByText("1.500,00 RSD")).toBeInTheDocument();
    // Rast potrošnje je upozorenje, a broj računa i poseta je neutralan
    expect(trends(total)).toEqual([
      {
        text: "+50% u odnosu na prošli mesec",
        trend: "up",
        tone: "warning",
      },
    ]);
    expect(trends(await statCard("Broj računa"))).toEqual([
      {
        text: "-25% u odnosu na prošli mesec",
        trend: "down",
        tone: "secondary",
      },
    ]);
    // Bez promene (0%) nema bedža
    const units = await statCard("Posećene prodavnice");
    expect(within(units).getByText("3")).toBeInTheDocument();
    expect(trends(units)).toEqual([]);

    const topCompany = await statCard("Najposećenije preduzeće");
    expect(within(topCompany).getByText("Pekara Klas")).toBeInTheDocument();
    expect(within(topCompany).getByText("900,00 RSD")).toBeInTheDocument();
    // Pad potrošnje je zelen (osnovna varijanta)
    expect(trends(topCompany)).toEqual([
      {
        text: "+50% u odnosu na prošli mesec",
        trend: "up",
        tone: "secondary",
      },
      {
        text: "-10% u odnosu na prošli mesec",
        trend: "down",
        tone: "default",
      },
    ]);

    const topItem = await statCard("Najskuplji proizvod");
    expect(within(topItem).getByText("Kafa u zrnu")).toBeInTheDocument();
    expect(within(topItem).getByText("450,00 RSD")).toBeInTheDocument();
    expect(trends(topItem)).toEqual([
      {
        text: "+50% u odnosu na prošli mesec",
        trend: "up",
        tone: "warning",
      },
    ]);
  });

  it("za period Sve nema procenata ni prethodnog perioda", async () => {
    renderHome();
    await statCard("Ukupno potrošeno");

    fireEvent.click(screen.getByRole("button", { name: "Sve" }));

    expect(await screen.findByText("25.000,00 RSD")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sve" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(document.querySelectorAll("[data-trend]")).toHaveLength(0);
    expect(getStatsSummary).toHaveBeenCalledTimes(3);
  });

  it("ponovni klik na izabran period ga ne poništava", async () => {
    renderHome();
    await statCard("Ukupno potrošeno");

    fireEvent.click(screen.getByRole("button", { name: "Mesec" }));

    expect(screen.getByRole("button", { name: "Mesec" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText("1.500,00 RSD")).toBeInTheDocument();
  });

  it("prazan mesec nudi prikaz svih računa", async () => {
    mockSummaries({ lastMonth: summary(), all: ALL_TIME });
    renderHome();

    expect(
      await screen.findByText("Nema računa u ovom mesecu"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Prikaži sve" }));

    expect(await screen.findByText("25.000,00 RSD")).toBeInTheDocument();
  });

  it("korisnik bez računa dobija poziv da doda prvi", async () => {
    vi.mocked(getLastReceipt).mockResolvedValue(null);
    mockSummaries({});
    renderHome();

    expect(await screen.findByText("Dodajte prvi račun")).toBeInTheDocument();
    expect(screen.getByText("Još nemate nijedan račun")).toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: "Period statistike" }),
    ).not.toBeInTheDocument();
  });

  it("greška pri učitavanju statistike nudi ponovni pokušaj", async () => {
    vi.mocked(getStatsSummary).mockRejectedValue(
      new ApiError("Server error.", { code: "SERVER_ERROR" }),
    );
    renderHome();

    expect(
      await screen.findByText("Statistika nije učitana"),
    ).toBeInTheDocument();
    mockSummaries({ thisMonth: THIS_MONTH, lastMonth: summary() });
    fireEvent.click(screen.getByRole("button", { name: "Pokušaj ponovo" }));

    expect(await screen.findByText("1.500,00 RSD")).toBeInTheDocument();
  });
});

describe("Početna: unos računa", () => {
  it("proverava link pre slanja", async () => {
    renderHome();

    submitLink("   ");
    expect(
      await screen.findByText("Polje za unos računa ne sme biti prazno!"),
    ).toBeInTheDocument();

    submitLink("https://example.com/v/?vl=abc");
    expect(
      await screen.findByText("Uneti link nije validan!"),
    ).toBeInTheDocument();
    expect(linkInput()).toHaveAttribute("aria-invalid", "true");
    expect(importReceipt).not.toHaveBeenCalled();
  });

  it("dodaje račun, prazni polje i nudi prikaz računa iz toast-a", async () => {
    vi.mocked(importReceipt).mockResolvedValue(IMPORTED);
    renderHome();

    submitLink(`  ${VALID_LINK}  `);

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Račun je uspešno dodat.",
        expect.objectContaining({
          action: expect.objectContaining({ label: "Pogledaj račun" }),
        }),
      ),
    );
    expect(vi.mocked(importReceipt).mock.calls[0]?.[0]).toBe(VALID_LINK);
    expect(linkInput()).toHaveValue("");

    const options = vi.mocked(toast.success).mock.calls[0]?.[1];
    const action = options?.action as Action;
    act(() => action.onClick({} as MouseEvent<HTMLButtonElement>));

    const dialog = await screen.findByRole("dialog", { name: "Račun #700" });
    expect(within(dialog).getByText("Kafa u zrnu")).toBeInTheDocument();
  });

  it.each([
    [400, "INVALID_URL"],
    [409, "DUPLICATE"],
    [422, "UNSUPPORTED_TYPE"],
  ] as const)(
    "greška linka (%i %s) se prikazuje uz polje",
    async (status, code) => {
      vi.mocked(importReceipt).mockRejectedValue(
        toApiError(status, { code, detail: "poruka sa BE-a" }),
      );
      renderHome();

      submitLink(VALID_LINK);

      expect(
        await screen.findByText(RECEIPT_IMPORT_ERROR_MESSAGES[code]),
      ).toBeInTheDocument();
      expect(linkInput()).toHaveAttribute("aria-invalid", "true");
      expect(linkInput()).toHaveValue(VALID_LINK);
      expect(screen.queryByText("Račun nije dodat")).not.toBeInTheDocument();
    },
  );

  it.each([
    [
      "NOT_AVAILABLE",
      toApiError(422, { code: "NOT_AVAILABLE", detail: "x" }),
      RECEIPT_IMPORT_ERROR_MESSAGES.NOT_AVAILABLE,
    ],
    [
      "PARSE_ERROR",
      toApiError(422, { code: "PARSE_ERROR", detail: "x" }),
      RECEIPT_IMPORT_ERROR_MESSAGES.PARSE_ERROR,
    ],
    [
      "PURS_UNAVAILABLE",
      toApiError(502, { code: "PURS_UNAVAILABLE", detail: "x" }),
      RECEIPT_IMPORT_ERROR_MESSAGES.PURS_UNAVAILABLE,
    ],
    [
      "THROTTLED",
      toApiError(429, { code: "THROTTLED", detail: "x" }),
      RECEIPT_IMPORT_THROTTLED_MESSAGE,
    ],
    [
      "mrežna greška",
      new ApiError("Network request failed.", { code: "NETWORK_ERROR" }),
      RECEIPT_IMPORT_GENERIC_MESSAGE,
    ],
  ])(
    "%s se prikazuje kao upozorenje ispod forme",
    async (_name, error, message) => {
      vi.mocked(importReceipt).mockRejectedValue(error);
      renderHome();

      submitLink(VALID_LINK);

      const alert = (await screen.findByText("Račun nije dodat")).closest(
        "[data-slot=alert]",
      ) as HTMLElement;
      expect(within(alert).getByText(message)).toBeInTheDocument();
      expect(linkInput()).toHaveAttribute("aria-invalid", "false");
      expect(linkInput()).toHaveValue(VALID_LINK);

      // Greška se odnosi na poslat link; nestaje kada se link promeni
      fireEvent.change(linkInput(), { target: { value: `${VALID_LINK}2` } });
      expect(screen.queryByText("Račun nije dodat")).not.toBeInTheDocument();
    },
  );
});

describe("Početna po ulozi", () => {
  it("REGULAR vidi unos i poslednji račun", async () => {
    renderHome();

    expect(
      screen.getByRole("heading", { name: "Qa_korisnik, dobrodošli nazad!" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Dodajte račun" }),
    ).toBeVisible();
    expect(await screen.findByText("Račun #699")).toBeInTheDocument();
    expect(screen.getByText("Deterdžent")).toBeInTheDocument();
    expect(getLastReport).not.toHaveBeenCalled();
  });

  it("ADMIN nema unos računa i vidi poslednju prijavu", async () => {
    renderHome("ADMIN");

    expect(
      screen.getByText("Pregled računa i prijava svih korisnika."),
    ).toBeInTheDocument();
    expect(await screen.findByText("Prijava #40")).toBeInTheDocument();
    expect(
      screen.getByText("Cena deterdženta ne odgovara ceni na polici."),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Link fiskalnog računa"),
    ).not.toBeInTheDocument();
    expect(await statCard("Ukupno potrošeno")).toBeInTheDocument();
    expect(getLastReceipt).not.toHaveBeenCalled();
  });

  it("posle registracije pozdravlja novog korisnika", () => {
    renderHome("REGULAR", { pathname: "/", state: NEW_USER_STATE });

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Dobrodošli, Qa_korisnik!",
      }),
    ).toBeInTheDocument();
  });
});
