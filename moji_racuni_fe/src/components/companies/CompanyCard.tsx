import { ReceiptTextIcon } from "lucide-react";
import { CardButton, ClickableCard } from "@/components/common/ClickableCard";
import CompanyAvatar from "@/components/companies/CompanyAvatar";
import { Badge } from "@/components/ui/badge";
import {
  CardContent,
  CardDescription,
  CardFooter,
  CardTitle,
} from "@/components/ui/card";
import { pluralize } from "@/lib/plural";
import type { CompanyListRow } from "@/types/api";

type CompanyCardProps = {
  company: CompanyListRow;
  /** Tip korisnika se prikazuje samo kada korisnik ima tipove (ADMIN ih nema). */
  showType: boolean;
  onOpen: () => void;
};

const visitsLabel = (count: number) =>
  pluralize(count, {
    one: "{n} poseta",
    few: "{n} posete",
    other: "{n} poseta",
  });

const CompanyCard = ({ company, showType, onOpen }: CompanyCardProps) => {
  const descriptionId = `preduzece-${company.tin}-opis`;
  const description = [
    `PIB ${company.tin}`,
    showType && `tip: ${company.type?.name ?? "bez tipa"}`,
    visitsLabel(company.visits),
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <ClickableCard className="gap-4">
      <CardContent className="flex-row items-center gap-3">
        <CompanyAvatar image={company.image} />
        <div className="min-w-0">
          <CardTitle className="text-base wrap-break-word">
            <CardButton aria-describedby={descriptionId} onClick={onOpen}>
              {company.name}
            </CardButton>
          </CardTitle>
          <CardDescription className="tabular-nums">
            PIB {company.tin}
          </CardDescription>
        </div>
      </CardContent>
      <span id={descriptionId} hidden>
        {description}
      </span>
      <CardFooter className="mt-auto flex-wrap justify-between gap-x-4 gap-y-2 border-t pt-4! text-muted-foreground">
        {showType &&
          (company.type ? (
            <Badge variant="secondary" className="max-w-full">
              <span className="truncate">{company.type.name}</span>
            </Badge>
          ) : (
            <span className="text-sm">Bez tipa</span>
          ))}
        <span className="ml-auto inline-flex items-center gap-1.5 tabular-nums">
          <ReceiptTextIcon className="size-4" aria-hidden="true" />
          {visitsLabel(company.visits)}
        </span>
      </CardFooter>
    </ClickableCard>
  );
};

export default CompanyCard;
