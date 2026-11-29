import type { StatPlots, StatsSummary } from "../types/api";

export type PdfWorkerRequest = {
  statPlots: StatPlots;
  baseStats: StatsSummary;
  fromDate: Date;
  toDate: Date;
  showCompanyTypes: boolean;
};

export type PdfWorkerResponse =
  { ok: true; blob: Blob } | { ok: false; error: string };

onmessage = async (e: MessageEvent<PdfWorkerRequest>) => {
  let response: PdfWorkerResponse;
  try {
    // Renderer se učitava tek u worker-u, pa ne ulazi u bundle stranice
    const { RenderPDF } = await import("../components/RenderPDF");
    response = { ok: true, blob: await RenderPDF(e.data) };
  } catch (error) {
    response = { ok: false, error: String(error) };
  }
  postMessage(response);
};
