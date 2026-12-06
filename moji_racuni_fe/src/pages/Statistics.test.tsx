import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import Statistics from "@/pages/Statistics";
import {
  getMostValuableItems,
  getStatPlots,
  getStatsSummary,
  getTimeSeries,
  getTopCompanies,
  getTopCompanyTypes,
} from "@/services/statsService";
import type {
  CompanyStat,
  StatsSummary,
  TimeSeriesPoint,
  UserRole,
  ValuableItem,
} from "@/types/api";
import { downloadBlob } from "@/utils/downloadBlob";
import { getAllTime } from "@/utils/utils";
import type { PdfWorkerRequest } from "@/workers/WorkerPDF";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/utils/downloadBlob", () => ({ downloadBlob: vi.fn() }));
vi.mock("@/services/statsService", () => ({
  getStatsSummary: vi.fn(),
  getTimeSeries: vi.fn(),
  getTopCompanies: vi.fn(),
  getTopCompanyTypes: vi.fn(),
  getMostValuableItems: vi.fn(),
  getStatPlots: vi.fn(),
}));

/** PDF worker: beleži zahteve i odmah vraća PDF (ili grešku). */
class FakeWorker {
  static requests: PdfWorkerRequest[] = [];
  static fail = false;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;

  postMessage(data: PdfWorkerRequest) {
    FakeWorker.requests.push(data);
    const response = FakeWorker.fail
      ? { ok: false, error: "render" }
      : { ok: true, blob: new Blob(["%PDF"]) };
    queueMicrotask(() => this.onmessage?.({ data: response } as MessageEvent));
  }

  terminate() {}
}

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

const SUMMARY: StatsSummary = {
  totalSpent: 10000,
  totalSpentVat: 1500.5,
  receiptsCount: 20,
  mostSpentReceipt: 2500,
  avgSpentReceipt: 500,
  mostSpentInADay: 3200.4,
  companyCount: 4,
  unitCount: 6,
  mostItems: 12,
  avgItems: 3.46,
  topCompany: company({ receiptCount: 8, priceSum: 6000 }),
  topItem: item({ name: "Bežične slušalice", price: 3406.28 }),
};

const EMPTY_SUMMARY: StatsSummary = {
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
};

const WEEKDAYS: TimeSeriesPoint[] = [1, 2, 3, 4, 5, 6, 7].map((bucket) => ({
  bucket,
  count: bucket === 5 ? 3 : 1,
  spent: bucket === 5 ? 4000.5 : 1000,
}));

const PLOTS = {
  receipts: "a",
  spending: "b",
  companies: "c",
  types: "d",
  items: "e",
};

const LocationDisplay = () => {
  const location = useLocation();
  return <output data-testid="lokacija">{location.search}</output>;
};

const renderStatistics = (url = "/statistika", role: UserRole = "REGULAR") => {
  const auth: AuthContextValue = {
    user: { user_id: "7", username: "qa_korisnik", role, exp: 0, iat: 0 },
    loggedOut: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  };
  // Kao u aplikaciji: podaci su sveži 30 s (PDF za iste podatke se ne pravi ponovo)
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[url]}>
          <Statistics />
          <LocationDisplay />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
};

const statCard = async (title: string) => {
  const heading = await screen.findByRole("heading", { name: title });
  return heading.closest<HTMLElement>("[data-slot=card]")!;
};

/** Kartica grafikona ili rang liste po naslovu. */
const chartCard = async (title: string) =>
  screen.findByRole("group", { name: title });

const listRows = (card: HTMLElement) =>
  within(card)
    .getAllByRole("listitem")
    .map((row) => row.textContent);

const location = () => screen.getByTestId("lokacija").textContent;

