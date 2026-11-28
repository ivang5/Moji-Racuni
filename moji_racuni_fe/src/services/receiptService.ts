import { toApiError } from "../api/errors";
import type { ReceiptImportResult } from "../types/models";

const createReceiptService = (api: any, getResponse: any) => {
  const getReceipt = async (id: number) => {
    const { response, data } = await api(`/api/receipts/${id}/`);
    return getResponse(response, data);
  };

  const getLastReceipt = async () => {
    const { response, data } = await api("/api/receipts/last/");
    return getResponse(response, data);
  };

  const filterReceipts = async (
    dateFrom: string,
    dateTo: string,
    id: string,
    unitName: string,
    tin: string,
    priceFrom: number,
    priceTo: number,
    orderBy: string,
    ascendingOrder: "asc" | "desc",
    page: number,
  ) => {
    const { response, data } = await api(
      `/api/receipts/filter?dateFrom=${dateFrom}&dateTo=${dateTo}&id=${id}&unitName=${unitName}&tin=${tin}&priceFrom=${priceFrom}&priceTo=${priceTo}&orderBy=${orderBy}&ascendingOrder=${ascendingOrder}&page=${page}`,
    );
    return getResponse(response, data);
  };

  // Uvoz računa sa linka iz QR koda: BE jednim preuzimanjem sa PURS-a upisuje preduzeće, prodajno
  // mesto, račun i stavke. Greška nosi telo odgovora ({ code, detail }) u ApiError.details.
  const importReceipt = async (url: string): Promise<ReceiptImportResult> => {
    const { response, data } = await api("/api/receipts/import/", {
      method: "POST",
      body: JSON.stringify({ url: url }),
    });
    if (response.status !== 201) {
      throw toApiError(response.status, data, "Unable to import receipt.");
    }
    return data;
  };

  const deleteReceipt = async (id: number) => {
    const { response, data } = await api(`/api/receipts/${id}/`, {
      method: "DELETE",
    });
    return getResponse(response, data, 204);
  };

  return {
    getReceipt,
    getLastReceipt,
    filterReceipts,
    importReceipt,
    deleteReceipt,
  };
};

export default createReceiptService;
