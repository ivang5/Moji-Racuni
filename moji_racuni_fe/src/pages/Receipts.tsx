import { useState } from "react";
import PageContainer from "@/components/layout/PageContainer";
import PageHeader from "@/components/layout/PageHeader";
import type { FilterChip } from "@/components/list/FilterChips";
import ListResults from "@/components/list/ListResults";
import ListToolbar from "@/components/list/ListToolbar";
import PeriodFilter from "@/components/list/PeriodFilter";
import PriceRangeFilter from "@/components/list/PriceRangeFilter";
import ReceiptCard from "@/components/receipts/ReceiptCard";
import ReceiptDialog from "@/components/receipts/ReceiptDialog";
import useReceiptsListQuery from "@/hooks/queries/useReceiptsListQuery";
import useAuthUser from "@/hooks/useAuthUser";
import useListSearchParams from "@/hooks/useListSearchParams";
import { formatDateRange, fromIsoDates } from "@/lib/dateRanges";
import {
  RECEIPT_SORT_OPTIONS,
  receiptListSchema,
  toReceiptApiParams,
} from "@/lib/lists/receipts";
import { formatPriceRange } from "@/utils/utils";

const Receipts = () => {
  // Id ostaje posle zatvaranja dijaloga (sadržaj se ne menja tokom animacije)
  const [dialogReceiptId, setDialogReceiptId] = useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const { isAdmin } = useAuthUser();
  const { params, page, setParams, clearFilters, setPage, getPageHref } =
    useListSearchParams(receiptListSchema);
  const receiptsQuery = useReceiptsListQuery(toReceiptApiParams(params, page));

  const chips: FilterChip[] = [];
  if (params.od || params.do) {
    chips.push({
      key: "period",
      label: `Period: ${formatDateRange(fromIsoDates(params.od, params.do))}`,
      onRemove: () => setParams({ od: undefined, do: undefined }),
    });
  }
  if (params.cenaOd !== undefined || params.cenaDo !== undefined) {
    chips.push({
      key: "cena",
      label: `Cena: ${formatPriceRange(params.cenaOd, params.cenaDo)}`,
      onRemove: () => setParams({ cenaOd: undefined, cenaDo: undefined }),
    });
  }

  const openReceipt = (receiptId: number) => {
    setDialogReceiptId(receiptId);
    setDialogOpen(true);
  };

  return (
    <>
      <PageContainer>
        <PageHeader
          title="Računi"
          description={
            isAdmin
              ? "Računi svih korisnika; račun koji je unelo više korisnika prikazuje se jednom."
              : "Svi računi koje ste uneli."
          }
        />
        <ListToolbar
          id="racuni"
          search={{
            label: "Pretraga računa",
            placeholder: "Prodavnica, preduzeće, PIB ili ID računa",
            value: params.q,
            onChange: (q) => setParams({ q }, { replace: true }),
          }}
          sort={{
            options: RECEIPT_SORT_OPTIONS,
            value: params.sort,
            onChange: (sort) => setParams({ sort }),
          }}
          filters={
            <>
              <PeriodFilter
                id="racuni-period"
                from={params.od}
                to={params.do}
                onChange={(from, to) => setParams({ od: from, do: to })}
              />
              <PriceRangeFilter
                id="racuni-cena"
                from={params.cenaOd}
                to={params.cenaDo}
                onChange={(from, to) => setParams({ cenaOd: from, cenaDo: to })}
              />
            </>
          }
          chips={chips}
          onClearFilters={() =>
            setParams({
              od: undefined,
              do: undefined,
              cenaOd: undefined,
              cenaDo: undefined,
            })
          }
          onClearAll={() => clearFilters()}
          resultCount={receiptsQuery.data?.count}
        />
        <ListResults
          query={receiptsQuery}
          page={page}
          onPageCorrection={(nextPage) => setPage(nextPage, { replace: true })}
          getPageHref={getPageHref}
          countForms={{
            one: "Pronađen {n} račun",
            few: "Pronađena {n} računa",
            other: "Pronađeno {n} računa",
          }}
          filtered={params.q !== undefined || chips.length > 0}
          onClearFilters={() => clearFilters()}
          emptyTitle={
            isAdmin ? "Još nema nijednog računa" : "Još nemate nijedan račun"
          }
          emptyDescription={
            isAdmin ? undefined : "Račun unosite na početnoj strani."
          }
          errorTitle="Računi nisu učitani"
        >
          {(receipts) => (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {receipts.map((receipt) => (
                <ReceiptCard
                  key={receipt.id}
                  receipt={receipt}
                  onOpen={() => openReceipt(receipt.id)}
                />
              ))}
            </div>
          )}
        </ListResults>
      </PageContainer>
      <ReceiptDialog
        receiptId={dialogReceiptId}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </>
  );
};

export default Receipts;
