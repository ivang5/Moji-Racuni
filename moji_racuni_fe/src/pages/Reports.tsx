import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import Spinner from "../components/Spinner";
import ReportCard from "../components/ReportCard";
import Report from "../components/Report";
import useModalDismiss from "../hooks/useModalDismiss";
import useAuthUser from "../hooks/useAuthUser";
import useReportsListQuery from "../hooks/queries/useReportsListQuery";
import useReportByIdQuery from "../hooks/queries/useReportByIdQuery";
import useSetReportSeenMutation from "../hooks/mutations/useSetReportSeenMutation";
import useRespondToReportMutation from "../hooks/mutations/useRespondToReportMutation";
import useDeleteReportMutation from "../hooks/mutations/useDeleteReportMutation";
import PageContainer from "@/components/layout/PageContainer";
import PageHeader from "@/components/layout/PageHeader";
import ChoiceFilter from "@/components/list/ChoiceFilter";
import type { FilterChip } from "@/components/list/FilterChips";
import ListResults from "@/components/list/ListResults";
import ListToolbar from "@/components/list/ListToolbar";
import PeriodFilter from "@/components/list/PeriodFilter";
import useListSearchParams from "@/hooks/useListSearchParams";
import { formatDateRange, fromIsoDates } from "@/lib/dateRanges";
import { findOption } from "@/lib/listSearchParams";
import {
  REPORT_SORT_OPTIONS,
  REPORT_STATUS_OPTIONS,
  reportListSchema,
  toReportApiParams,
} from "@/lib/lists/reports";

type ResponseForm = HTMLFormElement & {
  repmsg: HTMLTextAreaElement;
};

