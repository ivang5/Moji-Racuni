import React, { useState } from "react";
import { TypeAnimation } from "react-type-animation";
import ReceiptCard from "../components/ReceiptCard";
import {
  getTenYearsAgo,
  dateBEFormatter,
  getReceiptOrderCode,
  getTomorrow,
} from "../utils/utils";
import DatePicker from "react-datepicker";
import Dropdown from "react-dropdown";
import FormGroup from "../components/FormGroup";
import Paginator from "../components/Paginator";
import Receipt from "../components/Receipt";
import Spinner from "../components/Spinner";
import Toast from "../components/Toast";
import useToast from "../hooks/useToast";
import usePaginatedListState from "../hooks/usePaginatedListState";
import useModalDismiss from "../hooks/useModalDismiss";
import useAuthUser from "../hooks/useAuthUser";
import useReceiptsListQuery from "../hooks/queries/useReceiptsListQuery";
import useReceiptDetailQuery from "../hooks/queries/useReceiptDetailQuery";
import useDeleteReceiptMutation from "../hooks/mutations/useDeleteReceiptMutation";
import useCreateReportMutation from "../hooks/mutations/useCreateReportMutation";

type ReceiptFilterForm = HTMLFormElement & {
  id: HTMLInputElement;
  unit: HTMLInputElement;
  tin: HTMLInputElement;
  priceFrom: HTMLInputElement;
  priceTo: HTMLInputElement;
};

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
      unit: "%",
      tin: "%",
      priceFrom: 0,
      priceTo: 9999999,
    },
  });

  const { toast, toastOpen, showToast, closeToast } = useToast(7000);

  const sortByOptions = ["Datum", "Prodavnica", "PIB", "Cena", "PDV"];
  const sortTypeOptions = ["Rastuće", "Opadajuće"];
  const { userRole } = useAuthUser();
  const orderBy = getReceiptOrderCode(sortBy);
  const ascendingOrder = sortType === "Opadajuće" ? "desc" : "asc";

  const { data, isFetching, isError } = useReceiptsListQuery({
    dateFrom: searchObj.dateFrom,
    dateTo: searchObj.dateTo,
    id: searchObj.id,
    unitName: searchObj.unit,
    tin: searchObj.tin,
    priceFrom: searchObj.priceFrom,
    priceTo: searchObj.priceTo,
    orderBy,
    ascendingOrder,
    page: pageNum,
  });
  const { mutateAsync: deleteReceiptMutation } = useDeleteReceiptMutation();
  const { mutateAsync: createReportMutation } = useCreateReportMutation();

  const receipts = data?.results ?? [];
  const pageCount = data?.pageCount ?? 0;
  const receiptsLoading = isFetching;
  const { data: modalReceipt } = useReceiptDetailQuery(selectedReceiptId);

  const applyFilters = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget as ReceiptFilterForm;
    const dateFrom = dateBEFormatter(fromDate);
    const dateTo = dateBEFormatter(toDate);
    let id = "%";
    let unit = "%";
    let tin = "%";
    let priceFrom = 0;
    let priceTo = 9999999;

    if (form.id.value !== "") {
      id = form.id.value;
    }
    if (form.unit.value.trim() !== "") {
      unit = form.unit.value.trim();
    }
    if (form.tin.value.trim() !== "") {
      tin = form.tin.value.trim();
    }
    if (form.priceFrom.value !== "") {
      priceFrom = Number(form.priceFrom.value);
    }
    if (form.priceTo.value !== "") {
      priceTo = Number(form.priceTo.value);
    }

    setSearchOpen(false);

    setSearchObj({
      dateFrom: dateFrom,
      dateTo: dateTo,
      id: id,
      unit: unit,
      tin: tin,
      priceFrom: priceFrom,
      priceTo: priceTo,
    });
  };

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
      showToast({
        title: "Greška",
        text: "Prijava nije poslata, pokušajte ponovo.",
        error: true,
      });
      return;
    }
    resetModal();
    showToast({
      title: "Uspešno",
      text: "Prijava je uspešno poslata.",
    });
  };

  const deleteReceipt = async (id: number) => {
    try {
      await deleteReceiptMutation(id);
    } catch {
      showToast({
        title: "Greška",
        text: "Račun nije obrisan, pokušajte ponovo.",
        error: true,
      });
      return;
    }
    resetModal();
    showToast({
      title: "Uspešno",
      text: "Račun je uspešno obrisan.",
    });
  };

  useModalDismiss(resetModal);

  return (
    <div data-legacy>
      <div className="l-container">
        <div className="receipts">
          <TypeAnimation
            className="text-animator text-animator--fast u-pt-1 u-pb-3"
            sequence={[`Pregled računa`]}
            wrapper="h1"
            speed={10}
            cursor={false}
          />
          <div className="receipts__search u-mb-1">
            <div
              className={
                searchOpen
                  ? "receipts__search-wrapper receipts__search-wrapper--open"
                  : "receipts__search-wrapper"
              }
            >
              <h2
                className="receipts__search-title u-pb-2"
                onClick={() => setSearchOpen(!searchOpen)}
              >
                Pretraga <i className="arrow arrow--down"></i>
              </h2>
              <form className="receipts__search-fields" onSubmit={applyFilters}>
                <div className="receipts__search-fields-wrapper">
                  <FormGroup name="id" text="ID" type="number" inline={true} />
                  <FormGroup
                    name="unit"
                    text="Preduzeće/Prodajno mesto"
                    type="text"
                    inline={true}
                  />
                  <FormGroup name="tin" text="PIB" type="text" inline={true} />
                  <FormGroup
                    name="priceFrom"
                    text="Cena od"
                    type="number"
                    inline={true}
                  />
                  <FormGroup
                    name="priceTo"
                    text="Cena do"
                    type="number"
                    inline={true}
                  />
                  <div className="receipts__search-date-wrapper">
                    <span className="receipts__search-lbl">Datum od</span>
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
                  <div className="receipts__search-date-wrapper">
                    <span className="receipts__search-lbl">Datum do</span>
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
          <div className="receipts__sort u-mb-3">
            <h4 className="receipts__sort-title">Sortiraj po: </h4>
            <div className="receipts__sort-wrapper">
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
          {receiptsLoading ? (
            <div className="receipts__items-empty">
              <Spinner />
            </div>
          ) : receipts.length === 0 ? (
            <div className="receipts__items-no-results">
              <h4>
                {isError
                  ? "Računi nisu učitani, pokušajte ponovo."
                  : "Nije pronađen nijedan račun."}
              </h4>
            </div>
          ) : (
            <div className="receipts__items">
              {receipts.map((receipt) => {
                return (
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
                );
              })}
            </div>
          )}
          {!receiptsLoading && pageCount > 1 && (
            <Paginator
              pageCount={pageCount}
              activePage={pageNum}
              path="/racuni"
            />
          )}
        </div>
      </div>
      {modalOpen && (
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
                          <form className="report__form" onSubmit={sendReport}>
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

export default Receipts;
