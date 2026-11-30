import React, { useRef } from "react";
import Dropdown from "react-dropdown";
import ImgPlaceholder from "../icons/placeholder-icon.svg";
import EditIcon from "../icons/edit-icon.svg";
import { formatPrice } from "../utils/utils";
import useAuthUser from "../hooks/useAuthUser";
import type { CompanyDetail, CompanyType } from "../types/api";

type CompanyProps = {
  company: CompanyDetail;
  changeCompanyImg: (e: React.ChangeEvent<HTMLInputElement>) => void;
  companyTypes: CompanyType[];
  /** null uklanja korisnikov tip */
  changeCompanyType: (typeId: number | null) => void;
};

const Company = ({
  company,
  changeCompanyImg,
  companyTypes,
  changeCompanyType,
}: CompanyProps) => {
  const companyTypeOptions: string[] = ["Bez tipa"];
  const { userRole } = useAuthUser();
  const imgInput = useRef<HTMLInputElement | null>(null);
  const currentTypeOption = company.type
    ? company.type.name
    : companyTypeOptions[0];

  companyTypes.forEach((type) => {
    companyTypeOptions.push(type.name);
  });

  const handleTypeChange = (selectedOption: string) => {
    if (selectedOption === currentTypeOption) {
      return;
    }
    const matchedType = companyTypes.find(
      (type) => type.name === selectedOption,
    );
    changeCompanyType(
      selectedOption === "Bez tipa" ? null : (matchedType?.id ?? null),
    );
  };

  const handleClick = () => {
    if (userRole !== "REGULAR") {
      imgInput.current?.click();
    }
  };

  return (
    <div className="company">
      {company && (
        <>
          <h4 className="company__title">
            {company.name} - {company.tin}
          </h4>
          <div className="company__body">
            <div
              className={
                userRole === "REGULAR"
                  ? "company__img-wrapper"
                  : "company__img-wrapper company__img-wrapper--editable"
              }
              onClick={handleClick}
            >
              <input
                className="company__img-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                ref={imgInput}
                onChange={(e) => {
                  changeCompanyImg(e);
                }}
              />
              <img
                className={
                  company.image
                    ? "company__img company__img--logo"
                    : "company__img"
                }
                src={company.image ?? ImgPlaceholder}
                alt="logo preduzeća"
              />
              {userRole !== "REGULAR" && (
                <img className="company__img-icon" src={EditIcon} alt="edit" />
              )}
            </div>
            <div className="u-fw-bold u-t-center u-mb-1">
              Broj poseta: {company.visits}
            </div>
            <div className="u-fw-bold u-t-center u-mb-2">
              Ukupna potrošnja: {formatPrice(company.spent)} RSD
            </div>
            <div className="company__type-wrapper">
              <span className="company__type-text">Tip: </span>
              <Dropdown
                options={companyTypeOptions}
                onChange={(option) => handleTypeChange(String(option.value))}
                value={currentTypeOption}
                placeholder="Izaberite opciju"
              />
            </div>
            <h5 className="u-pt-2">Prodajna mesta:</h5>
            <ul className="company__units">
              {company.units.map((unit) => (
                <li key={unit.id} className="company__unit">
                  <h6 className="company__unit-title">
                    #{unit.id} - {unit.name}
                  </h6>
                  <p className="company__unit-address">
                    <span className="u-fw-bold">Adresa:</span> {unit.address},{" "}
                    {unit.place} ({unit.municipality})
                  </p>
                  <div className="company__unit-category">
                    <span className="u-fw-bold">Kategorija:</span>{" "}
                    {unit.category}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
};

export default Company;
