import { request } from "../api/http";
import type {
  ReceiptDetail,
  ReceiptFilterParams,
  ReceiptPage,
} from "../types/api";
import { nullIfNotFound } from "./nullIfNotFound";

/** Račun sa stavkama, prodajnim mestom i preduzećem (jedan zahtev). */
export const getReceipt = (id: number) =>
  request<ReceiptDetail>(`/api/receipts/${id}/`);

/** Poslednji račun korisnika (sa stavkama) ili null kada nema nijednog (samo REGULAR). */
export const getLastReceipt = () =>
  nullIfNotFound(request<ReceiptDetail>("/api/receipts/last/"));

export const filterReceipts = (params: ReceiptFilterParams) =>
  request<ReceiptPage>("/api/receipts/", { query: { ...params } });

/**
 * Uvoz računa sa linka iz QR koda: BE jednim preuzimanjem sa PURS-a upisuje preduzeće, prodajno
 * mesto, račun i stavke. Greška je ApiError sa kodom uvoza (INVALID_URL, DUPLICATE...).
 */
export const importReceipt = (url: string) =>
  request<ReceiptDetail>("/api/receipts/import/", {
    method: "POST",
    json: { url },
  });

export const deleteReceipt = (id: number) =>
  request<null>(`/api/receipts/${id}/`, { method: "DELETE" });