beforeEach(() => {
  FakeWorker.requests = [];
  FakeWorker.fail = false;
  vi.stubGlobal("Worker", FakeWorker);
  vi.mocked(getStatsSummary).mockResolvedValue(SUMMARY);
  vi.mocked(getTimeSeries).mockResolvedValue(WEEKDAYS);
  vi.mocked(getTopCompanies).mockImplementation(async (order) =>
    order === "spent"
      ? [
          company({ companyName: "Market Šumadija", priceSum: 6000 }),
          company({
            companyTin: 900000002,
            companyName: "Pekara Klas",
            priceSum: 2500,
          }),
        ]
      : [
          company({ companyName: "Market Šumadija", receiptCount: 8 }),
          company({
            companyTin: 900000002,
            companyName: "Pekara Klas",
            receiptCount: 1,
          }),
        ],
  );
  vi.mocked(getTopCompanyTypes).mockResolvedValue([
    { companyType: "Market", receiptCount: 10, priceSum: 7000 },
  ]);
  vi.mocked(getMostValuableItems).mockResolvedValue([
    item({ id: 1, name: "Bežične slušalice", price: 3406.28 }),
    item({ id: 2, name: "Sir gauda", price: 1376.29 }),
  ]);
  vi.mocked(getStatPlots).mockResolvedValue(PLOTS);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("Statistika: period i sekcije", () => {
  it("bez parametara prikazuje potrošnju za sve račune", async () => {
    renderStatistics();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Statistika" }),
    ).toBeInTheDocument();
    const total = await statCard("Ukupno potrošeno");
    expect(within(total).getByText("10.000,00 RSD")).toBeInTheDocument();
    expect(
      within(await statCard("Potrošeno na PDV")).getByText("1.500,50 RSD"),
    ).toBeInTheDocument();
    expect(
      within(await statCard("Najviše potrošeno u jednom danu")).getByText(
        "3.200,40 RSD",
      ),
    ).toBeInTheDocument();

    expect(getStatsSummary).toHaveBeenCalledWith(getAllTime());
    expect(screen.getByRole("button", { name: "Period Sve" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "Potrošnja" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    // Vremenske serije: dani u nedelji, meseci i sati
    await waitFor(() => expect(getTimeSeries).toHaveBeenCalledTimes(3));
    expect(
      vi
        .mocked(getTimeSeries)
        .mock.calls.map(([unit]) => unit)
        .sort(),
    ).toEqual(["hours", "months", "weekdays"]);
    // Ostale sekcije se učitavaju tek kada se otvore
    expect(getTopCompanies).not.toHaveBeenCalled();
    expect(getMostValuableItems).not.toHaveBeenCalled();
  });

  it("period iz URL-a ide na API sa danom posle poslednjeg dana", async () => {
    renderStatistics("/statistika?od=2026-01-01&do=2026-03-31");

    await statCard("Ukupno potrošeno");
    expect(getStatsSummary).toHaveBeenCalledWith({
      dateFrom: "2026-01-01",
      dateTo: "2026-04-01",
    });
    expect(
      screen.getByRole("button", { name: "Period 01/01/2026 – 31/03/2026" }),
    ).toBeVisible();
  });

  it("tabela prikazuje iste vrednosti kao grafikon", async () => {
    renderStatistics();

    const card = await chartCard("Potrošnja po danima u nedelji");
    await within(card).findByRole("button", { name: "Tabela" });
    fireEvent.click(within(card).getByRole("button", { name: "Tabela" }));

    const rows = within(card).getAllByRole("row");
    expect(rows.map((row) => row.textContent)).toEqual([
      "DanPotrošeno",
      "Ponedeljak1.000,00 RSD",
      "Utorak1.000,00 RSD",
      "Sreda1.000,00 RSD",
      "Četvrtak1.000,00 RSD",
      "Petak4.000,50 RSD",
      "Subota1.000,00 RSD",
      "Nedelja1.000,00 RSD",
    ]);

    fireEvent.click(within(card).getByRole("button", { name: "Grafikon" }));
    expect(within(card).queryByRole("table")).not.toBeInTheDocument();
  });

  it("računi: kartice i broj računa po danima", async () => {
    renderStatistics("/statistika?prikaz=racuni");

    expect(
      within(await statCard("Ukupan broj računa")).getByText("20"),
    ).toBeInTheDocument();
    expect(
      within(await statCard("Najveći račun")).getByText("2.500,00 RSD"),
    ).toBeInTheDocument();
    expect(
      within(await statCard("Prosečna vrednost računa")).getByText(
        "500,00 RSD",
      ),
    ).toBeInTheDocument();

    const card = await chartCard("Računi po danima u nedelji");
    fireEvent.click(
      await within(card).findByRole("button", { name: "Tabela" }),
    );
    expect(within(card).getByRole("row", { name: "Petak 3" })).toBeVisible();
  });

  it("izbor taba se upisuje u URL (podrazumevani tab se ne upisuje)", async () => {
    renderStatistics("/statistika?od=2026-01-01");

    await statCard("Ukupno potrošeno");
    fireEvent.click(screen.getByRole("tab", { name: "Proizvodi" }));

    expect(await statCard("Najskuplji proizvod")).toBeInTheDocument();
    expect(location()).toBe("?od=2026-01-01&prikaz=proizvodi");

    fireEvent.click(screen.getByRole("tab", { name: "Potrošnja" }));
    await statCard("Ukupno potrošeno");
    expect(location()).toBe("?od=2026-01-01");
  });

  it("nepoznat tab u URL-u otvara potrošnju", async () => {
    renderStatistics("/statistika?prikaz=nepostoji");

    expect(await statCard("Ukupno potrošeno")).toBeInTheDocument();
  });
});

describe("Statistika: preduzeća i proizvodi", () => {
  it("rang liste preduzeća sa udelom i ostatkom do ukupnog", async () => {
    renderStatistics("/statistika?prikaz=preduzeca");

    const top = await statCard("Najposećenije preduzeće");
    expect(within(top).getByText("Market Šumadija")).toBeInTheDocument();
    expect(within(top).getByText("8 računa · 6.000,00 RSD")).toBeVisible();

    const spent = await chartCard("Najveći troškovi");
    await within(spent).findByText("Pekara Klas");
    expect(listRows(spent)).toEqual([
      "1.Market Šumadija6.000,00 RSDudeo 60%",
      "2.Pekara Klas2.500,00 RSDudeo 25%",
    ]);
    expect(within(spent).getByText("Ostala preduzeća")).toBeVisible();
    expect(within(spent).getByText("1.500,00 RSD")).toBeVisible();

    const visits = await chartCard("Najposećenija");
    await within(visits).findByText("Pekara Klas");
    expect(listRows(visits)).toEqual([
      "1.Market Šumadija8 računaudeo 40%",
      "2.Pekara Klas1 računudeo 5%",
    ]);
    expect(within(visits).getByText("11 računa")).toBeVisible();
  });

  it("REGULAR vidi tipove preduzeća", async () => {
    renderStatistics("/statistika?prikaz=preduzeca");

    const types = await chartCard("Najveći troškovi po tipu");
    expect(await within(types).findByText("Market")).toBeVisible();
    expect(
      within(types).getByText("Ostali tipovi i preduzeća bez tipa"),
    ).toBeVisible();
    expect(getTopCompanyTypes).toHaveBeenCalledTimes(2);
  });

  it("bez tipova sa računima upućuje na stranicu Preduzeća", async () => {
    vi.mocked(getTopCompanyTypes).mockResolvedValue([]);
    renderStatistics("/statistika?prikaz=preduzeca");

    const types = await chartCard("Najveći troškovi po tipu");
    expect(
      await within(types).findByText(/Nijedno preduzeće sa računima/),
    ).toBeVisible();
    expect(
      within(types).getByRole("link", { name: "Preduzeća" }),
    ).toHaveAttribute("href", "/preduzeca");
  });

  it("ADMIN nema tipove preduzeća", async () => {
    renderStatistics("/statistika?prikaz=preduzeca", "ADMIN");

    await chartCard("Najveći troškovi");
    expect(
      screen.queryByRole("heading", { name: "Tipovi preduzeća" }),
    ).not.toBeInTheDocument();
    expect(getTopCompanyTypes).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        "Potrošnja svih korisnika po vremenu, preduzećima i proizvodima.",
      ),
    ).toBeVisible();
  });

  it("proizvodi: kartice i najskuplji proizvodi bez udela", async () => {
    renderStatistics("/statistika?prikaz=proizvodi");

    expect(
      within(await statCard("Najskuplji proizvod")).getByText("3.406,28 RSD"),
    ).toBeVisible();
    expect(
      within(await statCard("Najviše stavki na jednom računu")).getByText("12"),
    ).toBeVisible();
    expect(
      within(await statCard("Prosečan broj stavki na računu")).getByText("3,5"),
    ).toBeVisible();

    const items = await chartCard("Najskuplji proizvodi");
    await within(items).findByText("Sir gauda");
    expect(listRows(items)).toEqual([
      "1.Bežične slušalice3.406,28 RSD",
      "2.Sir gauda1.376,29 RSD",
    ]);
  });
});

describe("Statistika: prazna stanja i greške", () => {
  it("prazan period nudi statistiku svih računa", async () => {
    vi.mocked(getStatsSummary).mockImplementation(async (range) =>
      range.dateFrom === "2026-01-01" ? EMPTY_SUMMARY : SUMMARY,
    );
    renderStatistics("/statistika?od=2026-01-01&do=2026-01-31");

    expect(
      await screen.findByText("Nema računa u izabranom periodu"),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Preuzmi PDF" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );

    fireEvent.click(screen.getByRole("button", { name: "Prikaži sve" }));

    expect(await statCard("Ukupno potrošeno")).toBeInTheDocument();
    expect(location()).toBe("");
    expect(getStatsSummary).toHaveBeenLastCalledWith(getAllTime());
  });

  it("korisnik bez računa dobija poziv da doda prvi", async () => {
    vi.mocked(getStatsSummary).mockResolvedValue(EMPTY_SUMMARY);
    renderStatistics();

    expect(await screen.findByText("Još nema računa")).toBeVisible();
    expect(screen.getByRole("link", { name: "Dodaj račun" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });

  it("greška učitavanja i ponovni pokušaj", async () => {
    vi.mocked(getStatsSummary).mockRejectedValueOnce(new Error("mreža"));
    renderStatistics();

    expect(await screen.findByText("Statistika nije učitana")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Pokušaj ponovo" }));

    expect(await statCard("Ukupno potrošeno")).toBeInTheDocument();
  });

  it("greška jednog grafikona ne sakriva ostale", async () => {
    vi.mocked(getTimeSeries).mockImplementation(async (unit) => {
      if (unit === "hours") {
        throw new Error("mreža");
      }
      return WEEKDAYS;
    });
    renderStatistics();

    const hours = await chartCard("Potrošnja po satima");
    expect(
      await within(hours).findByText("Podaci nisu učitani."),
    ).toBeVisible();
    const weekdays = await chartCard("Potrošnja po danima u nedelji");
    expect(
      await within(weekdays).findByRole("button", { name: "Tabela" }),
    ).toBeVisible();

    vi.mocked(getTimeSeries).mockResolvedValue(WEEKDAYS);
    fireEvent.click(
      within(hours).getByRole("button", { name: "Pokušaj ponovo" }),
    );
    expect(
      await within(hours).findByRole("button", { name: "Tabela" }),
    ).toBeVisible();
  });
});

describe("Statistika: PDF", () => {
  it("pravi PDF za izabrani period i preuzima ga", async () => {
    renderStatistics("/statistika?od=2026-01-01&do=2026-03-31");

    await statCard("Ukupno potrošeno");
    fireEvent.click(screen.getByRole("button", { name: "Preuzmi PDF" }));

    await waitFor(() =>
      expect(downloadBlob).toHaveBeenCalledWith(
        expect.any(Blob),
        "Statistika.pdf",
      ),
    );
    const range = { dateFrom: "2026-01-01", dateTo: "2026-04-01" };
    expect(getStatPlots).toHaveBeenCalledWith(range);
    expect(FakeWorker.requests).toEqual([
      {
        statPlots: PLOTS,
        baseStats: SUMMARY,
        period: "01/01/2026 – 31/03/2026",
        showCompanyTypes: true,
      },
    ]);
    expect(
      await screen.findByRole("button", { name: "Preuzmi PDF" }),
    ).toHaveAttribute("aria-disabled", "false");

    // Isti period i isti podaci: već napravljen PDF, bez novog renderovanja
    fireEvent.click(screen.getByRole("button", { name: "Preuzmi PDF" }));
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(2));
    expect(FakeWorker.requests).toHaveLength(1);
  });

  it('ADMIN-ov PDF nema stranu tipova, a period Sve je "Svi računi"', async () => {
    renderStatistics("/statistika", "ADMIN");

    await statCard("Ukupno potrošeno");
    fireEvent.click(screen.getByRole("button", { name: "Preuzmi PDF" }));

    await waitFor(() => expect(downloadBlob).toHaveBeenCalled());
    expect(FakeWorker.requests[0]).toMatchObject({
      period: "Svi računi",
      showCompanyTypes: false,
    });
    expect(getTopCompanyTypes).not.toHaveBeenCalled();
  });

  it("REGULAR bez tipova sa računima dobija PDF bez strane tipova", async () => {
    vi.mocked(getTopCompanyTypes).mockResolvedValue([]);
    renderStatistics();

    await statCard("Ukupno potrošeno");
    fireEvent.click(screen.getByRole("button", { name: "Preuzmi PDF" }));

    await waitFor(() => expect(downloadBlob).toHaveBeenCalled());
    expect(FakeWorker.requests[0]?.showCompanyTypes).toBe(false);
  });

  it("dok traje prikazuje korak, a greška ide u toast", async () => {
    let resolvePlots: (plots: typeof PLOTS) => void = () => {};
    vi.mocked(getStatPlots).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePlots = resolve;
        }),
    );
    FakeWorker.fail = true;
    renderStatistics();

    await statCard("Ukupno potrošeno");
    fireEvent.click(screen.getByRole("button", { name: "Preuzmi PDF" }));

    const pending = await screen.findByRole("button", {
      name: "Priprema grafikona…",
    });
    expect(pending).toHaveAttribute("aria-disabled", "true");

    resolvePlots(PLOTS);
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "PDF nije napravljen, pokušajte ponovo.",
      ),
    );
    expect(downloadBlob).not.toHaveBeenCalled();
    expect(
      await screen.findByRole("button", { name: "Preuzmi PDF" }),
    ).toHaveAttribute("aria-disabled", "false");
  });
});
