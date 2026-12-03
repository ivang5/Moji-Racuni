import { pdf } from "@react-pdf/renderer";
import Review from "./Review";
import type { PdfWorkerRequest } from "../workers/WorkerPDF";

export const RenderPDF = ({
  statPlots,
  baseStats,
  period,
  showCompanyTypes,
}: PdfWorkerRequest) =>
  pdf(
    <Review
      statPlots={statPlots}
      baseStats={baseStats}
      period={period}
      showCompanyTypes={showCompanyTypes}
    />,
  ).toBlob();
