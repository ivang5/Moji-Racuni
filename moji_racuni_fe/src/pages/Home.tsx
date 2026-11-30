import React, { useRef, useState } from "react";
import Receipt from "../components/Receipt";
import Spinner from "../components/Spinner";
import StatPanel from "../components/StatPanel";
import {
  capitalize,
  getPercentageChange,
  getTimeSpanRange,
} from "../utils/utils";
import { TypeAnimation } from "react-type-animation";
import FormGroup from "../components/FormGroup";
import InfoIcon from "../icons/info-icon.png";
import Toast from "../components/Toast";
import Report from "../components/Report";
import useToast from "../hooks/useToast";
import { validateReceiptLink } from "../utils/validators";
import useAuthUser from "../hooks/useAuthUser";
import useStatsSummaryQuery from "../hooks/queries/useStatsSummaryQuery";
import useLastReceiptQuery from "../hooks/queries/useLastReceiptQuery";
import useLastReportQuery from "../hooks/queries/useLastReportQuery";
import useImportReceiptMutation from "../hooks/mutations/useImportReceiptMutation";
import { getReceiptImportErrorMessage } from "../utils/receiptImportErrors";
import type { StatsSummary } from "../types/api";
import type { PercentageChanges, TimeSpan } from "../types/ui";

type AddReceiptForm = HTMLFormElement & {
  receiptLink: HTMLInputElement;
};

const toNullableNumber = (value: string | null): number | null => {
  if (value === null) {
    return null;
  }

  return Number(value);
};

const EMPTY_PERCENTAGE_CHANGES: PercentageChanges = {
  totalSpent: null,
  unitCount: null,
  mostVisitedCompanyReceiptCount: null,
  mostVisitedCompanyPriceSum: null,
  mostValuableItemPrice: null,
};

const change = (oldValue?: number | null, newValue?: number | null) =>
  toNullableNumber(getPercentageChange(oldValue, newValue));

/** Promena u odnosu na prethodni period (za "Sve" nema prethodnog perioda). */
const getPercentageChanges = (
  timeSpan: TimeSpan,
  stats: StatsSummary | undefined,
  previousStats: StatsSummary | undefined,
): PercentageChanges => {
  if (timeSpan === "all" || !stats || !previousStats) {
    return EMPTY_PERCENTAGE_CHANGES;
  }

  return {
    totalSpent: change(previousStats.totalSpent, stats.totalSpent),
    unitCount: change(previousStats.unitCount, stats.unitCount),
    mostVisitedCompanyReceiptCount: change(
      previousStats.topCompany?.receiptCount,
      stats.topCompany?.receiptCount,
    ),
    mostVisitedCompanyPriceSum: change(
      previousStats.topCompany?.priceSum,
      stats.topCompany?.priceSum,
    ),
    mostValuableItemPrice: change(
      previousStats.topItem?.price,
      stats.topItem?.price,
    ),
  };
};

