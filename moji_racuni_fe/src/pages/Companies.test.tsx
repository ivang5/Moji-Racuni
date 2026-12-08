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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import Companies from "@/pages/Companies";
import {
  changeCompanyImage,
  createCompanyType,
  deleteCompanyType,
  filterCompanies,
  getCompany,
  getCompanyTypes,
  setCompanyType,
  updateCompanyType,
} from "@/services/companyService";
import type {
  CompanyDetail,
  CompanyListRow,
  CompanyType,
  UserRole,
} from "@/types/api";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/companyService", () => ({
  filterCompanies: vi.fn(),
  getCompany: vi.fn(),
  getCompanyTypes: vi.fn(),
  createCompanyType: vi.fn(),
  updateCompanyType: vi.fn(),
  deleteCompanyType: vi.fn(),
  setCompanyType: vi.fn(),
  changeCompanyImage: vi.fn(),
}));

const MARKET: CompanyType = {
  id: 1,
  name: "Market",
  description: "Supermarketi",
};
const APOTEKA: CompanyType = { id: 2, name: "Apoteka", description: "" };

const ROW: CompanyListRow = {
  tin: 900000001,
  name: "Market Šumadija",
  image: null,
  type: MARKET,
  visits: 3,
};

const DETAIL: CompanyDetail = {
  ...ROW,
  spent: 6246.24,
  units: [
    {
      id: 3,
      name: "Market Šumadija 2",
      address: "Kralja Petra I 5",
      place: "Beograd",
      municipality: "Stari grad",
      category: "Promet",
    },
  ],
};

const validationError = (fieldErrors: Record<string, string[]>) =>
  new ApiError("Podaci nisu ispravni.", {
    code: "VALIDATION_ERROR",
    status: 400,
    detail: "Podaci nisu ispravni.",
    fieldErrors,
  });

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const renderCompanies = (role: UserRole = "REGULAR") => {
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
        <MemoryRouter initialEntries={["/preduzeca"]}>
          <Companies />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
};

const openCompany = async () => {
  fireEvent.click(
    await screen.findByRole("button", { name: "Market Šumadija" }),
  );
  const dialog = await screen.findByRole("dialog", { name: "Market Šumadija" });
  await within(dialog).findByText("Prodajna mesta (1)");
  return dialog;
};

const chooseOption = async (combobox: HTMLElement, name: string) => {
  fireEvent.click(combobox);
  fireEvent.keyDown(await screen.findByRole("option", { name }), {
    key: "Enter",
  });
};

const openTypesManager = async () => {
  fireEvent.click(
    await screen.findByRole("button", { name: "Tipovi preduzeća" }),
  );
  const dialog = await screen.findByRole("dialog", {
    name: "Tipovi preduzeća",
  });
  await within(dialog).findByText("Market");
  return dialog;
};

const submitTypeForm = (dialog: HTMLElement, name: string) =>
  fireEvent.click(within(dialog).getByRole("button", { name }));

