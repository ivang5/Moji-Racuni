import React, { useState } from "react";
import { TypeAnimation } from "react-type-animation";
import { getCompanyOrderCode } from "../utils/utils";
import Dropdown from "react-dropdown";
import FormGroup from "../components/FormGroup";
import Paginator from "../components/Paginator";
import Spinner from "../components/Spinner";
import Toast from "../components/Toast";
import CompanyCard from "../components/CompanyCard";
import Company from "../components/Company";
import useToast from "../hooks/useToast";
import usePaginatedListState from "../hooks/usePaginatedListState";
import useModalDismiss from "../hooks/useModalDismiss";
import useAuthUser from "../hooks/useAuthUser";
import useCompanyTypesQuery from "../hooks/queries/useCompanyTypesQuery";
import useCompaniesListQuery from "../hooks/queries/useCompaniesListQuery";
import useCompanyDetailQuery from "../hooks/queries/useCompanyDetailQuery";
import {
  useCreateCompanyTypeMutation,
  useDeleteCompanyTypeMutation,
  useSetCompanyTypeMutation,
  useUpdateCompanyTypeMutation,
} from "../hooks/mutations/useCompanyTypeMutations";
import useChangeCompanyImageMutation from "../hooks/mutations/useChangeCompanyImageMutation";
import { ApiError, fieldError } from "../api/errors";
import type { CompanyType } from "../types/api";

type TypeValidation = {
  name: string;
  description: string;
};

type CompanyFilterForm = HTMLFormElement & {
  name: HTMLInputElement;
  tin: HTMLInputElement;
  // Nema ga za ADMIN-a (tipovi su lični)
  type?: HTMLInputElement;
};

type CompanyTypeForm = HTMLFormElement & {
  name: HTMLInputElement;
  description: HTMLTextAreaElement;
};

