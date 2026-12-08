import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import Receipts from "@/pages/Receipts";
import {
  deleteReceipt,
  filterReceipts,
  getReceipt,
} from "@/services/receiptService";
import { createReport } from "@/services/reportService";
import type {
  ReceiptDetail,
  ReceiptListRow,
  Report,
  UserRole,
} from "@/types/api";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/receiptService", () => ({
  filterReceipts: vi.fn(),
  getReceipt: vi.fn(),
  deleteReceipt: vi.fn(),
}));
vi.mock("@/services/reportService", () => ({ createReport: vi.fn() }));

const ROW: ReceiptListRow = {
  id: 699,
  date: "2026-11-25T07:49:28+01:00",
  invoiceNumber: "ABCD1234-ABCD1234-100",
  totalPrice: 2082.08,
  totalVat: 272.72,
  unitName: "Market Šumadija 2",
  companyName: "Market Šumadija",
  companyTin: 900000001,
  itemsCount: 2,
};

const DETAIL: ReceiptDetail = {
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
    {
      id: 2,
      name: "Jabuke",
      measurementUnit: "KG",
      vatType: 10,
      price: 135.69,
      quantity: 1.884,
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

const page = (results: ReceiptListRow[]) => ({
  results,
  page: 1,
  pageCount: 1,
  count: results.length,
});

const renderReceipts = (role: UserRole = "REGULAR") => {
  const auth: AuthContextValue = {
    user: { user_id: "7", username: "qa", role, exp: 0, iat: 0 },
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
        <MemoryRouter initialEntries={["/racuni"]}>
          <Receipts />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
};

const openReceipt = async () => {
  fireEvent.click(
    await screen.findByRole("button", { name: "Market Šumadija 2" }),
  );
  const dialog = await screen.findByRole("dialog", { name: "Račun #699" });
  await within(dialog).findByText("Deterdžent");
  return dialog;
};

const openReportForm = async () => {
  const receiptDialog = await openReceipt();
  fireEvent.click(
    within(receiptDialog).getByRole("button", { name: "Prijavi nepravilnost" }),
  );
  return screen.findByRole("dialog", { name: "Prijava nepravilnosti" });
};

const typeReport = (value: string) =>
  fireEvent.change(screen.getByLabelText("Opis nepravilnosti"), {
    target: { value },
  });

const submitReport = (dialog: HTMLElement) =>
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Pošalji prijavu" }),
  );

afterEach(() => {
  vi.clearAllMocks();
});

describe("Računi: kartice i detalji", () => {
  it("kartica prikazuje prodavnicu, preduzeće, iznos, datum i broj stavki", async () => {
    vi.mocked(filterReceipts).mockResolvedValue(page([ROW]));
    renderReceipts();

    const button = await screen.findByRole("button", {
      name: "Market Šumadija 2",
    });
    expect(button).toHaveAccessibleDescription(
      "2.082,08 RSD, PDV 272,72 RSD, 25/11/2026 - 07:49:28, 2 stavke, račun #699",
    );
    expect(
      screen.getByText("Market Šumadija · PIB 900000001"),
    ).toBeInTheDocument();
  });

  it("račun bez stavki se prikazuje (broj kartica odgovara broju rezultata)", async () => {
    vi.mocked(filterReceipts).mockResolvedValue(
      page([ROW, { ...ROW, id: 700, itemsCount: 0 }]),
    );
    renderReceipts();

    expect(await screen.findByText("Bez stavki")).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Market Šumadija 2" }),
    ).toHaveLength(2);
  });

  it("klik na karticu otvara detalje: zaglavlje, stavke, ukupno i link na original", async () => {
    vi.mocked(filterReceipts).mockResolvedValue(page([ROW]));
    vi.mocked(getReceipt).mockResolvedValue(DETAIL);
    renderReceipts();

    const dialog = await openReceipt();

    expect(getReceipt).toHaveBeenCalledWith(699);
    expect(within(dialog).getByText("PIB 900000001")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Kralja Petra I 5, Beograd"),
    ).toBeInTheDocument();
    const [, , apples] = within(dialog).getAllByRole("row");
    // Zaglavlje + dve stavke
    expect(within(dialog).getAllByRole("row")).toHaveLength(3);
    expect(within(apples!).getAllByText(/1,884 kg/)).not.toHaveLength(0);
    expect(within(apples!).getByText("255,64")).toBeInTheDocument();
    expect(within(dialog).getByText("2.082,08 RSD")).toBeInTheDocument();
    expect(
      within(dialog).getByRole("link", {
        name: /Original računa na sajtu Poreske uprave/,
      }),
    ).toHaveAttribute("href", DETAIL.link);
  });

  it("ADMIN nema prijavu nepravilnosti ni brisanje", async () => {
    vi.mocked(filterReceipts).mockResolvedValue(page([ROW]));
    vi.mocked(getReceipt).mockResolvedValue(DETAIL);
    renderReceipts("ADMIN");

    const dialog = await openReceipt();

    expect(
      within(dialog).queryByRole("button", { name: "Prijavi nepravilnost" }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: "Obriši račun" }),
    ).not.toBeInTheDocument();
  });
});