const Home = () => {
  const [timeSpan, setTimeSpan] = useState<TimeSpan>("month");
  const [receiptLinkValid, setReceiptLinkValid] = useState("");
  const receiptInputRef = useRef<HTMLInputElement | null>(null);
  const { userRole, username } = useAuthUser();
  const { toast, toastOpen, showToast, closeToast } = useToast(10000);
  // Jedan zahtev po periodu (trenutni i prethodni, paralelno)
  const statsQuery = useStatsSummaryQuery(getTimeSpanRange(timeSpan));
  // Za "Sve" nema prethodnog perioda, pa ni procentualne promene
  const previousStatsQuery = useStatsSummaryQuery(
    getTimeSpanRange(timeSpan, true),
    timeSpan !== "all",
  );
  const lastReceiptQuery = useLastReceiptQuery(userRole === "REGULAR");
  const lastReportQuery = useLastReportQuery(userRole === "ADMIN");
  const importReceiptMutation = useImportReceiptMutation();

  const stats = statsQuery.data;
  const statsLoading =
    statsQuery.isFetching ||
    (timeSpan !== "all" && previousStatsQuery.isFetching);
  const percentageChanges = getPercentageChanges(
    timeSpan,
    stats,
    previousStatsQuery.data,
  );

  const addingReceipt = importReceiptMutation.isPending;
  const receiptLoading = lastReceiptQuery.isFetching;
  const reportLoading = lastReportQuery.isFetching;
  const lastReceipt = lastReceiptQuery.data;
  const lastReport = lastReportQuery.data;

  const addReceipt = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget as AddReceiptForm;
    setReceiptLinkValid("");
    const validationMessage = validateReceiptLink(form.receiptLink.value);

    if (validationMessage !== "") {
      setReceiptLinkValid(validationMessage);
      return;
    }

    try {
      await importReceiptMutation.mutateAsync(form.receiptLink.value.trim());
    } catch (error) {
      setReceiptLinkValid(getReceiptImportErrorMessage(error));
      return;
    }

    showToast({
      title: "Uspešno",
      text: "Račun je uspešno dodat.",
    });

    if (receiptInputRef.current) {
      receiptInputRef.current.value = "";
    }
  };

  return (
    <>
      <div className="l-container" data-legacy>
        <TypeAnimation
          className="text-animator u-py-1"
          sequence={[`${capitalize(username || "")}, dobrodošli nazad!`]}
          wrapper="h1"
          speed={20}
          cursor={false}
        />
        {userRole === "REGULAR" && (
          <>
            <h2 className="u-pt-4 u-pt-lg-4">
              Dodajte račun{" "}
              <div className="info">
                <img className="info__icon" src={InfoIcon} alt="info" />
                <div className="info__body">
                  <ul className="info__list">
                    <li>
                      Za dodavanje novog računa unesite link koji dobijete
                      skeniranjem QR koda sa fiskalnog računa.
                    </li>
                    <br />
                    <li>
                      Ukoliko unesete validan link, a dobijete grešku, izdavalac
                      računa verovatno još uvek nije uneo račun u sistem.
                    </li>
                  </ul>
                </div>
              </div>
            </h2>
            <form className="form form--simple u-pb-2" onSubmit={addReceipt}>
              <FormGroup
                ref={receiptInputRef}
                name="receiptLink"
                text="Link fiskalnog računa"
                type="text"
                error={receiptLinkValid}
                success=""
              />
              {!addingReceipt ? (
                <button className="btn btn-primary btn-round" type="submit">
                  Dodaj račun
                </button>
              ) : (
                <div className="btn btn-primary btn-round btn-spinner">
                  <Spinner small />
                </div>
              )}
            </form>
          </>
        )}
        {stats ? (
          <StatPanel
            stats={stats}
            timeSpan={timeSpan}
            setTimeSpan={setTimeSpan}
            percentageChanges={percentageChanges}
            statsLoading={statsLoading}
          />
        ) : (
          <>
            <h2 className="u-mt-4">Statistika</h2>
            <div className="stat-panel-empty u-mb-4">
              <Spinner />
            </div>
          </>
        )}
        {userRole === "REGULAR" ? (
          <div className="u-pb-4 u-pt-2">
            <h2>Poslednji račun</h2>
            {receiptLoading ? (
              <div className="receipt-empty">
                <Spinner />
              </div>
            ) : (
              <>
                {lastReceipt ? (
                  <Receipt receipt={lastReceipt} fullWidth={true} />
                ) : (
                  <div className="receipt-empty">
                    <h3 className="u-pb-2">Nije pronađen nijedan račun...</h3>
                    <p>
                      Dodajte barem jedan račun da bi se prikazao u ovoj
                      sekciji.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="u-pb-4 u-pt-2">
            <h2>Poslednja prijava</h2>
            {reportLoading ? (
              <div className="receipt-empty">
                <Spinner />
              </div>
            ) : (
              <>
                {lastReport ? (
                  <Report reportInfo={lastReport} hasLink={true} />
                ) : (
                  <div className="receipt-empty">
                    <h3 className="u-pb-2">
                      Nije pronađena nijedna prijava...
                    </h3>
                    <p>
                      Kada bude postojala barem jedna prijava biće prikazana
                      ovde.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
      {toastOpen && (
        <Toast title={toast.title} text={toast.text} close={closeToast} />
      )}
    </>
  );
};

export default Home;