beforeEach(() => {
  vi.mocked(filterCompanies).mockResolvedValue({
    results: [ROW],
    page: 1,
    pageCount: 1,
    count: 1,
  });
  vi.mocked(getCompany).mockResolvedValue(DETAIL);
  vi.mocked(getCompanyTypes).mockResolvedValue([MARKET, APOTEKA]);
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("Preduzeća (REGULAR)", () => {
  it("kartica prikazuje naziv, PIB, tip i broj poseta (i čitačima ekrana)", async () => {
    renderCompanies();

    const button = await screen.findByRole("button", {
      name: "Market Šumadija",
    });
    expect(button).toHaveAccessibleDescription(
      "PIB 900000001, tip: Market, 3 posete",
    );
    expect(screen.getByText("PIB 900000001")).toBeInTheDocument();
    expect(screen.getByText("3 posete")).toBeInTheDocument();
  });

  it("detalji: posete, potrošnja, prodajna mesta i tip", async () => {
    renderCompanies();
    const dialog = await openCompany();

    expect(within(dialog).getByText("PIB 900000001")).toBeInTheDocument();
    expect(within(dialog).getByText("6.246,24 RSD")).toBeInTheDocument();
    expect(within(dialog).getByText("Market Šumadija 2")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Kralja Petra I 5, Beograd (Stari grad)"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("combobox", { name: "Tip preduzeća" }),
    ).toHaveTextContent("Market");
    expect(within(dialog).queryByText("Logo preduzeća")).toBeNull();
  });

  it("izabran tip se prikazuje odmah, dok se čuva", async () => {
    const request = deferred<CompanyDetail>();
    vi.mocked(setCompanyType).mockReturnValue(request.promise);
    renderCompanies();
    const dialog = await openCompany();
    const select = within(dialog).getByRole("combobox", {
      name: "Tip preduzeća",
    });

    await chooseOption(select, "Apoteka");

    expect(setCompanyType).toHaveBeenCalledWith(900000001, 2);
    await waitFor(() => expect(select).toHaveTextContent("Apoteka"));
    expect(within(dialog).getByLabelText("Čuvanje tipa")).toBeInTheDocument();

    request.resolve({ ...DETAIL, type: APOTEKA });
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Tip preduzeća je sačuvan."),
    );
    expect(select).toHaveTextContent("Apoteka");
    expect(within(dialog).queryByLabelText("Čuvanje tipa")).toBeNull();
  });

  it("neuspelo čuvanje vraća prethodni tip", async () => {
    vi.mocked(setCompanyType).mockRejectedValue(
      new ApiError("Greška", { code: "SERVER_ERROR", status: 500 }),
    );
    renderCompanies();
    const dialog = await openCompany();
    const select = within(dialog).getByRole("combobox", {
      name: "Tip preduzeća",
    });

    await chooseOption(select, "Bez tipa");

    expect(setCompanyType).toHaveBeenCalledWith(900000001, null);
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Tip preduzeća nije promenjen, pokušajte ponovo.",
      ),
    );
    expect(select).toHaveTextContent("Market");
  });

  it("dodavanje tipa: validacija, skraćeni razmaci i opcion opis", async () => {
    vi.mocked(createCompanyType).mockResolvedValue({
      id: 3,
      name: "Restoran",
      description: "",
    });
    renderCompanies();
    const manager = await openTypesManager();

    fireEvent.click(within(manager).getByRole("button", { name: "Dodaj tip" }));
    const form = await screen.findByRole("dialog", {
      name: "Nov tip preduzeća",
    });
    submitTypeForm(form, "Dodaj tip");
    expect(await within(form).findByText("Unesite naziv tipa.")).toBeVisible();
    expect(within(form).getByLabelText("Naziv")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(createCompanyType).not.toHaveBeenCalled();

    fireEvent.change(within(form).getByLabelText("Naziv"), {
      target: { value: "  Restoran " },
    });
    submitTypeForm(form, "Dodaj tip");

    await waitFor(() =>
      expect(createCompanyType).toHaveBeenCalledWith(
        { name: "Restoran", description: "" },
        expect.anything(),
      ),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Tip je dodat."),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Nov tip preduzeća" }),
      ).toBeNull(),
    );
  });

  it("dodavanje tipa: zauzet naziv se prikazuje uz polje Naziv", async () => {
    vi.mocked(createCompanyType).mockRejectedValue(
      validationError({ name: ["Već imate tip sa ovim nazivom."] }),
    );
    renderCompanies();
    const manager = await openTypesManager();
    fireEvent.click(within(manager).getByRole("button", { name: "Dodaj tip" }));
    const form = await screen.findByRole("dialog", {
      name: "Nov tip preduzeća",
    });

    fireEvent.change(within(form).getByLabelText("Naziv"), {
      target: { value: "market" },
    });
    submitTypeForm(form, "Dodaj tip");

    const name = within(form).getByLabelText("Naziv");
    await waitFor(() => expect(name).toHaveAttribute("aria-invalid", "true"));
    expect(name).toHaveAccessibleDescription("Već imate tip sa ovim nazivom.");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("izmena tipa: forma ima postojeće vrednosti", async () => {
    vi.mocked(updateCompanyType).mockResolvedValue({
      ...MARKET,
      name: "Supermarket",
    });
    renderCompanies();
    const manager = await openTypesManager();

    fireEvent.click(
      within(manager).getByRole("button", { name: "Izmeni tip Market" }),
    );
    const form = await screen.findByRole("dialog", { name: "Izmena tipa" });
    const name = within(form).getByLabelText("Naziv");
    expect(name).toHaveValue("Market");
    expect(within(form).getByLabelText("Opis (opciono)")).toHaveValue(
      "Supermarketi",
    );

    fireEvent.change(name, { target: { value: "Supermarket" } });
    submitTypeForm(form, "Sačuvaj");

    await waitFor(() =>
      expect(updateCompanyType).toHaveBeenCalledWith(1, {
        name: "Supermarket",
        description: "Supermarketi",
      }),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Tip je sačuvan."),
    );
  });

  it("brisanje tipa traži potvrdu i upozorava na preduzeća", async () => {
    vi.mocked(deleteCompanyType).mockResolvedValue(null);
    renderCompanies();
    const manager = await openTypesManager();

    fireEvent.click(
      within(manager).getByRole("button", { name: "Obriši tip Market" }),
    );
    const confirm = await screen.findByRole("alertdialog", {
      name: "Obrisati tip „Market”?",
    });
    expect(confirm).toHaveTextContent(
      "Tip će biti uklonjen sa svih preduzeća kojima je dodeljen.",
    );
    fireEvent.click(within(confirm).getByRole("button", { name: "Obriši" }));

    await waitFor(() =>
      expect(deleteCompanyType).toHaveBeenCalledWith(1, expect.anything()),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Tip je obrisan."),
    );
    // Dugme obrisanog reda nestaje, pa fokus ostaje u dijalogu (na "Dodaj tip")
    await waitFor(() =>
      expect(
        within(manager).getByRole("button", { name: "Dodaj tip" }),
      ).toHaveFocus(),
    );
  });
});