const Reports = () => {
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedReportId, setSelectedReportId] = useState<number | null>(null);
  const [responseOpen, setResponseOpen] = useState(false);
  const [responseValidation, setResponseValidation] = useState("");
  const [deletionOpen, setDeletionOpen] = useState(false);
  // Prijava koja je u otvorenom modalu već označena kao viđena (jedan zahtev po otvaranju)
  const seenMarkedReportId = useRef<number | null>(null);

  const { userRole, isAdmin } = useAuthUser();
  const { params, page, setParams, clearFilters, setPage, getPageHref } =
    useListSearchParams(reportListSchema);
  const reportsQuery = useReportsListQuery(toReportApiParams(params, page));
  const { mutate: setReportSeen } = useSetReportSeenMutation();
  const { mutateAsync: respondToReportMutation } = useRespondToReportMutation();
  const { mutateAsync: deleteReportMutation } = useDeleteReportMutation();
  const { data: modalReport } = useReportByIdQuery(selectedReportId);

  // "Neviđen odgovor" ima smisla samo za korisnika koji je podneo prijavu
  const statusOptions = isAdmin
    ? REPORT_STATUS_OPTIONS.filter((option) => option.value !== "nevidjen")
    : REPORT_STATUS_OPTIONS;
  const chips: FilterChip[] = [];
  if (params.od || params.do) {
    chips.push({
      key: "period",
      label: `Period: ${formatDateRange(fromIsoDates(params.od, params.do))}`,
      onRemove: () => setParams({ od: undefined, do: undefined }),
    });
  }
  if (params.status) {
    chips.push({
      key: "status",
      label: `Status: ${findOption(REPORT_STATUS_OPTIONS, params.status)?.label}`,
      onRemove: () => setParams({ status: undefined }),
    });
  }

  // Korisnik je video odgovor na zatvorenu prijavu čim se ona učita u modalu
  useEffect(() => {
    if (
      !modalOpen ||
      !modalReport ||
      userRole !== "REGULAR" ||
      !modalReport.closed ||
      modalReport.seen ||
      seenMarkedReportId.current === modalReport.id
    ) {
      return;
    }

    seenMarkedReportId.current = modalReport.id;
    setReportSeen(modalReport.id);
  }, [modalOpen, modalReport, setReportSeen, userRole]);

  const openModal = (reportId: number) => {
    setModalOpen(true);
    setSelectedReportId(reportId);
    seenMarkedReportId.current = null;
    document.body.style.overflowY = "hidden";
  };

  const resetModal = () => {
    setModalOpen(false);
    setSelectedReportId(null);
    setResponseOpen(false);
    setResponseValidation("");
    setDeletionOpen(false);
    seenMarkedReportId.current = null;
    document.body.style.overflow = "auto";
  };

  const sendResponse = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget as ResponseForm;

    if (form.repmsg.value.trim() === "") {
      setResponseValidation("Polje ne sme biti prazno!");
      return;
    } else if (form.repmsg.value.trim().length < 10) {
      setResponseValidation("Polje mora sadržati bar 10 karaktera!");
      return;
    }

    if (!modalReport?.id) {
      return;
    }

    const currentReport = modalReport;

    // Administrator menja samo odgovor i zatvara prijavu (seen postavlja server)
    const report = {
      response: form.repmsg.value.trim(),
      closed: true,
    };

    try {
      await respondToReportMutation({ id: currentReport.id, input: report });
    } catch {
      toast.error("Odgovor nije poslat, pokušajte ponovo.");
      return;
    }
    resetModal();
    toast.success("Odgovor na prijavu je uspešno poslat.");
  };

  const deleteReport = async (id: number) => {
    try {
      await deleteReportMutation(id);
    } catch {
      toast.error("Prijava nije obrisana, pokušajte ponovo.");
      return;
    }
    resetModal();
    toast.success("Prijava je uspešno obrisana.");
  };

  useModalDismiss(resetModal);

  return (
    <>
      <PageContainer>
        <PageHeader
          title={isAdmin ? "Prijave" : "Moje prijave"}
          description={
            isAdmin
              ? "Prijave nepravilnosti na računima svih korisnika."
              : "Vaše prijave nepravilnosti na računima i odgovori na njih."
          }
        />
        <ListToolbar
          id="prijave"
          search={{
            label: "Pretraga prijava",
            placeholder: isAdmin
              ? "Tekst prijave, korisnik, ID prijave ili računa"
              : "Tekst prijave, ID prijave ili računa",
            value: params.q,
            onChange: (q) => setParams({ q }, { replace: true }),
          }}
          sort={{
            options: REPORT_SORT_OPTIONS,
            value: params.sort,
            onChange: (sort) => setParams({ sort }),
          }}
          filters={
            <>
              <PeriodFilter
                id="prijave-period"
                from={params.od}
                to={params.do}
                onChange={(from, to) => setParams({ od: from, do: to })}
              />
              <ChoiceFilter
                id="prijave-status"
                label="Status"
                options={statusOptions}
                value={params.status}
                onChange={(status) =>
                  setParams({
                    status: findOption(REPORT_STATUS_OPTIONS, status)?.value,
                  })
                }
              />
            </>
          }
          chips={chips}
          onClearFilters={() =>
            setParams({ od: undefined, do: undefined, status: undefined })
          }
          onClearAll={() => clearFilters()}
          resultCount={reportsQuery.data?.count}
        />
        <ListResults
          query={reportsQuery}
          page={page}
          onPageCorrection={(nextPage) => setPage(nextPage, { replace: true })}
          getPageHref={getPageHref}
          countForms={{
            one: "Pronađena {n} prijava",
            few: "Pronađene {n} prijave",
            other: "Pronađeno {n} prijava",
          }}
          filtered={params.q !== undefined || chips.length > 0}
          onClearFilters={() => clearFilters()}
          emptyTitle={
            isAdmin ? "Još nema nijedne prijave" : "Još nemate nijednu prijavu"
          }
          emptyDescription={
            isAdmin
              ? undefined
              : "Nepravilnost na računu prijavljujete iz detalja računa."
          }
          errorTitle="Prijave nisu učitane"
        >
          {(reports) => (
            <div data-legacy>
              <div className="reports__items">
                {reports.map((report) => (
                  <ReportCard
                    key={report.id}
                    id={report.id}
                    date={report.date}
                    request={report.request}
                    closed={report.closed}
                    seen={report.seen}
                    receipt={report.receipt}
                    username={report.username}
                    openModal={openModal}
                  />
                ))}
              </div>
            </div>
          )}
        </ListResults>
      </PageContainer>
      <div data-legacy>
        {modalOpen && (
          <div className="modal">
            {modalReport?.request ? (
              <div className="modal__content">
                <Report reportInfo={modalReport} />
                {!modalReport?.response && (
                  <>
                    {userRole === "REGULAR" ? (
                      <div className="modal__options modal__options--single">
                        {!deletionOpen ? (
                          <button
                            className="btn btn-primary btn-primary--red btn-round"
                            onClick={() => setDeletionOpen(true)}
                          >
                            Obriši prijavu
                          </button>
                        ) : (
                          <div className="modal__deletion">
                            <h4 className="modal__deletion-title">
                              Brisanje prijave
                            </h4>
                            <p className="modal__deletion-text">
                              Da li ste sigurni da želite da obrišete prijavu?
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
                                  if (modalReport?.id !== undefined) {
                                    deleteReport(modalReport.id);
                                  }
                                }}
                              >
                                Obriši
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="modal__options modal__options--single">
                        {!responseOpen ? (
                          <button
                            className="btn btn-primary btn-primary--yellow btn-round"
                            onClick={() => setResponseOpen(true)}
                          >
                            Odgovori na prijavu
                          </button>
                        ) : (
                          <div className="modal__deletion">
                            <h4 className="modal__deletion-title">
                              Odgovor na prijavu
                            </h4>
                            <form
                              className="report__form"
                              onSubmit={sendResponse}
                            >
                              <textarea
                                className="report__form-field"
                                name="repmsg"
                                id="repmsg"
                                placeholder="Ukratko odgovorite na prijavu..."
                              ></textarea>
                              <span
                                className={
                                  responseValidation === ""
                                    ? "u-d-none"
                                    : "form__error report__form-error"
                                }
                              >
                                {responseValidation}
                              </span>
                              <button
                                className="btn btn-primary btn-primary--gray btn-round report__form-btn"
                                type="button"
                                onClick={() => {
                                  setResponseOpen(false);
                                  setResponseValidation("");
                                }}
                              >
                                Odustani
                              </button>
                              <button
                                className="btn btn-primary btn-primary--yellow btn-round report__form-btn"
                                type="submit"
                              >
                                Odgovori
                              </button>
                            </form>
                          </div>
                        )}
                      </div>
                    )}
                  </>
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
        )}
      </div>
    </>
  );
};

export default Reports;
