import React, { useRef, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import Spinner from "../components/Spinner";
import StatPanel from "../components/StatPanel";
import {
  capitalize,
  getPercentageChange,
  getTimeSpanRange,
} from "../utils/utils";
import FormGroup from "../components/FormGroup";
import InfoIcon from "../icons/info-icon.png";
import { validateReceiptLink } from "../utils/validators";
import useAuthUser from "../hooks/useAuthUser";
import useStatsSummaryQuery from "../hooks/queries/useStatsSummaryQuery";
import useLastReceiptQuery from "../hooks/queries/useLastReceiptQuery";
import useLastReportQuery from "../hooks/queries/useLastReportQuery";
import useImportReceiptMutation from "../hooks/mutations/useImportReceiptMutation";
import { getReceiptImportErrorMessage } from "../utils/receiptImportErrors";
import type { StatsSummary } from "../types/api";
import type { PercentageChanges, TimeSpan } from "../types/ui";
import EmptyState from "@/components/common/EmptyState";
import { LoadingState } from "@/components/common/LoadingState";
import ReceiptDetails from "@/components/receipts/ReceiptDetails";
import ReportDetails from "@/components/reports/ReportDetails";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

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

    toast.success("Račun je uspešno dodat.");

    if (receiptInputRef.current) {
      receiptInputRef.current.value = "";
    }
  };

  return (
    <div className="l-container">
      <div data-legacy>
        <h1 className="u-py-1">{capitalize(username)}, dobrodošli nazad!</h1>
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
      </div>
      {userRole === "REGULAR" ? (
        <section aria-labelledby="poslednji-racun" className="u-pb-4 u-pt-2">
          <div data-legacy>
            <h2 id="poslednji-racun">Poslednji račun</h2>
          </div>
          {lastReceiptQuery.isPending ? (
            <LoadingState className="mt-4" label="Učitavanje računa..." />
          ) : lastReceipt ? (
            <Card className="mt-4 max-w-3xl">
              <CardHeader className="border-b">
                <CardTitle className="text-lg">
                  Račun #{lastReceipt.id}
                </CardTitle>
                <CardAction>
                  <Link
                    to="/racuni"
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    Svi računi
                  </Link>
                </CardAction>
              </CardHeader>
              <CardContent>
                <ReceiptDetails receipt={lastReceipt} />
              </CardContent>
            </Card>
          ) : (
            <EmptyState
              className="mt-4 max-w-3xl"
              title="Još nemate nijedan račun"
              description="Dodajte račun preko linka sa QR koda i ovde će se prikazati poslednji."
            />
          )}
        </section>
      ) : (
        <section aria-labelledby="poslednja-prijava" className="u-pb-4 u-pt-2">
          <div data-legacy>
            <h2 id="poslednja-prijava">Poslednja prijava</h2>
          </div>
          {lastReportQuery.isPending ? (
            <LoadingState className="mt-4" label="Učitavanje prijave..." />
          ) : lastReport ? (
            <Card className="mt-4 max-w-3xl">
              <CardHeader className="border-b">
                <CardTitle className="text-lg">
                  Prijava #{lastReport.id}
                </CardTitle>
                <CardAction>
                  <Link
                    to="/prijave"
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    Sve prijave
                  </Link>
                </CardAction>
              </CardHeader>
              <CardContent>
                <ReportDetails report={lastReport} />
              </CardContent>
            </Card>
          ) : (
            <EmptyState
              className="mt-4 max-w-3xl"
              title="Još nema nijedne prijave"
              description="Kada korisnik prijavi nepravilnost na računu, prijava će se prikazati ovde."
            />
          )}
        </section>
      )}
    </div>
  );
};

export default Home;
