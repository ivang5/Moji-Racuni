import { StrictMode } from "react";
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
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import Reports from "@/pages/Reports";
import {
  deleteReport,
  filterReports,
  getReport,
  respondToReport,
  setReportSeen,
} from "@/services/reportService";
import type { Report, UserRole } from "@/types/api";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/reportService", () => ({
  filterReports: vi.fn(),
  getReport: vi.fn(),
  setReportSeen: vi.fn(),
  respondToReport: vi.fn(),
  deleteReport: vi.fn(),
}));

const OPEN: Report = {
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

const ANSWERED: Report = {
  ...OPEN,
  id: 35,
  request: "Naziv stavke je pogrešno prikazan.",
  response: "Hvala, naziv je ispravljen.",
  closed: true,
  seen: false,
};

const page = (results: Report[]) => ({
  results,
  page: 1,
  pageCount: 1,
  count: results.length,
});

const renderReports = (role: UserRole, reports: Report[]) => {
  vi.mocked(filterReports).mockResolvedValue(page(reports));
  vi.mocked(getReport).mockImplementation(async (id) => {
    const report = reports.find((item) => item.id === id);
    if (!report) {
      throw new Error("nepoznata prijava");
    }
    return report;
  });
  const auth: AuthContextValue = {
    user: { user_id: "38", username: "qa", role, exp: 0, iat: 0 },
    loggedOut: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  };
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={auth}>
          <MemoryRouter initialEntries={["/prijave"]}>
            <Reports />
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>
    </StrictMode>,
  );
};

const openReport = async (id: number) => {
  fireEvent.click(
    await screen.findByRole("button", { name: `Prijava #${id}` }),
  );
  const dialog = await screen.findByRole("dialog", { name: `Prijava #${id}` });
  await within(dialog).findByText("Opis nepravilnosti");
  return dialog;
};

const confirmDelete = async () => {
  const confirm = await screen.findByRole("alertdialog", {
    name: "Obrisati prijavu?",
  });
  fireEvent.click(within(confirm).getByRole("button", { name: "Obriši" }));
};

afterEach(() => {
  vi.clearAllMocks();
});

