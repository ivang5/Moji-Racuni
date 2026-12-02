import { UserIcon } from "lucide-react";
import { cn } from "cn";
import { CardButton, ClickableCard } from "@/components/common/ClickableCard";
import ReportStatusBadges from "@/components/reports/ReportStatusBadges";
import {
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { hasUnseenResponse } from "@/lib/reports";
import type { Report, UserRole } from "@/types/api";
import { dateTimeFormatter } from "@/utils/utils";

type ReportCardProps = {
  report: Report;
  role: UserRole | null;
  onOpen: () => void;
};

const ReportCard = ({ report, role, onOpen }: ReportCardProps) => {
  const descriptionId = `prijava-${report.id}-opis`;
  const description = [
    report.closed ? "Zatvorena" : "Otvorena",
    hasUnseenResponse(report, role) && "nov odgovor",
    `račun #${report.receipt}`,
    dateTimeFormatter(report.date),
    role === "ADMIN" && `podnosilac ${report.username}`,
    report.request,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <ClickableCard
      className={cn(
        "gap-4",
        hasUnseenResponse(report, role) && "bg-primary/5 ring-primary/50",
      )}
    >
      <CardHeader>
        <CardTitle className="text-base">
          <CardButton aria-describedby={descriptionId} onClick={onOpen}>
            Prijava #{report.id}
          </CardButton>
        </CardTitle>
        <CardDescription className="tabular-nums">
          Račun #{report.receipt} · {dateTimeFormatter(report.date)}
        </CardDescription>
      </CardHeader>
      <span id={descriptionId} hidden>
        {description}
      </span>
      <CardContent className="gap-3">
        <ReportStatusBadges report={report} role={role} />
        <p className="line-clamp-3 wrap-break-word">{report.request}</p>
      </CardContent>
      {role === "ADMIN" && (
        <CardFooter className="mt-auto gap-1.5 border-t pt-4! text-muted-foreground">
          <UserIcon className="size-4" />
          <span className="sr-only">Podnosilac:</span>
          <span className="truncate">{report.username}</span>
        </CardFooter>
      )}
    </ClickableCard>
  );
};

export default ReportCard;
