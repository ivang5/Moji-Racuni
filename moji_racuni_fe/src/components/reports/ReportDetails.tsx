import { cn } from "cn";
import ReportStatusBadges from "@/components/reports/ReportStatusBadges";
import useAuthUser from "@/hooks/useAuthUser";
import type { Report } from "@/types/api";
import { dateTimeFormatter } from "@/utils/utils";

type ReportDetailsProps = {
  report: Report;
  className?: string;
};

const ReportDetails = ({ report, className }: ReportDetailsProps) => {
  const { userRole, isAdmin } = useAuthUser();

  return (
    <div className={cn("@container flex flex-col gap-5", className)}>
      <ReportStatusBadges report={report} role={userRole} showSeen />

      <dl className="grid gap-x-6 gap-y-3 text-sm @md:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Datum prijave</dt>
          <dd className="tabular-nums">{dateTimeFormatter(report.date)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Račun</dt>
          <dd className="font-medium tabular-nums">#{report.receipt}</dd>
        </div>
        {isAdmin && (
          <div>
            <dt className="text-muted-foreground">Podnosilac</dt>
            <dd className="font-medium wrap-break-word">
              {report.username}{" "}
              <span className="font-normal text-muted-foreground tabular-nums">
                (#{report.user})
              </span>
            </dd>
          </div>
        )}
      </dl>

      <section className="flex flex-col gap-1.5">
        <h3 className="font-heading font-medium">Opis nepravilnosti</h3>
        <p className="wrap-break-word whitespace-pre-line">{report.request}</p>
      </section>

      {report.response ? (
        <section className="flex flex-col gap-1.5 rounded-lg bg-muted p-4">
          <h3 className="font-heading font-medium">Odgovor administratora</h3>
          <p className="wrap-break-word whitespace-pre-line">
            {report.response}
          </p>
        </section>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Na prijavu još nije odgovoreno.
        </p>
      )}
    </div>
  );
};

export default ReportDetails;
