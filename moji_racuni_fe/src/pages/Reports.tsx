import React, { useEffect, useRef, useState } from "react";
import { TypeAnimation } from "react-type-animation";
import {
  getTenYearsAgo,
  dateBEFormatter,
  getReportOrderCode,
  getTomorrow,
} from "../utils/utils";
import DatePicker from "react-datepicker";
import Dropdown from "react-dropdown";
import FormGroup from "../components/FormGroup";
import Paginator from "../components/Paginator";
import Spinner from "../components/Spinner";
import Toast from "../components/Toast";
import ReportCard from "../components/ReportCard";
import Report from "../components/Report";
import useToast from "../hooks/useToast";
import usePaginatedListState from "../hooks/usePaginatedListState";
import useModalDismiss from "../hooks/useModalDismiss";
import useAuthUser from "../hooks/useAuthUser";
import useReportsListQuery from "../hooks/queries/useReportsListQuery";
import useReportByIdQuery from "../hooks/queries/useReportByIdQuery";
import useSetReportSeenMutation from "../hooks/mutations/useSetReportSeenMutation";
import useRespondToReportMutation from "../hooks/mutations/useRespondToReportMutation";
import useDeleteReportMutation from "../hooks/mutations/useDeleteReportMutation";

type ReportFilterForm = HTMLFormElement & {
  id: HTMLInputElement;
  request: HTMLInputElement;
  receipt: HTMLInputElement;
  user?: HTMLInputElement;
};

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
  const [fromDate, setFromDate] = useState(getTenYearsAgo());
  const [toDate, setToDate] = useState(getTomorrow());

  const {
    pageNum,
    searchOpen,
    setSearchOpen,
    sortBy,
    setSortBy,
    sortType,
    setSortType,
    searchObj,
    setSearchObj,
  } = usePaginatedListState({
    initialSortBy: "Datum",
    initialSortType: "Opadajuće",
    initialSearchObj: {
      dateFrom: dateBEFormatter(getTenYearsAgo()),
      dateTo: dateBEFormatter(getTomorrow()),
      id: "%",
      receipt: "%",
      user: "%",
      request: "%",
    },
  });

  const { toast, toastOpen, showToast, closeToast } = useToast(7000);

  const sortByOptions = ["Datum", "Status"];
  const sortTypeOptions = ["Rastuće", "Opadajuće"];
  const { userRole } = useAuthUser();
  const orderBy = getReportOrderCode(sortBy);
  const ascendingOrder = sortType === "Opadajuće" ? "desc" : "asc";

  const { data, isFetching, isError } = useReportsListQuery({
    dateFrom: searchObj.dateFrom,
    dateTo: searchObj.dateTo,
    id: searchObj.id,
    receipt: searchObj.receipt,
    user: searchObj.user,
    request: searchObj.request,
    orderBy,
    ascendingOrder,
    page: pageNum,
  });
  const { mutate: setReportSeen } = useSetReportSeenMutation();
  const { mutateAsync: respondToReportMutation } = useRespondToReportMutation();
  const { mutateAsync: deleteReportMutation } = useDeleteReportMutation();
  const { data: modalReport } = useReportByIdQuery(selectedReportId);

  const reports = data?.results ?? [];
  const pageCount = data?.pageCount ?? 0;
  const reportsLoading = isFetching;

  const applyFilters = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget as ReportFilterForm;
    const dateFrom = dateBEFormatter(fromDate);
    const dateTo = dateBEFormatter(toDate);
    let id = "%";
    let receipt = "%";
    let user = "%";
    let request = "%";

    if (form.id.value !== "") {
      id = form.id.value;
    }
    if (form.request.value.trim() !== "") {
      request = form.request.value.trim();
    }
    if (form.user && form.user.value.trim() !== "") {
      user = form.user.value.trim();
    }
    if (form.receipt.value.trim() !== "") {
      receipt = form.receipt.value.trim();
    }

    setSearchOpen(false);

    setSearchObj({
      dateFrom: dateFrom,
      dateTo: dateTo,
      id: id,
      receipt: receipt,
      user: user,
      request: request,
    });
  };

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
      showToast({
        title: "Greška",
        text: "Odgovor nije poslat, pokušajte ponovo.",
        error: true,
      });
      return;
    }
    resetModal();
    showToast({
      title: "Uspešno",
      text: "Odgovor na prijavu je uspešno poslat.",
    });
  };

  const deleteReport = async (id: number) => {
    try {
      await deleteReportMutation(id);
    } catch {
      showToast({
        title: "Greška",
        text: "Prijava nije obrisana, pokušajte ponovo.",
        error: true,
      });
      return;
    }
    resetModal();
    showToast({
      title: "Uspešno",
      text: "Prijava je uspešno obrisana.",
    });
  };

  useModalDismiss(resetModal);

  return (
    <div data-legacy>
      <div className="l-container">
        <div className="reports">
          <TypeAnimation
            className="text-animator text-animator--fast u-pt-1 u-pb-3"
            sequence={[`Pregled prijava`]}
            wrapper="h1"
            speed={10}
            cursor={false}
          />
          <div className="reports__search u-mb-1">
            <div
              className={
                searchOpen
                  ? userRole !== "REGULAR"
                    ? "reports__search-wrapper reports__search-wrapper--open reports__search-wrapper--special"
                    : "reports__search-wrapper reports__search-wrapper--open"
                  : userRole !== "REGULAR"
                    ? "reports__search-wrapper reports__search-wrapper--special"
                    : "reports__search-wrapper"
              }
            >
              <h2
                className="reports__search-title u-pb-2"
                onClick={() => setSearchOpen(!searchOpen)}
              >
                Pretraga <i className="arrow arrow--down"></i>
              </h2>
              <form className="reports__search-fields" onSubmit={applyFilters}>
                <div className="reports__search-fields-wrapper">
                  <FormGroup name="id" text="ID" type="number" inline={true} />
                  <FormGroup
                    name="request"
                    text="Tekst prijave"
                    type="text"
                    inline={true}
                  />
                  <FormGroup
                    name="receipt"
                    text="ID računa"
                    type="number"
                    inline={true}
                  />
                  {userRole !== "REGULAR" && (
                    <FormGroup
                      name="user"
                      text="Korisnik"
                      type="text"
                      inline={true}
                    />
                  )}
                  <div className="reports__search-date-wrapper">
                    <span className="reports__search-lbl">Datum od</span>
                    <DatePicker
                      selected={fromDate}
                      onChange={(date: Date | null) => {
                        if (date) {
                          setFromDate(date);
                        }
                      }}
                      selectsStart
                      startDate={fromDate}
                      endDate={toDate}
                      dateFormat="d/MM/yyyy"
                      popperPlacement="bottom-start"
                    />
                  </div>
                  <div className="reports__search-date-wrapper">
                    <span className="reports__search-lbl">Datum do</span>
                    <DatePicker
                      selected={toDate}
                      onChange={(date: Date | null) => {
                        if (date) {
                          setToDate(date);
                        }
                      }}
                      selectsEnd
                      startDate={fromDate}
                      endDate={toDate}
                      minDate={fromDate}
                      dateFormat="d/MM/yyyy"
                      popperPlacement="bottom-start"
                    />
                  </div>
                </div>
                <button
                  className="btn btn-primary btn-round u-mb-2"
                  type="submit"
                >
                  Pretraži
                </button>
              </form>
            </div>
          </div>
          <div className="reports__sort u-mb-3">
            <h4 className="reports__sort-title">Sortiraj po: </h4>
            <div className="reports__sort-wrapper">
              <Dropdown
                options={sortByOptions}
                onChange={(value) => setSortBy(String(value.value))}
                value={sortBy}
                placeholder="Izaberite opciju"
              />
              <Dropdown
                options={sortTypeOptions}
                onChange={(value) => setSortType(String(value.value))}
                value={sortType}
                placeholder="Izaberite opciju"
              />
            </div>
          </div>
          {reportsLoading ? (
            <div className="reports__items-empty">
              <Spinner />
            </div>
          ) : reports.length === 0 ? (
            <div className="reports__items-no-results">
              <h4>
                {isError
                  ? "Prijave nisu učitane, pokušajte ponovo."
                  : "Nije pronađena nijedna prijava."}
              </h4>
            </div>
          ) : (
            <div className="reports__items">
              {reports.map((report) => {
                return (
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
                );
              })}
            </div>
          )}
          {!reportsLoading && pageCount > 1 && (
            <Paginator
              pageCount={pageCount}
              activePage={pageNum}
              path="/prijave"
            />
          )}
        </div>
      </div>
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
      {toastOpen && (
        <Toast
          title={toast.title}
          text={toast.text}
          error={toast.error}
          close={closeToast}
        />
      )}
    </div>
  );
};

export default Reports;
