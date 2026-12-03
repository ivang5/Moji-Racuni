import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { topCompanyTypesQueryOptions } from "@/hooks/queries/useStatisticsTopQueries";
import { statsKeys } from "@/services/queryKeys";
import { getStatPlots } from "@/services/statsService";
import type { DateRange, StatsSummary } from "@/types/api";
import { downloadBlob } from "@/utils/downloadBlob";
import type { PdfWorkerRequest, PdfWorkerResponse } from "@/workers/WorkerPDF";

/** Korak pravljenja PDF-a: grafikoni sa servera, pa sam dokument (u Web Worker-u). */
export type PdfStep = "plots" | "document";

type PdfInput = {
  range: DateRange;
  /** Period kako se ispisuje u PDF-u. */
  period: string;
  summary: StatsSummary;
  /** Kada su podaci u keš upisani (isti podaci daju već napravljen PDF). */
  summaryUpdatedAt: number;
  /** Tipovi preduzeća su lični; ADMIN ih nema. */
  includeCompanyTypes: boolean;
};

/**
 * PDF statistike na zahtev: grafikone crta server, a PDF se pravi u Web Worker-u (renderer se
 * učitava tek tada). Isti period i isti podaci ponovo daju već napravljen PDF.
 */
const useStatisticsPdf = () => {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<PdfStep | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const lastPdfRef = useRef<{ key: string; blob: Blob } | null>(null);

  // Worker se pravi pri prvom preuzimanju i gasi pri napuštanju stranice
  useEffect(
    () => () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    },
    [],
  );

  const renderPdf = (payload: PdfWorkerRequest) =>
    new Promise<Blob>((resolve, reject) => {
      workerRef.current ??= new Worker(
        new URL("../workers/WorkerPDF.ts", import.meta.url),
        { type: "module" },
      );
      const worker = workerRef.current;
      worker.onmessage = (e: MessageEvent<PdfWorkerResponse>) => {
        if (e.data.ok) {
          resolve(e.data.blob);
        } else {
          reject(new Error(e.data.error));
        }
      };
      worker.onerror = () => reject(new Error("PDF worker failed."));
      worker.postMessage(payload);
    });

  /** Pravi i preuzima PDF; baca grešku ako nije uspelo. */
  const download = async ({
    range,
    period,
    summary,
    summaryUpdatedAt,
    includeCompanyTypes,
  }: PdfInput) => {
    setStep("plots");
    try {
      const [statPlots, companyTypes] = await Promise.all([
        queryClient.fetchQuery({
          queryKey: statsKeys.plots(range),
          queryFn: () => getStatPlots(range),
        }),
        includeCompanyTypes
          ? queryClient.fetchQuery(topCompanyTypesQueryOptions("spent", range))
          : [],
      ]);
      const key = [
        range.dateFrom,
        range.dateTo,
        period,
        summaryUpdatedAt,
        queryClient.getQueryState(statsKeys.plots(range))?.dataUpdatedAt,
        companyTypes.length,
      ].join("|");

      let blob =
        lastPdfRef.current?.key === key ? lastPdfRef.current.blob : null;
      if (!blob) {
        setStep("document");
        blob = await renderPdf({
          statPlots,
          baseStats: summary,
          period,
          showCompanyTypes: companyTypes.length > 0,
        });
        lastPdfRef.current = { key, blob };
      }
      downloadBlob(blob, "Statistika.pdf");
    } finally {
      setStep(null);
    }
  };

  return { step, download };
};

export default useStatisticsPdf;