const Companies = () => {
  const [selectedType, setSelectedType] = useState<CompanyType | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedCompanyTin, setSelectedCompanyTin] = useState<number | null>(
    null,
  );
  const [modalOpenType, setModalOpenType] = useState(false);
  const [typeModalMain, setTypeModalMain] = useState(true);
  const [typeValidation, setTypeValidation] = useState<TypeValidation>({
    name: "",
    description: "",
  });
  const [typeValidationSecondary, setTypeValidationSecondary] =
    useState<TypeValidation>({
      name: "",
      description: "",
    });
  const [typeCreationOpen, setTypeCreationOpen] = useState(false);
  const [typeDeletionOpen, setTypeDeletionOpen] = useState(false);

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
    initialSortBy: "Naziv",
    initialSortType: "Rastuće",
    initialSearchObj: {
      name: "%",
      tin: "%",
      type: "%",
    },
  });

  const { toast, toastOpen, showToast, closeToast } = useToast(7000);

  const { isAdmin } = useAuthUser();
  // Tipovi preduzeća su lični: ADMIN ih nema, pa nema ni pretrage i sortiranja po tipu
  const sortByOptions = isAdmin ? ["Naziv", "PIB"] : ["Naziv", "PIB", "Tip"];
  const sortTypeOptions = ["Rastuće", "Opadajuće"];
  const { data: companyTypes = [] } = useCompanyTypesQuery();
  const orderBy = getCompanyOrderCode(sortBy);
  const ascendingOrder = sortType === "Opadajuće" ? "desc" : "asc";
  const {
    data: companiesData,
    isFetching: companiesLoading,
    isError: companiesError,
  } = useCompaniesListQuery({
    name: searchObj.name,
    tin: searchObj.tin,
    type: searchObj.type,
    orderBy,
    ascendingOrder,
    page: pageNum,
  });
  const { mutateAsync: createCompanyTypeMutation } =
    useCreateCompanyTypeMutation();
  const { mutateAsync: updateCompanyTypeMutation } =
    useUpdateCompanyTypeMutation();
  const { mutateAsync: deleteCompanyTypeMutation } =
    useDeleteCompanyTypeMutation();
  const { mutateAsync: setCompanyTypeMutation } = useSetCompanyTypeMutation();
  const { mutateAsync: changeCompanyImageMutation } =
    useChangeCompanyImageMutation();
  const { data: modalCompany } = useCompanyDetailQuery(selectedCompanyTin);
  const companies = companiesData?.results ?? [];
  const pageCount = companiesData?.pageCount ?? 0;

  const showError = (text: string) =>
    showToast({ title: "Greška", text, error: true });

  const applyFilters = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget as CompanyFilterForm;
    let name = "%";
    let tin = "%";
    let type = "%";

    if (form.name.value.trim() !== "") {
      name = form.name.value.trim();
    }
    if (form.tin.value.trim() !== "") {
      tin = form.tin.value.trim();
    }
    if (form.type && form.type.value !== "") {
      type = form.type.value;
    }

    setSearchOpen(false);

    setSearchObj({
      name: name,
      tin: tin,
      type: type,
    });
  };

  const openModal = (companyTin: number) => {
    setModalOpen(true);
    setSelectedCompanyTin(companyTin);
    document.body.style.overflowY = "hidden";
  };

  const resetModal = () => {
    setModalOpen(false);
    setSelectedCompanyTin(null);
    setTypeModalMain(true);
    setModalOpenType(false);
    setTypeCreationOpen(false);
    setTypeDeletionOpen(false);
    document.body.style.overflow = "auto";
  };

  const createCompanyType = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget as CompanyTypeForm;

    let valid = true;
    const validationObj: TypeValidation = { name: "", description: "" };

    if (form.name.value.trim() === "") {
      validationObj.name = "Naziv tipa ne sme biti prazan!";
      valid = false;
    } else if (form.name.value.trim().length > 11) {
      validationObj.name = "Naziv tipa ne sme sadržati više od 11 karaktera!";
      valid = false;
    }
    if (form.description.value.trim() === "") {
      validationObj.description = "Opis tipa ne sme biti prazan!";
      valid = false;
    }

    if (!valid) {
      setTypeValidation(validationObj);
      return;
    }

    // Vlasnika tipa postavlja server
    const companyTypeInfo = {
      name: form.name.value.trim(),
      description: form.description.value.trim(),
    };

    try {
      await createCompanyTypeMutation(companyTypeInfo);
    } catch (error) {
      // Npr. "Već imate tip sa ovim nazivom." (naziv je jedinstven po korisniku)
      if (error instanceof ApiError && error.code === "VALIDATION_ERROR") {
        setTypeValidation({
          name: fieldError(error, "name"),
          description: fieldError(error, "description"),
        });
        return;
      }

      showError("Tip preduzeća nije kreiran, pokušajte ponovo.");
      return;
    }

    setTypeValidation(validationObj);
    setTypeCreationOpen(false);
    showToast({
      title: "Uspešno",
      text: "Tip preduzeća je uspešno kreiran.",
    });
  };

  const changeType = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget as CompanyTypeForm;

    let valid = true;
    const validationObj: TypeValidation = { name: "", description: "" };

    if (form.name.value.trim() === "") {
      validationObj.name = "Naziv tipa ne sme biti prazan!";
      valid = false;
    }

    if (form.description.value.trim() === "") {
      validationObj.description = "Opis tipa ne sme biti prazan!";
      valid = false;
    }

    if (!valid) {
      setTypeValidationSecondary(validationObj);
      return;
    }

    const typeInfo = {
      name: form.name.value.trim(),
      description: form.description.value.trim(),
    };

    if (!selectedType) {
      return;
    }

    try {
      await updateCompanyTypeMutation({ id: selectedType.id, input: typeInfo });
    } catch (error) {
      if (error instanceof ApiError && error.code === "VALIDATION_ERROR") {
        setTypeValidationSecondary({
          name: fieldError(error, "name"),
          description: fieldError(error, "description"),
        });
        return;
      }
      showError("Tip preduzeća nije promenjen, pokušajte ponovo.");
      return;
    }
    setTypeValidationSecondary(validationObj);
    setTypeModalMain(true);
    showToast({
      title: "Uspešno",
      text: "Tip preduzeća je uspešno promenjen.",
    });
  };

  const deleteCompanyType = async () => {
    if (!selectedType) {
      return;
    }
    try {
      await deleteCompanyTypeMutation(selectedType.id);
    } catch {
      showError("Tip preduzeća nije obrisan, pokušajte ponovo.");
      return;
    }
    setTypeModalMain(true);
    showToast({
      title: "Uspešno",
      text: "Tip preduzeća je uspešno obrisan.",
    });
  };

  const changeCompanyType = async (id: number | null) => {
    if (!modalCompany) {
      return;
    }

    try {
      await setCompanyTypeMutation({ tin: modalCompany.tin, type: id });
    } catch {
      showError("Tip preduzeća nije promenjen, pokušajte ponovo.");
      return;
    }
    showToast({
      title: "Uspešno",
      text: "Tip preduzeća uspešno promenjen.",
    });
  };

  const changeCompanyImg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const image = e.target.files?.[0];
    if (!image || !modalCompany) {
      return;
    }

    const currentCompany = modalCompany;
    // Isti fajl mora moći ponovo da se izabere posle greške
    e.target.value = "";

    try {
      await changeCompanyImageMutation({
        tin: currentCompany.tin,
        image,
      });
    } catch (error) {
      showError(
        fieldError(error, "img") ||
          "Slika preduzeća nije promenjena, pokušajte ponovo.",
      );
      return;
    }

    showToast({
      title: "Uspešno",
      text: "Slika preduzeća uspešno promenjena.",
    });
  };

  useModalDismiss(resetModal);

  return (
    <div data-legacy>
      <div className="l-container">
        <div className="companies">
          <TypeAnimation
            className="text-animator text-animator--fast u-pt-1 u-pb-3"
            sequence={[`Pregled preduzeća`]}
            wrapper="h1"
            speed={10}
            cursor={false}
          />
          <div className="companies__search u-mb-1">
            <div
              className={
                searchOpen
                  ? "companies__search-wrapper companies__search-wrapper--open"
                  : "companies__search-wrapper"
              }
            >
              <h2
                className="companies__search-title u-pb-2"
                onClick={() => setSearchOpen(!searchOpen)}
              >
                Pretraga <i className="arrow arrow--down"></i>
              </h2>
              <form
                className="companies__search-fields"
                onSubmit={applyFilters}
              >
                <div className="companies__search-fields-wrapper">
                  <FormGroup name="tin" text="PIB" type="text" inline={true} />
                  <FormGroup
                    name="name"
                    text="Naziv"
                    type="text"
                    inline={true}
                  />
                  {!isAdmin && (
                    <FormGroup
                      name="type"
                      text="Tip"
                      type="text"
                      inline={true}
                    />
                  )}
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
          <div className="companies__sort u-mb-2">
            <h4 className="companies__sort-title">Sortiraj po: </h4>
            <div className="companies__sort-wrapper">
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
          <button
            className="btn btn-primary btn-round u-mb-2"
            onClick={() => {
              setModalOpenType(true);
              document.body.style.overflowY = "hidden";
            }}
          >
            Upravljaj tipovima preduzeća{" "}
            <i className="arrow arrow--right arrow--btn"></i>
          </button>
          {companiesLoading ? (
            <div className="companies__items-empty">
              <Spinner />
            </div>
          ) : companies.length === 0 ? (
            <div className="companies__items-no-results">
              <h4>
                {companiesError
                  ? "Preduzeća nisu učitana, pokušajte ponovo."
                  : "Nije pronađeno nijedno preduzeće."}
              </h4>
            </div>
          ) : (
            <div className="companies__items">
              {companies.map((company) => {
                return (
                  <CompanyCard
                    key={company.tin}
                    tin={company.tin}
                    name={company.name}
                    image={company.image}
                    type={company.type}
                    visits={company.visits}
                    openModal={openModal}
                  />
                );
              })}
            </div>
          )}
          {!companiesLoading && pageCount > 1 && (
            <Paginator
              pageCount={pageCount}
              activePage={pageNum}
              path="/preduzeca"
            />
          )}
        </div>
      </div>
      {modalOpen && (
        <div className="modal">
          {modalCompany ? (
            <div className="modal__content">
              <Company
                company={modalCompany}
                changeCompanyImg={changeCompanyImg}
                companyTypes={companyTypes}
                changeCompanyType={changeCompanyType}
              />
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
      {modalOpenType && (
        <div className="modal">
          <div className="modal__content">
            {typeModalMain ? (
              <div className="company-type">
                <div className="company-type__overview">
                  <h3 className="u-t-center">Pregled tipova preduzeća</h3>
                  {companyTypes.length > 0 ? (
                    <div className="company-type__tag-wrapper">
                      {companyTypes.map((type) => (
                        <div
                          className="company-type__tag"
                          key={type.id}
                          onClick={() => {
                            setSelectedType(type);
                            setTypeModalMain(false);
                          }}
                        >
                          {type.name}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="company-type__empty u-t-center">
                      Trenutno ne postoji nijedan tip preduzeća.
                    </p>
                  )}
                </div>
                <div className="modal__options modal__options--single">
                  {!typeCreationOpen ? (
                    <button
                      className="btn btn-primary btn-round"
                      onClick={() => setTypeCreationOpen(true)}
                    >
                      Dodaj tip preduzeća
                    </button>
                  ) : (
                    <div className="modal__deletion">
                      <h4 className="modal__deletion-title">
                        Dodavanje tipa preduzeća
                      </h4>
                      <form
                        className="company-type__form"
                        onSubmit={createCompanyType}
                      >
                        <FormGroup
                          name="name"
                          text="Naziv"
                          type="text"
                          inline={true}
                          error={typeValidation.name}
                        />
                        <textarea
                          className="company-type__form-field"
                          name="description"
                          id="description"
                          placeholder="Kratak opis tipa..."
                        ></textarea>
                        <span
                          className={
                            typeValidation.description === ""
                              ? "u-d-none"
                              : "form__error company-type__form-error"
                          }
                        >
                          {typeValidation.description}
                        </span>
                        <button
                          className="btn btn-primary btn-primary--gray btn-round company-type__form-btn"
                          type="button"
                          onClick={() => {
                            setTypeCreationOpen(false);
                            setTypeValidation({
                              name: "",
                              description: "",
                            });
                          }}
                        >
                          Odustani
                        </button>
                        <button
                          className="btn btn-primary btn-round company-type__form-btn"
                          type="submit"
                        >
                          Dodaj
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="modal__options">
                  <div className="modal__deletion">
                    <div className="company-type__back-btn-wrapper">
                      <button
                        className="company-type__back-btn"
                        onClick={() => {
                          setTypeModalMain(true);
                          setTypeValidationSecondary({
                            name: "",
                            description: "",
                          });
                        }}
                      >
                        <i className="arrow arrow--left"></i> Nazad
                      </button>
                    </div>
                    <h4 className="modal__deletion-title">
                      Upravljanje tipom preduzeća
                    </h4>
                    {selectedType && (
                      <form
                        className="company-type__form"
                        onSubmit={changeType}
                      >
                        <FormGroup
                          name="name"
                          text="Naziv"
                          type="text"
                          inline={true}
                          error={typeValidationSecondary.name}
                          defaultVal={selectedType.name}
                        />
                        <textarea
                          className="company-type__form-field"
                          name="description"
                          id="description"
                          placeholder="Kratak opis tipa..."
                          defaultValue={selectedType.description}
                        ></textarea>
                        <span
                          className={
                            typeValidationSecondary.description === ""
                              ? "u-d-none"
                              : "form__error company-type__form-error"
                          }
                        >
                          {typeValidationSecondary.description}
                        </span>
                        <button
                          className="btn btn-primary btn-primary--yellow btn-round company-type__form-btn"
                          type="submit"
                        >
                          Sačuvaj
                        </button>
                        <button
                          className="btn btn-primary btn-primary--red btn-round company-type__form-btn"
                          type="button"
                          onClick={() => {
                            setTypeDeletionOpen((prevState) => !prevState);
                          }}
                        >
                          Obriši
                        </button>
                      </form>
                    )}
                  </div>
                </div>
                {typeDeletionOpen && (
                  <div className="modal__options">
                    <div className="modal__deletion">
                      <h4 className="modal__deletion-title">
                        Brisanje tipa preduzeća
                      </h4>
                      <p className="modal__deletion-text">
                        Da li ste sigurni da želite da obrišete tip?
                      </p>
                      <div className="modal__deletion-btn-group">
                        <button
                          className="btn btn-primary btn-primary--gray btn-round"
                          onClick={() => setTypeDeletionOpen(false)}
                        >
                          Odustani
                        </button>
                        <button
                          className="btn btn-primary btn-primary--red btn-round"
                          onClick={() => {
                            deleteCompanyType();
                            setTypeDeletionOpen(false);
                          }}
                        >
                          Potvrdi
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          <span
            className="close"
            onClick={() => {
              setModalOpenType(false);
              setTypeCreationOpen(false);
              setTypeDeletionOpen(false);
              setTypeModalMain(true);
              setTypeValidation({
                name: "",
                description: "",
              });
              setTypeValidationSecondary({
                name: "",
                description: "",
              });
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

export default Companies;