describe("Preduzeća (ADMIN)", () => {
  const createObjectURL = vi.fn(() => "blob:pregled");
  const revokeObjectURL = vi.fn();

  beforeEach(() => {
    // jsdom nema URL.createObjectURL (adresa pregleda slike)
    Object.assign(URL, { createObjectURL, revokeObjectURL });
  });

  const image = (type: string, size = 1024) =>
    new File([new Uint8Array(size)], "logo", { type });

  const chooseFile = (file: File) => {
    const input =
      document.querySelector<HTMLInputElement>('input[type="file"]');
    expect(input).not.toBeNull();
    fireEvent.change(input!, { target: { files: [file] } });
  };

  it("nema tipova: ni dugmeta, ni zahteva, ni izbora tipa", async () => {
    renderCompanies("ADMIN");

    expect(
      await screen.findByRole("button", { name: "Market Šumadija" }),
    ).toHaveAccessibleDescription("PIB 900000001, 3 posete");
    expect(screen.queryByText("Market")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Tipovi preduzeća" }),
    ).toBeNull();

    const dialog = await openCompany();
    expect(getCompanyTypes).not.toHaveBeenCalled();
    expect(within(dialog).queryByRole("combobox")).toBeNull();
    expect(within(dialog).getByText("Logo preduzeća")).toBeInTheDocument();
  });

  it.each([
    [image("image/gif"), "Dozvoljeni formati slike su JPG, PNG i WEBP."],
    [image("image/png", 2 * 1024 * 1024 + 1), "Slika može imati najviše 2 MB."],
  ])("neispravan logo se ne šalje: %s", async (file, message) => {
    renderCompanies("ADMIN");
    const dialog = await openCompany();

    chooseFile(file);

    const choose = within(dialog).getByRole("button", { name: "Dodaj logo" });
    await waitFor(() =>
      expect(choose).toHaveAccessibleDescription(
        `JPG, PNG ili WEBP, najviše 2 MB. ${message}`,
      ),
    );
    expect(
      within(dialog).queryByRole("button", { name: "Sačuvaj logo" }),
    ).toBeNull();
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(changeCompanyImage).not.toHaveBeenCalled();
  });

  it("logo: pregled pre slanja, pa čuvanje", async () => {
    vi.mocked(changeCompanyImage).mockResolvedValue({
      ...DETAIL,
      image: "http://localhost:8000/media/images/novi.png",
    });
    renderCompanies("ADMIN");
    const dialog = await openCompany();
    const file = image("image/png");

    chooseFile(file);

    const save = await within(dialog).findByRole("button", {
      name: "Sačuvaj logo",
    });
    expect(
      within(dialog).getByText(
        "Pregled novog logoa. Sačuvajte ga ili odustanite.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(save);

    await waitFor(() =>
      expect(changeCompanyImage).toHaveBeenCalledWith(900000001, file),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Logo preduzeća je sačuvan."),
    );
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:pregled");
    // Dugmad pregleda nestaju, a fokus prelazi na izbor slike
    expect(
      await within(dialog).findByRole("button", { name: "Promeni logo" }),
    ).toHaveFocus();
    expect(
      within(dialog).queryByRole("button", { name: "Sačuvaj logo" }),
    ).toBeNull();
  });

  it("logo: greška sa BE-a se prikazuje uz izbor slike", async () => {
    const message = "Slika može imati najviše 4096 piksela po širini i visini.";
    vi.mocked(changeCompanyImage).mockRejectedValue(
      validationError({ img: [message] }),
    );
    renderCompanies("ADMIN");
    const dialog = await openCompany();

    chooseFile(image("image/jpeg"));
    fireEvent.click(
      await within(dialog).findByRole("button", { name: "Sačuvaj logo" }),
    );

    const choose = within(dialog).getByRole("button", {
      name: "Izaberi drugu sliku",
    });
    await waitFor(() =>
      expect(choose).toHaveAccessibleDescription(
        `Pregled novog logoa. Sačuvajte ga ili odustanite. ${message}`,
      ),
    );
    expect(toast.success).not.toHaveBeenCalled();
  });
});
