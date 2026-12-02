import {
  BellIcon,
  CheckIcon,
  ClockIcon,
  EyeIcon,
  EyeOffIcon,
} from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { hasUnseenResponse } from "@/lib/reports";
import type { Report, UserRole } from "@/types/api";

type ReportStatusBadgesProps = {
  report: Pick<Report, "closed" | "seen">;
  role: UserRole | null;
  showSeen?: boolean;
  className?: string;
};

const ReportStatusBadges = ({
  report,
  role,
  showSeen = false,
  className,
}: ReportStatusBadgesProps) => (
  <div className={cn("flex flex-wrap gap-1.5", className)}>
    {report.closed ? (
      <Badge variant="secondary">
        <CheckIcon data-icon="inline-start" />
        Zatvorena
      </Badge>
    ) : (
      <Badge className="bg-warning text-warning-foreground">
        <ClockIcon data-icon="inline-start" />
        Otvorena
      </Badge>
    )}
    {hasUnseenResponse(report, role) && (
      <Badge>
        <BellIcon data-icon="inline-start" />
        Nov odgovor
      </Badge>
    )}
    {showSeen && role === "ADMIN" && report.closed && (
      <Badge variant="outline">
        {report.seen ? (
          <EyeIcon data-icon="inline-start" />
        ) : (
          <EyeOffIcon data-icon="inline-start" />
        )}
        {report.seen ? "Korisnik video odgovor" : "Odgovor još nije viđen"}
      </Badge>
    )}
  </div>
);

export default ReportStatusBadges;
