import { CalendarIcon, ListIcon } from "lucide-react";
import { CardButton, ClickableCard } from "@/components/common/ClickableCard";
import {
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { pluralize } from "@/lib/plural";
import type { ReceiptListRow } from "@/types/api";
import { dateTimeFormatter, formatAmount } from "@/utils/utils";

type ReceiptCardProps = {
  receipt: ReceiptListRow;
  onOpen: () => void;
};

const itemsLabel = (count: number) =>
  count === 0
    ? "Bez stavki"
    : pluralize(count, {
        one: "{n} stavka",
        few: "{n} stavke",
        other: "{n} stavki",
      });

const ReceiptCard = ({ receipt, onOpen }: ReceiptCardProps) => {
  const descriptionId = `racun-${receipt.id}-opis`;
  const description = [
    formatAmount(receipt.totalPrice),
    `PDV ${formatAmount(receipt.totalVat)}`,
    dateTimeFormatter(receipt.date),
    itemsLabel(receipt.itemsCount),
    `račun #${receipt.id}`,
  ].join(", ");

  return (
    <ClickableCard className="gap-4">
      <CardHeader>
        <CardTitle className="text-base">
          <CardButton aria-describedby={descriptionId} onClick={onOpen}>
            {receipt.unitName}
          </CardButton>
        </CardTitle>
        <CardDescription className="break-words">
          {receipt.companyName} · PIB {receipt.companyTin}
        </CardDescription>
        <CardAction className="text-muted-foreground tabular-nums">
          #{receipt.id}
        </CardAction>
      </CardHeader>
      {/* Opis dugmeta za čitače ekrana (skriven element se i dalje čita preko aria-describedby) */}
      <span id={descriptionId} hidden>
        {description}
      </span>
      <CardContent className="gap-0.5 tabular-nums">
        <p className="font-heading text-2xl font-semibold">
          {formatAmount(receipt.totalPrice)}
        </p>
        <p className="text-muted-foreground">
          PDV {formatAmount(receipt.totalVat)}
        </p>
      </CardContent>
      <CardFooter className="mt-auto flex-wrap justify-between gap-x-4 gap-y-1 border-t pt-4! text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <CalendarIcon className="size-4" />
          {dateTimeFormatter(receipt.date)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ListIcon className="size-4" />
          {itemsLabel(receipt.itemsCount)}
        </span>
      </CardFooter>
    </ClickableCard>
  );
};

export default ReceiptCard;