describe("Računi: prijava nepravilnosti", () => {
  it.each([
    ["", "Opišite nepravilnost na računu."],
    ["   ", "Opišite nepravilnost na računu."],
    ["kratko", "Unesite bar 10 karaktera."],
    ["a".repeat(1001), "Unesite najviše 1000 karaktera."],
  ])("ne šalje neispravan opis %#", async (value, message) => {
    vi.mocked(filterReceipts).mockResolvedValue(page([ROW]));
    vi.mocked(getReceipt).mockResolvedValue(DETAIL);
    renderReceipts();

    const dialog = await openReportForm();
    typeReport(value);
    submitReport(dialog);

    const field = within(dialog).getByLabelText("Opis nepravilnosti");
    await waitFor(() =>
      expect(field).toHaveAccessibleDescription(new RegExp(message)),
    );
    expect(field).toHaveFocus();
    expect(createReport).not.toHaveBeenCalled();
  });

  it("brojač prikazuje broj karaktera i prekoračenje", async () => {
    vi.mocked(filterReceipts).mockResolvedValue(page([ROW]));
    vi.mocked(getReceipt).mockResolvedValue(DETAIL);
    renderReceipts();

    const dialog = await openReportForm();
    expect(within(dialog).getByText("0 / 1000")).toBeInTheDocument();
    typeReport("a".repeat(1001));
    expect(within(dialog).getByText("1001 / 1000")).toHaveClass(
      "text-destructive",
    );
  });

  it("šalje opis bez razmaka na krajevima, prikazuje toast i zatvara oba dijaloga", async () => {
    vi.mocked(filterReceipts).mockResolvedValue(page([ROW]));
    vi.mocked(getReceipt).mockResolvedValue(DETAIL);
    vi.mocked(createReport).mockResolvedValue({} as Report);
    renderReceipts();

    const dialog = await openReportForm();
    typeReport("  Cena deterdženta nije tačna.  ");
    submitReport(dialog);

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Prijava je poslata.",
        expect.objectContaining({
          action: expect.objectContaining({ label: "Moje prijave" }),
        }),
      ),
    );
    expect(vi.mocked(createReport).mock.calls[0]?.[0]).toEqual({
      receipt: 699,
      request: "Cena deterdženta nije tačna.",
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("greška polja sa BE-a se prikazuje uz polje, dijalog ostaje otvoren", async () => {
    vi.mocked(filterReceipts).mockResolvedValue(page([ROW]));
    vi.mocked(getReceipt).mockResolvedValue(DETAIL);
    vi.mocked(createReport).mockRejectedValue(
      new ApiError("Podaci nisu ispravni.", {
        code: "VALIDATION_ERROR",
        status: 400,
        detail: "Podaci nisu ispravni.",
        fieldErrors: { request: ["Najviše 1000 znakova."] },
      }),
    );
    renderReceipts();

    const dialog = await openReportForm();
    typeReport("Cena deterdženta nije tačna.");
    submitReport(dialog);

    const field = within(dialog).getByLabelText("Opis nepravilnosti");
    await waitFor(() =>
      expect(field).toHaveAccessibleDescription(/Najviše 1000 znakova\./),
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("mrežna greška daje opštu poruku u formi", async () => {
    vi.mocked(filterReceipts).mockResolvedValue(page([ROW]));
    vi.mocked(getReceipt).mockResolvedValue(DETAIL);
    vi.mocked(createReport).mockRejectedValue(new TypeError("Failed to fetch"));
    renderReceipts();

    const dialog = await openReportForm();
    typeReport("Cena deterdženta nije tačna.");
    submitReport(dialog);

    expect(
      await within(dialog).findByText(
        "Prijava nije poslata, pokušajte ponovo.",
      ),
    ).toBeInTheDocument();
  });
});

describe("Računi: brisanje", () => {
  it("briše račun posle potvrde i zatvara dijalog", async () => {
    vi.mocked(filterReceipts).mockResolvedValue(page([ROW]));
    vi.mocked(getReceipt).mockResolvedValue(DETAIL);
    vi.mocked(deleteReceipt).mockResolvedValue(null);
    renderReceipts();

    const dialog = await openReceipt();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Obriši račun" }),
    );
    const confirm = await screen.findByRole("alertdialog", {
      name: "Obrisati račun?",
    });
    fireEvent.click(within(confirm).getByRole("button", { name: "Obriši" }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Račun je obrisan."),
    );
    expect(vi.mocked(deleteReceipt).mock.calls[0]?.[0]).toBe(699);
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    // Obrisan račun se ne dohvata ponovo
    expect(getReceipt).toHaveBeenCalledTimes(1);
  });

  it("neuspelo brisanje ostavlja potvrdu otvorenu (može ponovo)", async () => {
    vi.mocked(filterReceipts).mockResolvedValue(page([ROW]));
    vi.mocked(getReceipt).mockResolvedValue(DETAIL);
    vi.mocked(deleteReceipt).mockRejectedValue(new TypeError("Failed"));
    renderReceipts();

    const dialog = await openReceipt();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Obriši račun" }),
    );
    const confirm = await screen.findByRole("alertdialog");
    fireEvent.click(within(confirm).getByRole("button", { name: "Obriši" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Račun nije obrisan, pokušajte ponovo.",
      ),
    );
    expect(confirm).toBeInTheDocument();
    expect(
      within(confirm).getByRole("button", { name: "Obriši" }),
    ).toBeEnabled();
  });
});
