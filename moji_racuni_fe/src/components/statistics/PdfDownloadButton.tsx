import { DownloadIcon } from "lucide-react";
import { toast } from "sonner";
import InfoHint from "@/components/common/InfoHint";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import useStatisticsPdf, { type PdfStep } from "@/hooks/useStatisticsPdf";
import type { DateRange, StatsSummary } from "@/types/api";

const STEP_LABELS: Record<PdfStep, string> = {
  plots: "Priprema grafikona…",
  document: "Pravljenje PDF-a…",
};

type PdfDownloadButtonProps = {
  range: DateRange;
  period: string;
  /** Statistika perioda; bez nje (ili bez računa u periodu) PDF nema šta da prikaže. */
  summary: StatsSummary | undefined;
  summaryUpdatedAt: number;
  includeCompanyTypes: boolean;
};

const PdfDownloadButton = ({
  range,
  period,
  summary,
  summaryUpdatedAt,
  includeCompanyTypes,
}: PdfDownloadButtonProps) => {
  const { step, download } = useStatisticsPdf();
  const hasReceipts = !!summary && summary.receiptsCount > 0;

  const handleClick = async () => {
    if (!summary) {
      return;
    }
    try {
      await download({
        range,
        period,
        summary,
        summaryUpdatedAt,
        includeCompanyTypes,
      });
    } catch {
      toast.error("PDF nije napravljen, pokušajte ponovo.");
    }
  };

  return (
    <div className="flex items-center gap-1">
      <Button
        disabled={!hasReceipts || step !== null}
        focusableWhenDisabled
        onClick={() => void handleClick()}
      >
        {step ? (
          <Spinner data-icon="inline-start" aria-hidden="true" />
        ) : (
          <DownloadIcon data-icon="inline-start" aria-hidden="true" />
        )}
        {step ? STEP_LABELS[step] : "Preuzmi PDF"}
      </Button>
      <span className="sr-only" aria-live="polite">
        {step ? STEP_LABELS[step] : ""}
      </span>
      <InfoHint label="O PDF izveštaju" side="bottom">
        <p>
          PDF sadrži pregled potrošnje, računa, preduzeća i stavki sa
          grafikonima, samo za izabrani period.
        </p>
      </InfoHint>
    </div>
  );
};

export default PdfDownloadButton;
