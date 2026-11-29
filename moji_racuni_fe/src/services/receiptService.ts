import { ApiError } from "../api/errors";
import { request } from "../api/http";
import type {
  Item,
  Receipt,
  ReceiptFilterParams,
  ReceiptFull,
  ReceiptPage,
} from "../types/api";
import { getCompany, getCompanyUnit } from "./companyService";
import { nullIfNotFound } from "./nullIfNotFound";

export const getReceipt = (id: number) =>
  request<Receipt>(`/api/receipts/${id}/`);

/** Poslednji račun korisnika ili null kada nema nijednog (samo REGULAR). */
export const getLastReceipt = () =>
  nullIfNotFound(request<Receipt>("/api/receipts/last/"));

export const getReceiptItems = (receiptId: number) =>
  request<Item[]>(`/api/items/${receiptId}/receipt/`);

export const filterReceipts = (params: ReceiptFilterParams) =>
  request<ReceiptPage>("/api/receipts/filter/", { query: { ...params } });

/**
 * Uvoz računa sa linka iz QR koda: BE jednim preuzimanjem sa PURS-a upisuje preduzeće, prodajno
 * mesto, račun i stavke. Greška nosi telo odgovora ({ code, detail }) u ApiError.details.
 */
export const importReceipt = (url: string) =>
  request<ReceiptFull>("/api/receipts/import/", {
    method: "POST",
    json: { url },
  });

export const deleteReceipt = (id: number) =>
  request<null>(`/api/receipts/${id}/`, { method: "DELETE" });

const missing = (message: string) =>
  new ApiError(message, { code: "NOT_FOUND", status: 404 });

const loadUnitAndCompany = async (receipt: Receipt) => {
  if (receipt.companyUnit === null) {
    throw missing("Receipt has no company unit.");
  }
  const unit = await getCompanyUnit(receipt.companyUnit);
  if (unit.company === null) {
    throw missing("Company unit has no company.");
  }
  const company = await getCompany(unit.company);
  return { unit, company };
};

export const getReceiptFull = async (id: number): Promise<ReceiptFull> => {
  const [receipt, items] = await Promise.all([
    getReceipt(id),
    getReceiptItems(id),
  ]);
  return { receipt, items, ...(await loadUnitAndCompany(receipt)) };
};

/** Poslednji račun sa stavkama, prodajnim mestom i preduzećem ili null kada nema nijednog. */
export const getLastReceiptFull = async (): Promise<ReceiptFull | null> => {
  const receipt = await getLastReceipt();
  if (!receipt) {
    return null;
  }
  const [items, rest] = await Promise.all([
    getReceiptItems(receipt.id),
    loadUnitAndCompany(receipt),
  ]);
  return { receipt, items, ...rest };
};
