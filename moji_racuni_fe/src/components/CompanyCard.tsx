import ImgPlaceholder from "../icons/placeholder-icon.svg";
import type { CompanyListRow } from "../types/api";

type CompanyCardProps = Pick<
  CompanyListRow,
  "tin" | "name" | "image" | "type" | "visits"
> & {
  openModal: (tin: number) => void;
};

// Red liste ima tip korisnika i broj poseta, pa kartica ne šalje dodatne zahteve
const CompanyCard = ({
  tin,
  name,
  image,
  type,
  visits,
  openModal,
}: CompanyCardProps) => {
  const companyTypeName = type?.name.trim();

  return (
    <div className="company-card" onClick={() => openModal(tin)}>
      <div className="company-card__head-wrapper">
        <h5 className="company-card__name">{name}</h5>
        <span className="company-card__tin">{tin}</span>
      </div>
      <img
        className={
          image
            ? "company-card__img company-card__img--logo"
            : "company-card__img"
        }
        src={image ?? ImgPlaceholder}
        alt="logo preduzeća"
      />
      {companyTypeName && (
        <span className="company-card__type">{companyTypeName}</span>
      )}
      <div className="company-card__visits">Broj poseta: {visits}</div>
    </div>
  );
};

export default CompanyCard;