describe("Prijave: REGULAR", () => {
  it("kartica zatvorene prijave sa neviđenim odgovorom ima oznaku „Nov odgovor”", async () => {
    renderReports("REGULAR", [OPEN, ANSWERED]);

    const button = await screen.findByRole("button", { name: "Prijava #35" });
    expect(button).toHaveAccessibleDescription(
      "Zatvorena, nov odgovor, račun #699, 02/12/2026 - 17:08:02, Naziv stavke je pogrešno prikazan.",
    );
    expect(screen.getAllByText("Nov odgovor")).toHaveLength(1);
    expect(screen.getByText("Otvorena")).toBeInTheDocument();
  });

  it("otvaranje odgovora šalje „viđeno” tačno jednom (i pod StrictMode-om)", async () => {
    vi.mocked(setReportSeen).mockResolvedValue({ ...ANSWERED, seen: true });
    renderReports("REGULAR", [ANSWERED]);

    const dialog = await openReport(35);

    expect(
      within(dialog).getByText("Hvala, naziv je ispravljen."),
    ).toBeInTheDocument();
    await waitFor(() => expect(setReportSeen).toHaveBeenCalledTimes(1));
    expect(vi.mocked(setReportSeen).mock.calls[0]?.[0]).toBe(35);
    // Ponovno učitavanje prijave posle "viđeno" ne šalje novi zahtev
    await waitFor(() => expect(getReport).toHaveBeenCalledTimes(2));
    expect(setReportSeen).toHaveBeenCalledTimes(1);
  });

  it("ponovo učitana prijava koja je još neviđena ne šalje novi zahtev", async () => {
    vi.mocked(setReportSeen).mockResolvedValue({ ...ANSWERED, seen: true });
    renderReports("REGULAR", [ANSWERED]);
    // Server još nije upisao "viđeno": svako učitavanje vraća nov objekat sa seen=false
    let loads = 0;
    vi.mocked(getReport).mockImplementation(async () => {
      loads += 1;
      return { ...ANSWERED, response: `${ANSWERED.response} (${loads})` };
    });

    await openReport(35);

    await waitFor(() => expect(getReport).toHaveBeenCalledTimes(2));
    expect(setReportSeen).toHaveBeenCalledTimes(1);
  });

  it("otvorena prijava se ne označava kao viđena i može da se obriše", async () => {
    vi.mocked(deleteReport).mockResolvedValue(null);
    renderReports("REGULAR", [OPEN]);

    const dialog = await openReport(40);
    expect(
      within(dialog).getByText("Na prijavu još nije odgovoreno."),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Obriši prijavu" }),
    );
    await confirmDelete();

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Prijava je obrisana."),
    );
    expect(vi.mocked(deleteReport).mock.calls[0]?.[0]).toBe(40);
    expect(setReportSeen).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("prijava sa odgovorom nema brisanje ni formu za odgovor", async () => {
    vi.mocked(setReportSeen).mockResolvedValue({ ...ANSWERED, seen: true });
    renderReports("REGULAR", [ANSWERED]);

    const dialog = await openReport(35);

    expect(
      within(dialog).queryByRole("button", { name: "Obriši prijavu" }),
    ).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Odgovor")).not.toBeInTheDocument();
  });
});

describe("Prijave: ADMIN", () => {
  it("kartica prikazuje podnosioca; ADMIN ne šalje „viđeno”", async () => {
    renderReports("ADMIN", [ANSWERED]);

    expect(await screen.findByText("qa_regular")).toBeInTheDocument();
    expect(screen.queryByText("Nov odgovor")).not.toBeInTheDocument();
    const dialog = await openReport(35);
    expect(
      within(dialog).getByText("Odgovor još nije viđen"),
    ).toBeInTheDocument();
    expect(setReportSeen).not.toHaveBeenCalled();
  });

  it.each([
    ["", "Unesite odgovor na prijavu."],
    ["Hvala.", "Unesite bar 10 karaktera."],
    ["a".repeat(1001), "Unesite najviše 1000 karaktera."],
  ])("ne šalje neispravan odgovor %#", async (value, message) => {
    renderReports("ADMIN", [OPEN]);

    const dialog = await openReport(40);
    fireEvent.change(within(dialog).getByLabelText("Odgovor"), {
      target: { value },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Pošalji odgovor" }),
    );

    const field = within(dialog).getByLabelText("Odgovor");
    await waitFor(() =>
      expect(field).toHaveAccessibleDescription(new RegExp(message)),
    );
    expect(respondToReport).not.toHaveBeenCalled();
  });

  it("odgovor zatvara prijavu", async () => {
    vi.mocked(respondToReport).mockResolvedValue({
      ...OPEN,
      response: "Cena je ispravljena.",
      closed: true,
    });
    renderReports("ADMIN", [OPEN]);

    const dialog = await openReport(40);
    fireEvent.change(within(dialog).getByLabelText("Odgovor"), {
      target: { value: "  Cena je ispravljena.  " },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Pošalji odgovor" }),
    );

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Odgovor je poslat, a prijava zatvorena.",
      ),
    );
    expect(respondToReport).toHaveBeenCalledWith(40, {
      response: "Cena je ispravljena.",
      closed: true,
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("zatvorena prijava nema formu, ali može da se obriše", async () => {
    vi.mocked(deleteReport).mockResolvedValue(null);
    renderReports("ADMIN", [{ ...ANSWERED, seen: true }]);

    const dialog = await openReport(35);
    expect(within(dialog).queryByLabelText("Odgovor")).not.toBeInTheDocument();
    expect(
      within(dialog).getByText("Korisnik video odgovor"),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Obriši prijavu" }),
    );
    await confirmDelete();

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Prijava je obrisana."),
    );
    expect(vi.mocked(deleteReport).mock.calls[0]?.[0]).toBe(35);
  });
});
