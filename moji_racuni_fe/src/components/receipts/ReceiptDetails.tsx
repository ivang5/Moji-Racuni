import { ExternalLinkIcon, StoreIcon } from "lucide-react";
import { cn } from "cn";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ReceiptDetail } from "@/types/api";
import {
  dateTimeFormatter,
  formatAmount,
  formatPrice,
  formatQuantity,
} from "@/utils/utils";

type ReceiptDetailsProps = {
  receipt: ReceiptDetail;
  className?: string;
};

const VatBadge = ({ vatType }: { vatType: number }) => (
  <Badge variant="outline" className="tabular-nums">
    <span className="sr-only">PDV </span>
    {vatType}%
  </Badge>
);

const ReceiptDetails = ({ receipt, className }: ReceiptDetailsProps) => {
  const { company, companyUnit } = receipt;
  const address = companyUnit
    ? [companyUnit.address, companyUnit.place].filter(Boolean).join(", ")
    : "";

  return (
    <div className={cn("@container flex flex-col gap-5", className)}>
      <div className="flex items-center gap-3">
        <Avatar size="lg">
          {company?.image && (
            <AvatarImage src={company.image} alt="" className="bg-white" />
          )}
          <AvatarFallback>
            <StoreIcon className="size-5" aria-hidden="true" />
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="font-heading font-medium wrap-break-word">
            {company?.name ?? "Nepoznato preduzeće"}
          </p>
          {company && (
            <p className="text-sm text-muted-foreground">PIB {company.tin}</p>
          )}
        </div>
      </div>

      <dl className="grid gap-x-6 gap-y-3 text-sm @md:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Prodajno mesto</dt>
          <dd className="font-medium wrap-break-word">
            {companyUnit?.name ?? "Nepoznato"}
          </dd>
        </div>
        {address && (
          <div>
            <dt className="text-muted-foreground">Adresa</dt>
            <dd className="wrap-break-word">{address}</dd>
          </div>
        )}
        <div>
          <dt className="text-muted-foreground">Datum i vreme</dt>
          <dd className="tabular-nums">{dateTimeFormatter(receipt.date)}</dd>
        </div>
        {receipt.invoiceNumber && (
          <div>
            <dt className="text-muted-foreground">Broj računa (PFR)</dt>
            <dd className="break-all tabular-nums">{receipt.invoiceNumber}</dd>
          </div>
        )}
      </dl>

      {receipt.items.length > 0 ? (
        <Table>
          <TableCaption className="sr-only">
            Stavke računa (iznosi u RSD)
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>Naziv</TableHead>
              <TableHead className="hidden text-right @xl:table-cell">
                Količina
              </TableHead>
              <TableHead className="hidden text-right @xl:table-cell">
                Cena
              </TableHead>
              <TableHead className="hidden text-center @xl:table-cell">
                PDV
              </TableHead>
              <TableHead className="text-right">Iznos</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {receipt.items.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="py-2.5 whitespace-normal">
                  <span className="font-medium wrap-break-word">
                    {item.name}
                  </span>
                  {/* Uzak kontejner: količina, cena i PDV ispod naziva */}
                  <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground tabular-nums @xl:hidden">
                    {formatQuantity(item.quantity, item.measurementUnit)} ×{" "}
                    {formatPrice(item.price)}
                    <VatBadge vatType={item.vatType} />
                  </span>
                </TableCell>
                <TableCell className="hidden text-right tabular-nums @xl:table-cell">
                  {formatQuantity(item.quantity, item.measurementUnit)}
                </TableCell>
                <TableCell className="hidden text-right tabular-nums @xl:table-cell">
                  {formatPrice(item.price)}
                </TableCell>
                <TableCell className="hidden text-center @xl:table-cell">
                  <VatBadge vatType={item.vatType} />
                </TableCell>
                <TableCell className="text-right align-top font-medium tabular-nums @xl:align-middle">
                  {formatPrice(item.price * item.quantity)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          Račun nema stavki.
        </p>
      )}

      <dl className="flex flex-col gap-1 border-t pt-4 tabular-nums">
        <div className="flex items-baseline justify-between gap-4">
          <dt className="font-heading font-medium">Ukupno</dt>
          <dd className="font-heading text-xl font-semibold">
            {formatAmount(receipt.totalPrice)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 text-sm text-muted-foreground">
          <dt>Od toga PDV</dt>
          <dd>{formatAmount(receipt.totalVat)}</dd>
        </div>
      </dl>

      <a
        href={receipt.link}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Original računa na sajtu Poreske uprave
        <ExternalLinkIcon className="size-4" aria-hidden="true" />
        <span className="sr-only">(otvara se u novom prozoru)</span>
      </a>
    </div>
  );
};

export default ReceiptDetails;
