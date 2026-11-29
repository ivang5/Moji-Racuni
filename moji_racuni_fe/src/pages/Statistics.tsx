import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { TypeAnimation } from "react-type-animation";
import DatePicker from "react-datepicker";
import {
  dateBEFormatter,
  formatPrice,
  getTenYearsAgo,
  getTomorrow,
  toPieChartData,
  toTimeSeriesChartData,
} from "../utils/utils";
import Chart from "../components/Chart";
import Spinner from "../components/Spinner";
import Toast from "../components/Toast";
import InfoIcon from "../icons/info-icon.png";
import { downloadBlob } from "../utils/downloadBlob";
import { getStatPlots } from "../services/statsService";
import { statsKeys } from "../services/queryKeys";
import type { PdfWorkerRequest, PdfWorkerResponse } from "../workers/WorkerPDF";
import useBaseStatsQuery from "../hooks/queries/useBaseStatsQuery";
import useStatisticsTimeSeriesQuery from "../hooks/queries/useStatisticsTimeSeriesQuery";
import {
  useStatisticsMostValuableItemsQuery,
  useStatisticsTopCompaniesQuery,
  useStatisticsTopCompanyTypesQuery,
} from "../hooks/queries/useStatisticsTopQueries";
import useAuthUser from "../hooks/useAuthUser";
import useToast from "../hooks/useToast";

// Broj stavki na grafikonima u PDF-u
const PDF_PLOTS_LIMIT = 10;

