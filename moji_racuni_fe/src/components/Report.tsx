import { Link } from "react-router";
import { dateTimeFormatter } from "../utils/utils";
import useAuthUser from "../hooks/useAuthUser";
import type { Report as ReportModel } from "../types/api";

type ReportProps = {
  reportInfo: ReportModel;
  hasLink?: boolean;
};

const Report = ({ reportInfo, hasLink = false }: ReportProps) => {
  const { userRole } = useAuthUser();

  return (
    <div className="report-details">
      <h4 className="report-details__title">Prijava #{reportInfo.id}</h4>
      <div className="report-details__body">
        <p className="report-details__date u-fw-bold">
          {dateTimeFormatter(reportInfo.date)}
        </p>
        <div className="report-details__status">
          Račun: <span className="u-fw-bold">#{reportInfo.receipt}</span>
        </div>
        <div className="report-details__status">
          Status:{" "}
          <span
            className={
              reportInfo.closed ? "u-fw-bold u-c-red" : "u-fw-bold u-c-green-4"
            }
          >
            {reportInfo.closed ? "Zatvorena" : "Otvorena"}
          </span>
        </div>
        {userRole === "ADMIN" && (
          <div className="report-details__user">
            Prijavio:
            <span className="u-fw-bold">
              {" "}
              {reportInfo.username} (#{reportInfo.user})
            </span>
          </div>
        )}
        <div className="report-details__text u-pt-2">
          <h5 className="report-details__text-title">Opis:</h5>
          <p className="report-details__text-content">{reportInfo.request}</p>
        </div>
        {reportInfo.response && (
          <div className="report-details__text u-pt-2">
            <h5 className="report-details__text-title">Odgovor:</h5>
            <p className="report-details__text-content">
              {reportInfo.response}
            </p>
          </div>
        )}
        {hasLink && (
          <Link className="report-details__link" to="/prijave">
            Pregled prijava <i className="arrow arrow--right"></i>
          </Link>
        )}
      </div>
    </div>
  );
};

export default Report;
