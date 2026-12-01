import React, { useState } from "react";
import { toast } from "sonner";
import ReceiptCard from "../components/ReceiptCard";
import Receipt from "../components/Receipt";
import Spinner from "../components/Spinner";
import useModalDismiss from "../hooks/useModalDismiss";
import useAuthUser from "../hooks/useAuthUser";
import useReceiptsListQuery from "../hooks/queries/useReceiptsListQuery";
import useReceiptDetailQuery from "../hooks/queries/useReceiptDetailQuery";
import useDeleteReceiptMutation from "../hooks/mutations/useDeleteReceiptMutation";
import useCreateReportMutation from "../hooks/mutations/useCreateReportMutation";
import PageContainer from "@/components/layout/PageContainer";
import PageHeader from "@/components/layout/PageHeader";
import type { FilterChip } from "@/components/list/FilterChips";
import ListResults from "@/components/list/ListResults";
import ListToolbar from "@/components/list/ListToolbar";
import PeriodFilter from "@/components/list/PeriodFilter";
import PriceRangeFilter from "@/components/list/PriceRangeFilter";
import useListSearchParams from "@/hooks/useListSearchParams";
import { formatDateRange, fromIsoDates } from "@/lib/dateRanges";
import {
  RECEIPT_SORT_OPTIONS,
  receiptListSchema,
  toReceiptApiParams,
} from "@/lib/lists/receipts";
import { formatPriceRange } from "@/utils/utils";

type ReportForm = HTMLFormElement & {
  repmsg: HTMLTextAreaElement;
};

const Receipts = () => {
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedReceiptId, setSelectedReceiptId] = useState<number | null>(
    null,
  );
  const [reportOpen, setReportOpen] = useState(false);
  const [reportValidation, setReportValidation] = useState("");
  const [deletionOpen, setDeletionOpen] = useState(false);

  const { userRole, isAdmin } = useAuthUser();
  const { params, page, setParams, clearFilters, setPage, getPageHref } =
    useListSearchParams(receiptListSchema);
  const receiptsQuery = useReceiptsListQuery(toReceiptApiParams(params, page));
  const { mutateAsync: deleteReceiptMutation } = useDeleteReceiptMutation();
  const { mutateAsync: createReportMutation } = useCreateReportMutation();
  const { data: modalReceipt } = useReceiptDetailQuery(selectedReceiptId);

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

  const openModal = (receiptId: number) => {
    setModalOpen(true);
    setSelectedReceiptId(receiptId);
    document.body.style.overflowY = "hidden";
  };

  const resetModal = () => {
    setModalOpen(false);
    setSelectedReceiptId(null);
    setReportOpen(false);
    setDeletionOpen(false);
    setReportValidation("");
    document.body.style.overflow = "auto";
  };

  const sendReport = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget as ReportForm;

    if (form.repmsg.value.trim() === "") {
      setReportValidation("Polje za opis ne sme biti prazno!");
      return;
    } else if (form.repmsg.value.trim().length < 10) {
      setReportValidation("Opis mora sadržati bar 10 karaktera!");
      return;
    }

    if (!modalReceipt) {
      return;
    }

    const currentReceipt = modalReceipt;

    // Datum prijave postavlja server
    const report = {
      receipt: currentReceipt.id,
      request: form.repmsg.value.trim(),
    };

    try {
      await createReportMutation(report);
    } catch {
      toast.error("Prijava nije poslata, pokušajte ponovo.");
      return;
    }
    resetModal();
    toast.success("Prijava je uspešno poslata.");
  };

  const deleteReceipt = async (id: number) => {
    try {
      await deleteReceiptMutation(id);
    } catch {
      toast.error("Račun nije obrisan, pokušajte ponovo.");
      return;
    }
    resetModal();
    toast.success("Račun je uspešno obrisan.");
  };

  useModalDismiss(resetModal);

  return (
    <>
      <PageContainer>
        <PageHeader
          title="Računi"
          description={
            isAdmin
              ? "Računi svih korisnika; račun koji je uneo više korisnika prikazuje se jednom."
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
            <div data-legacy>
              <div className="receipts__items">
                {receipts.map((receipt) => (
                  <ReceiptCard
                    key={receipt.id}
                    id={receipt.id}
                    date={receipt.date}
                    totalPrice={receipt.totalPrice}
                    totalVat={receipt.totalVat}
                    unitName={receipt.unitName}
                    companyTin={receipt.companyTin}
                    itemsCount={receipt.itemsCount}
                    openModal={openModal}
                  />
                ))}
              </div>
            </div>
          )}
        </ListResults>
      </PageContainer>
      {modalOpen && (
        <div data-legacy>
          <div className="modal">
            {modalReceipt ? (
              <div className="modal__content">
                <Receipt receipt={modalReceipt} />
                {userRole === "REGULAR" && (
                  <div className="modal__options">
                    {!reportOpen && !deletionOpen ? (
                      <>
                        <button
                          className="btn btn-primary btn-primary--yellow btn-round"
                          onClick={() => setReportOpen(true)}
                        >
                          Prijavi nepravilnost
                        </button>
                        <button
                          className="btn btn-primary btn-primary--red btn-round"
                          onClick={() => setDeletionOpen(true)}
                        >
                          Obriši račun
                        </button>
                      </>
                    ) : (
                      <>
                        {reportOpen && (
                          <div className="report">
                            <h4 className="report__title">Prijava računa</h4>
                            <form
                              className="report__form"
                              onSubmit={sendReport}
                            >
                              <textarea
                                className="report__form-field"
                                name="repmsg"
                                id="repmsg"
                                placeholder="Ukratko opišite nepravilnost na računu..."
                              ></textarea>
                              <span
                                className={
                                  reportValidation === ""
                                    ? "u-d-none"
                                    : "form__error report__form-error"
                                }
                              >
                                {reportValidation}
                              </span>
                              <button
                                className="btn btn-primary btn-primary--gray btn-round report__form-btn"
                                type="button"
                                onClick={() => {
                                  setReportOpen(false);
                                  setReportValidation("");
                                }}
                              >
                                Odustani
                              </button>
                              <button
                                className="btn btn-primary btn-primary--yellow btn-round report__form-btn"
                                type="submit"
                              >
                                Prijavi
                              </button>
                            </form>
                          </div>
                        )}
                        {deletionOpen && (
                          <div className="modal__deletion">
                            <h4 className="modal__deletion-title">
                              Brisanje računa
                            </h4>
                            <p className="modal__deletion-text">
                              Da li ste sigurni da želite da obrišete račun?
                            </p>
                            <div className="modal__deletion-btn-group">
                              <button
                                className="btn btn-primary btn-primary--gray btn-round"
                                onClick={() => setDeletionOpen(false)}
                              >
                                Odustani
                              </button>
                              <button
                                className="btn btn-primary btn-primary--red btn-round"
                                onClick={() => {
                                  if (modalReceipt) {
                                    deleteReceipt(modalReceipt.id);
                                  }
                                }}
                              >
                                Obriši
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="modal-empty">
                <Spinner />
              </div>
            )}
            <span
              className="close"
              onClick={() => {
                resetModal();
              }}
            ></span>
          </div>
        </div>
      )}
    </>
  );
};

export default Receipts;