const Statistics = () => {
  const [showSpendings, setShowSpendings] = useState(true);
  const [showReceipts, setShowReceipts] = useState(false);
  const [showCompanies, setShowCompanies] = useState(false);
  const [showItems, setShowItems] = useState(false);
  const [fromDate, setFromDate] = useState(getTenYearsAgo());
  const [toDate, setToDate] = useState(getTomorrow());
  const [searchOpen, setSearchOpen] = useState(false);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const lastPdfRef = useRef<{ key: string; blob: Blob } | null>(null);
  const queryClient = useQueryClient();
  const { toast, toastOpen, showToast, closeToast } = useToast(7000);
  const fromDateStr = dateBEFormatter(fromDate);
  const toDateStr = dateBEFormatter(toDate);

  const dateParams = useMemo(
    () => ({ dateFrom: fromDateStr, dateTo: toDateStr }),
    [fromDateStr, toDateStr],
  );

  const baseStatsQuery = useBaseStatsQuery(dateParams);
  const receiptsByHourQuery = useStatisticsTimeSeriesQuery(
    "hours",
    "count",
    dateParams,
  );
  const receiptsByWeekdayQuery = useStatisticsTimeSeriesQuery(
    "weekdays",
    "count",
    dateParams,
  );
  const receiptsByMonthQuery = useStatisticsTimeSeriesQuery(
    "months",
    "count",
    dateParams,
  );
  const spentByHourQuery = useStatisticsTimeSeriesQuery(
    "hours",
    "spent",
    dateParams,
  );
  const spentByWeekdayQuery = useStatisticsTimeSeriesQuery(
    "weekdays",
    "spent",
    dateParams,
  );
  const spentByMonthQuery = useStatisticsTimeSeriesQuery(
    "months",
    "spent",
    dateParams,
  );
  const mostSpentCompaniesQuery = useStatisticsTopCompaniesQuery(
    "most-spent",
    dateParams,
  );
  const mostVisitedCompaniesQuery = useStatisticsTopCompaniesQuery(
    "most-visited",
    dateParams,
  );
  // Tipovi preduzeća su lični (ADMIN ih nema), pa se ADMIN-u ta sekcija ne prikazuje ni u PDF-u
  const { isAdmin } = useAuthUser();
  const mostSpentTypesQuery = useStatisticsTopCompanyTypesQuery(
    "most-spent",
    dateParams,
    !isAdmin,
  );
  const mostVisitedTypesQuery = useStatisticsTopCompanyTypesQuery(
    "most-visited",
    dateParams,
    !isAdmin,
  );
  const mostValuableItemsQuery =
    useStatisticsMostValuableItemsQuery(dateParams);

  const baseStats = baseStatsQuery.data;
  const totalSpent = baseStats?.totalSpent.totalSpent ?? 0;
  const receiptsCount = baseStats?.totalSpent.receiptsCount ?? 0;

  const receiptsByHour = toTimeSeriesChartData(
    receiptsByHourQuery.data ?? [],
    "hours",
    "count",
  );
  const receiptsByWeekday = toTimeSeriesChartData(
    receiptsByWeekdayQuery.data ?? [],
    "weekdays",
    "count",
  );
  const receiptsByMonth = toTimeSeriesChartData(
    receiptsByMonthQuery.data ?? [],
    "months",
    "count",
  );
  const spentByHour = toTimeSeriesChartData(
    spentByHourQuery.data ?? [],
    "hours",
    "spent",
  );
  const spentByWeekday = toTimeSeriesChartData(
    spentByWeekdayQuery.data ?? [],
    "weekdays",
    "spent",
  );
  const spentByMonth = toTimeSeriesChartData(
    spentByMonthQuery.data ?? [],
    "months",
    "spent",
  );
  const mostSpentCompanies = toPieChartData(
    mostSpentCompaniesQuery.data ?? [],
    (row) => row.companyName,
    (row) => row.priceSum,
    totalSpent,
  );
  const mostVisitedCompanies = toPieChartData(
    mostVisitedCompaniesQuery.data ?? [],
    (row) => row.companyName,
    (row) => row.receiptCount,
    receiptsCount,
  );
  const mostSpentTypes = toPieChartData(
    mostSpentTypesQuery.data ?? [],
    (row) => row.companyType,
    (row) => row.priceSum,
    totalSpent,
  );
  const mostVisitedTypes = toPieChartData(
    mostVisitedTypesQuery.data ?? [],
    (row) => row.companyType,
    (row) => row.receiptCount,
    receiptsCount,
  );
  const mostValuableItems = (mostValuableItemsQuery.data ?? []).map((item) => ({
    name: item.name,
    price: item.price,
  }));

  // PDF sadrži sekciju tipova samo ako korisnik ima tipove sa računima u periodu
  const pdfReady =
    baseStatsQuery.isSuccess && (isAdmin || !mostSpentTypesQuery.isPending);

  // Worker se pravi pri prvom preuzimanju i gasi pri napuštanju stranice
  useEffect(
    () => () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    },
    [],
  );

  const renderPdf = (payload: PdfWorkerRequest) =>
    new Promise<Blob>((resolve, reject) => {
      workerRef.current ??= new Worker(
        new URL("../workers/WorkerPDF.ts", import.meta.url),
        { type: "module" },
      );
      const worker = workerRef.current;
      worker.onmessage = (e: MessageEvent<PdfWorkerResponse>) => {
        if (e.data.ok) {
          resolve(e.data.blob);
        } else {
          reject(new Error(e.data.error));
        }
      };
      worker.onerror = () => reject(new Error("PDF worker failed."));
      worker.postMessage(payload);
    });

  // PDF se pravi tek na zahtev; isti period i isti podaci daju već napravljen PDF
  const downloadPdf = async () => {
    if (!baseStats) {
      return;
    }

    setPdfGenerating(true);
    try {
      const statPlots = await queryClient.fetchQuery({
        queryKey: statsKeys.plots(dateParams, PDF_PLOTS_LIMIT),
        queryFn: () => getStatPlots(dateParams, PDF_PLOTS_LIMIT),
      });
      const key = [
        fromDateStr,
        toDateStr,
        baseStatsQuery.dataUpdatedAt,
        mostSpentTypesQuery.dataUpdatedAt,
        queryClient.getQueryState(statsKeys.plots(dateParams, PDF_PLOTS_LIMIT))
          ?.dataUpdatedAt,
      ].join("|");

      let blob =
        lastPdfRef.current?.key === key ? lastPdfRef.current.blob : null;
      if (!blob) {
        blob = await renderPdf({
          statPlots,
          baseStats,
          fromDate,
          toDate,
          showCompanyTypes: mostSpentTypes.length > 0,
        });
        lastPdfRef.current = { key, blob };
      }
      downloadBlob(blob, "Statistika.pdf");
    } catch {
      showToast({
        title: "Greška",
        text: "PDF nije napravljen, pokušajte ponovo.",
        error: true,
      });
    } finally {
      setPdfGenerating(false);
    }
  };

  return (
    <div className="l-container">
      <div className="statistics">
        <TypeAnimation
          className="text-animator pt-1 pb-3"
          sequence={["Pregled statistike"]}
          wrapper="h1"
          speed={20}
          cursor={false}
        />
        <div className="statistics__search mb-1">
          <div
            className={
              searchOpen
                ? "statistics__search-wrapper statistics__search-wrapper--open"
                : "statistics__search-wrapper"
            }
          >
            <h2
              className="statistics__search-title pb-2"
              onClick={() => setSearchOpen(!searchOpen)}
            >
              Opcije <i className="arrow arrow--down"></i>
            </h2>
            <div className="statistics__search-fields">
              <div className="statistics__search-fields-wrapper">
                <div className="statistics__search-date-wrapper">
                  <span className="statistics__search-lbl">Datum od</span>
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
                <div className="statistics__search-date-wrapper">
                  <span className="statistics__search-lbl">Datum do</span>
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
                <ul className="statistics__search-checkbox-wrapper">
                  <li className="statistics__search-checkbox">
                    <input
                      className="flip"
                      type="checkbox"
                      id="check1"
                      checked={showSpendings}
                      onChange={() => {
                        setShowSpendings(true);
                        setShowReceipts(false);
                        setShowCompanies(false);
                        setShowItems(false);
                      }}
                    />
                    <label htmlFor="check1">
                      <span></span>Potrošnja
                    </label>
                  </li>
                  <li className="statistics__search-checkbox">
                    <input
                      className="flip"
                      type="checkbox"
                      id="check2"
                      checked={showReceipts}
                      onChange={() => {
                        setShowReceipts(true);
                        setShowSpendings(false);
                        setShowCompanies(false);
                        setShowItems(false);
                      }}
                    />
                    <label htmlFor="check2">
                      <span></span>Računi
                    </label>
                  </li>
                  <li className="statistics__search-checkbox">
                    <input
                      className="flip"
                      type="checkbox"
                      id="check3"
                      checked={showCompanies}
                      onChange={() => {
                        setShowCompanies(true);
                        setShowSpendings(false);
                        setShowReceipts(false);
                        setShowItems(false);
                      }}
                    />
                    <label htmlFor="check3">
                      <span></span>Preduzeća
                    </label>
                  </li>
                  <li className="statistics__search-checkbox">
                    <input
                      className="flip"
                      type="checkbox"
                      id="check4"
                      checked={showItems}
                      onChange={() => {
                        setShowItems(true);
                        setShowSpendings(false);
                        setShowReceipts(false);
                        setShowCompanies(false);
                      }}
                    />
                    <label htmlFor="check4">
                      <span></span>Stavke
                    </label>
                  </li>
                </ul>
              </div>
              {baseStats?.totalSpent.receiptsCount !== 0 && (
                <div className="statistics__btn-wrapper">
                  {!pdfReady || pdfGenerating ? (
                    <div className="btn btn-primary btn-round btn-spinner">
                      <Spinner small />
                    </div>
                  ) : (
                    <div className="statistics__pdf-btn">
                      <button
                        className="btn btn-primary btn-round"
                        type="button"
                        onClick={downloadPdf}
                      >
                        Preuzmi PDF
                      </button>
                      <div className="statistics__pdf-info">
                        <img
                          className="statistics__pdf-info-icon"
                          src={InfoIcon}
                          alt="info"
                        />
                        <div className="statistics__pdf-info-body">
                          <ul className="statistics__pdf-info-list">
                            <li>
                              PDF datoteka sadrži uvid u statistiku o potrošnji,
                              računima, preduzećima i stavkama.
                            </li>
                            <br />
                            <li>
                              Statistika sadržana u PDF datoteci je samo za
                              odabrani datumski opseg.
                            </li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        {showSpendings && (
          <>
            {baseStats ? (
              <div className="statistics__panel">
                <div className="statistics__panel-item">
                  <h6 className="c-gray">Ukupno potrošeno</h6>
                  <span className="stat-panel__item-val fs-3 fw-bold">
                    {baseStats.totalSpent.totalSpent
                      ? formatPrice(baseStats.totalSpent.totalSpent)
                      : 0}{" "}
                    RSD
                  </span>
                </div>
                <div className="statistics__panel-item">
                  <h6 className="c-gray">Potrošeno na PDV</h6>
                  <span className="stat-panel__item-val fs-3 fw-bold">
                    {baseStats.totalSpent.totalSpentVat
                      ? formatPrice(baseStats.totalSpent.totalSpentVat)
                      : 0}{" "}
                    RSD
                  </span>
                </div>
                <div className="statistics__panel-item">
                  <h6 className="c-gray">Najviše potrošeno u jednom danu</h6>
                  <span className="stat-panel__item-val fs-3 fw-bold">
                    {baseStats.mostSpentInADay.mostSpent
                      ? formatPrice(baseStats.mostSpentInADay.mostSpent)
                      : 0}{" "}
                    RSD
                  </span>
                </div>
              </div>
            ) : (
              <div className="statistics__panel__empty">
                <Spinner />
              </div>
            )}
            <h2 className="statistics__chart-wrapper-title mt-5">Potrošnja</h2>
            {spentByHour.length !== 0 ? (
              <div className="statistics__chart-wrapper mt-5">
                <Chart
                  type="bar"
                  data={spentByWeekday}
                  keys={["spent"]}
                  index="dayofweek"
                  tooltip="Potrošeno: "
                  title="Po danima"
                />
                <Chart
                  type="bar"
                  data={spentByMonth}
                  keys={["spent"]}
                  index="month"
                  tooltip="Potrošeno: "
                  title="Po mesecima"
                />
                <Chart
                  type="bar"
                  data={spentByHour}
                  keys={["spent"]}
                  index="hour"
                  tooltip="Potrošeno: "
                  title="Po satima"
                  desktop={true}
                />
              </div>
            ) : (
              <p className="statistics__chart-wrapper-text">
                Nedovoljno podataka da bi se prikazali grafikoni!
              </p>
            )}
          </>
        )}
        {showReceipts && (
          <>
            {baseStats ? (
              <div className="statistics__panel">
                <div className="statistics__panel-item">
                  <h6 className="c-gray">Ukupan broj računa</h6>
                  <span className="stat-panel__item-val fs-3 fw-bold">
                    {baseStats.totalSpent.receiptsCount}
                  </span>
                </div>
                <div className="statistics__panel-item">
                  <h6 className="c-gray">Najveći račun</h6>
                  <span className="stat-panel__item-val fs-3 fw-bold">
                    {baseStats.totalSpent.mostSpentReceipt
                      ? formatPrice(baseStats.totalSpent.mostSpentReceipt)
                      : 0}{" "}
                    RSD
                  </span>
                </div>
                <div className="statistics__panel-item">
                  <h6 className="c-gray">Prosečna vrednost računa</h6>
                  <span className="stat-panel__item-val fs-3 fw-bold">
                    {baseStats.totalSpent.avgSpentReceipt
                      ? formatPrice(baseStats.totalSpent.avgSpentReceipt)
                      : 0}{" "}
                    RSD
                  </span>
                </div>
              </div>
            ) : (
              <div className="statistics__panel__empty">
                <Spinner />
              </div>
            )}
            <h2 className="statistics__chart-wrapper-title mt-5">
              Broj računa
            </h2>
            {receiptsByHour.length !== 0 ? (
              <div className="statistics__chart-wrapper mt-5">
                <Chart
                  type="bar"
                  data={receiptsByWeekday}
                  keys={["count"]}
                  index="dayofweek"
                  tooltip="Broj računa: "
                  title="Po danima"
                />
                <Chart
                  type="bar"
                  data={receiptsByMonth}
                  keys={["count"]}
                  index="month"
                  tooltip="Broj računa: "
                  title="Po mesecima"
                />
                <Chart
                  type="bar"
                  data={receiptsByHour}
                  keys={["count"]}
                  index="hour"
                  tooltip="Broj računa: "
                  title="Po satima"
                  desktop={true}
                />
              </div>
            ) : (
              <p className="statistics__chart-wrapper-text">
                Nedovoljno podataka da bi se prikazali grafikoni!
              </p>
            )}
          </>
        )}
        {showCompanies && (
          <>
            {baseStats ? (
              <div className="statistics__panel">
                <div className="statistics__panel-item">
                  <h6 className="c-gray">Najposećenije preduzeće</h6>
                  <span className="stat-panel__item-val fs-3 fw-bold">
                    {baseStats.mostVisitedCompaniesInfo[0]?.companyName ??
                      "Nedovoljno podataka"}
                  </span>
                </div>
                <div className="statistics__panel-item">
                  <h6 className="c-gray">Broj posećenih preduzeća</h6>
                  <span className="stat-panel__item-val fs-3 fw-bold">
                    {baseStats.visitedCompaniesInfo.companyCount}
                  </span>
                </div>
                <div className="statistics__panel-item">
                  <h6 className="c-gray">Broj posećenih prodajnih mesta</h6>
                  <span className="stat-panel__item-val fs-3 fw-bold">
                    {baseStats.visitedCompaniesInfo.unitCount}
                  </span>
                </div>
              </div>
            ) : (
              <div className="statistics__panel__empty">
                <Spinner />
              </div>
            )}
            <h2 className="statistics__chart-wrapper-title mt-5">Preduzeća</h2>
            {mostSpentCompanies.length !== 0 ? (
              <div className="statistics__chart-wrapper mt-4">
                <Chart
                  type="pie"
                  data={mostSpentCompanies}
                  tooltip="cena"
                  title="Najveći troškovi"
                />
                <Chart
                  type="pie"
                  data={mostVisitedCompanies}
                  tooltip="broj"
                  title="Najposećenija"
                />
              </div>
            ) : (
              <p className="statistics__chart-wrapper-text">
                Nedovoljno podataka da bi se prikazali grafikoni!
              </p>
            )}
            {!isAdmin && (
              <>
                <h2 className="statistics__chart-wrapper-title mt-5">
                  Tipovi preduzeća
                </h2>
                {mostSpentTypes.length !== 0 ? (
                  <div className="statistics__chart-wrapper mt-4">
                    <Chart
                      type="pie"
                      data={mostSpentTypes}
                      tooltip="cena"
                      title="Najveći troškovi"
                    />
                    <Chart
                      type="pie"
                      data={mostVisitedTypes}
                      tooltip="broj"
                      title="Najposećeniji"
                    />
                  </div>
                ) : (
                  <p className="statistics__chart-wrapper-text">
                    Nedovoljno podataka da bi se prikazali grafikoni!
                  </p>
                )}
              </>
            )}
          </>
        )}
        {showItems && (
          <>
            {baseStats ? (
              <div className="statistics__panel">
                <div className="statistics__panel-item">
                  <h6 className="c-gray">Najskuplja stavka</h6>
                  <span className="stat-panel__item-val fs-3 fw-bold">
                    {baseStats.mostValuableItems[0]?.name ??
                      "Nedovoljno podataka"}
                  </span>
                </div>
                <div className="statistics__panel-item">
                  <h6 className="c-gray">Najviše stavki na jednom računu</h6>
                  <span className="stat-panel__item-val fs-3 fw-bold">
                    {baseStats.mostItems.mostItems
                      ? baseStats.mostItems.mostItems
                      : 0}
                  </span>
                </div>
                <div className="statistics__panel-item">
                  <h6 className="c-gray">Prosečan broj stavki na računu</h6>
                  <span className="stat-panel__item-val fs-3 fw-bold">
                    {Math.round(baseStats.mostItems.avgItems ?? 0)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="statistics__panel__empty">
                <Spinner />
              </div>
            )}
            <h2 className="statistics__chart-wrapper-title mt-5">
              Stavke računa
            </h2>
            {receiptsByHour.length !== 0 ? (
              <div className="statistics__chart-wrapper mt-5">
                <Chart
                  type="bar"
                  data={mostValuableItems}
                  keys={["price"]}
                  index="name"
                  tooltip="Cena: "
                  title="Najskuplje"
                  customAxis={true}
                />
              </div>
            ) : (
              <p className="statistics__chart-wrapper-text">
                Nedovoljno podataka da bi se prikazali grafikoni!
              </p>
            )}
          </>
        )}
      </div>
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

export default Statistics;
