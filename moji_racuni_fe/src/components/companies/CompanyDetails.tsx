import { MapPinIcon } from "lucide-react";
import { cn } from "cn";
import type { CompanyDetail } from "@/types/api";
import { formatAmount } from "@/utils/utils";

type CompanyDetailsProps = {
  company: CompanyDetail;
  className?: string;
};

type Unit = CompanyDetail["units"][number];

const formatUnitAddress = (unit: Unit) => {
  const place =
    unit.municipality && unit.municipality !== unit.place
      ? `${unit.place} (${unit.municipality})`
      : unit.place;
  return [unit.address, place].filter(Boolean).join(", ");
};

const CompanyDetails = ({ company, className }: CompanyDetailsProps) => (
  <div className={cn("flex flex-col gap-6", className)}>
    <dl className="grid grid-cols-2 gap-3">
      <div className="rounded-lg border bg-muted/40 p-3">
        <dt className="text-sm text-muted-foreground">Broj poseta</dt>
        <dd className="font-heading text-xl font-semibold tabular-nums">
          {company.visits}
        </dd>
      </div>
      <div className="rounded-lg border bg-muted/40 p-3">
        <dt className="text-sm text-muted-foreground">Ukupna potrošnja</dt>
        <dd className="font-heading text-xl font-semibold tabular-nums">
          {formatAmount(company.spent)}
        </dd>
      </div>
    </dl>

    <section aria-labelledby="prodajna-mesta-naslov">
      <h3
        id="prodajna-mesta-naslov"
        className="mb-2 font-heading text-base font-medium"
      >
        Prodajna mesta ({company.units.length})
      </h3>
      {company.units.length > 0 ? (
        <ul className="divide-y rounded-lg border">
          {company.units.map((unit) => (
            <li key={unit.id} className="flex gap-3 p-3">
              <MapPinIcon
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <div className="min-w-0 text-sm">
                <p className="font-medium wrap-break-word">{unit.name}</p>
                <p className="wrap-break-word text-muted-foreground">
                  {formatUnitAddress(unit)}
                </p>
                {unit.category && (
                  <p className="text-muted-foreground">
                    Kategorija: {unit.category}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          Preduzeće nema zabeleženo nijedno prodajno mesto.
        </p>
      )}
    </section>
  </div>
);

export default CompanyDetails;
