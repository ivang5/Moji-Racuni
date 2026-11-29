import { pdf } from "@react-pdf/renderer";
import Review from "./Review";
import type { PdfWorkerRequest } from "../workers/WorkerPDF";

export const RenderPDF = ({
  statPlots,
  baseStats,
  fromDate,
  toDate,
  showCompanyTypes,
}: PdfWorkerRequest) =>
  pdf(
    <Review
      statPlots={statPlots}
      baseStats={baseStats}
      fromDate={fromDate}
      toDate={toDate}
      showCompanyTypes={showCompanyTypes}
    />,
  ).toBlob();
