import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Toaster } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import ReceiptImportCard from "@/components/home/ReceiptImportCard";
import { getReceipt, importReceipt } from "@/services/receiptService";
import type { ReceiptDetail } from "@/types/api";

vi.mock("@/services/receiptService", () => ({
  getReceipt: vi.fn(),
  importReceipt: vi.fn(),
  deleteReceipt: vi.fn(),
}));

const IMPORTED: ReceiptDetail = {
  id: 700,
  date: "2026-11-25T07:49:28+01:00",
  link: "https://suf.purs.gov.rs/v/?vl=NOVI-RACUN",
  invoiceNumber: "ABCD1234-ABCD1234-101",
  totalPrice: 1299.99,
  totalVat: 216.67,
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

const renderCard = () => {
  const auth: AuthContextValue = {
    user: {
      user_id: "7",
      username: "qa_korisnik",
      role: "REGULAR",
      exp: 0,
      iat: 0,
    },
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
        <MemoryRouter>
          <ReceiptImportCard />
          <Toaster theme="light" />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
};

afterEach(() => {
  vi.clearAllMocks();
});

describe("ReceiptImportCard", () => {
  it("dijalog otvoren iz obaveštenja zadržava fokus", async () => {
    vi.mocked(importReceipt).mockResolvedValue(IMPORTED);
    vi.mocked(getReceipt).mockResolvedValue(IMPORTED);
    renderCard();

    const input = screen.getByLabelText("Link fiskalnog računa");
    input.focus();
    fireEvent.change(input, { target: { value: IMPORTED.link } });
    fireEvent.submit(input.closest("form")!);

    // Fokus ulazi u obaveštenja sa polja (kao posle Alt+T ili klika na dugme u toast-u)
    const action = await screen.findByRole("button", {
      name: "Pogledaj račun",
    });
    action.focus();
    fireEvent.click(action);

    const dialog = await screen.findByRole("dialog", { name: "Račun #700" });
    await waitFor(() =>
      expect(dialog).toContainElement(document.activeElement as HTMLElement),
    );
  });
});
