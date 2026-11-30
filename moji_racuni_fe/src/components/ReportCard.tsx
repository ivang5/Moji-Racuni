import { dateTimeFormatter } from "../utils/utils";
import BellIcon from "../icons/bell-icon.svg";
import useAuthUser from "../hooks/useAuthUser";
import type { Report } from "../types/api";

type ReportCardProps = Pick<
  Report,
  "id" | "date" | "request" | "closed" | "seen" | "receipt" | "username"
> & {
  openModal: (id: number) => void;
};

const ReportCard = ({
  id,
  date,
  request,
  closed,
  seen,
  receipt,
  username,
  openModal,
}: ReportCardProps) => {
  const { userRole } = useAuthUser();

  return (
    <div
      className={
        closed
          ? !seen && userRole === "REGULAR"
            ? "report-card report-card--unseen"
            : "report-card report-card--closed"
          : "report-card"
      }
      onClick={() => openModal(id)}
    >
      {userRole === "REGULAR" && closed && !seen ? (
        <img
          className="report-card__icon"
          src={BellIcon}
          alt="oko"
          title="Nove promene"
        />
      ) : (
        <></>
      )}
      <div className="report-card__head-wrapper">
        <span className="report-card__date">{dateTimeFormatter(date)}</span>
        <h5 className="report-card__receipt">Prijava #{id}</h5>
        <h6>Račun #{receipt}</h6>
        <span
          className={closed ? "u-c-red u-d-block" : "u-c-green-4 u-d-block"}
        >
          {closed ? "Zatvorena" : "Otvorena"}
        </span>
        {userRole === "ADMIN" && (
          <span className="u-d-block report-card__user">
            Prijavio: {username}
          </span>
        )}
      </div>
      <div className="report-card__footer-wrapper">
        <p className="report-card__request">{request}</p>
      </div>
    </div>
  );
};

export default ReportCard;
