import React, { useEffect, useState } from "react";
import { TypeAnimation } from "react-type-animation";
import { getCompanyOrderCode } from "../utils/utils";
import Dropdown from "react-dropdown";
import FormGroup from "../components/FormGroup";
import Paginator from "../components/Paginator";
import Toast from "../components/Toast";
import { useNavigate, useParams } from "react-router";
import CompanyCard from "../components/CompanyCard";
import Company from "../components/Company";
import useToast from "../hooks/useToast";
import usePaginatedListState from "../hooks/usePaginatedListState";
import useModalDismiss from "../hooks/useModalDismiss";
import useRoutePageParam from "../hooks/useRoutePageParam";
import useAuthUser from "../hooks/useAuthUser";
import useCompanyTypesQuery from "../hooks/queries/useCompanyTypesQuery";
import useCompaniesListQuery from "../hooks/queries/useCompaniesListQuery";
import useFullCompanyInfoQuery from "../hooks/queries/useFullCompanyInfoQuery";
import useCreateCompanyTypeMutation from "../hooks/mutations/useCreateCompanyTypeMutation";
import useUpdateCompanyTypeMutation from "../hooks/mutations/useUpdateCompanyTypeMutation";
import useDeleteCompanyTypeMutation from "../hooks/mutations/useDeleteCompanyTypeMutation";
import useChangeCompanyTypeMutation from "../hooks/mutations/useChangeCompanyTypeMutation";
import useChangeCompanyImageMutation from "../hooks/mutations/useChangeCompanyImageMutation";
import { ApiError } from "../api/errors";
import type { CompanyTypeView } from "../types/viewModels";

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
  const { page } = useParams();
  const [selectedType, setSelectedType] = useState<Partial<CompanyTypeView>>(
    {},
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedCompanyTin, setSelectedCompanyTin] = useState<string | null>(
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
    setPageNum,
    pageNumbers,
    pageCount,
    setPageCount,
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

  const { userId, isAdmin } = useAuthUser();
  // Tipovi preduzeća su lični: ADMIN ih nema, pa nema ni pretrage i sortiranja po tipu
  const sortByOptions = isAdmin ? ["Naziv", "PIB"] : ["Naziv", "PIB", "Tip"];
  const sortTypeOptions = ["Rastuće", "Opadajuće"];
  const { data: companyTypes = [] } = useCompanyTypesQuery();
  const orderBy = getCompanyOrderCode(sortBy);
  const ascendingOrder = sortType === "Opadajuće" ? "desc" : "asc";
  const { data: companiesData, isFetching: companiesLoading } =
    useCompaniesListQuery({
      name: searchObj.name,
      tin: searchObj.tin,
      type: searchObj.type,
      orderBy,
      ascendingOrder,
      pageNum,
    });
  const { mutateAsync: createCompanyTypeMutation } =
    useCreateCompanyTypeMutation();
  const { mutateAsync: updateCompanyTypeMutation } =
    useUpdateCompanyTypeMutation();
  const { mutateAsync: deleteCompanyTypeMutation } =
    useDeleteCompanyTypeMutation();
  const { mutateAsync: changeCompanyTypeMutation } =
    useChangeCompanyTypeMutation();
  const { mutateAsync: changeCompanyImageMutation } =
    useChangeCompanyImageMutation();
  const { data: modalCompany } = useFullCompanyInfoQuery(selectedCompanyTin);
  const companies = companiesData?.companies || [];
  const navigate = useNavigate();

  useEffect(() => {
    if (companiesData?.pageCount) {
      setPageCount(companiesData.pageCount);
    }
  }, [companiesData?.pageCount, setPageCount]);

  useRoutePageParam({
    page,
    setPageNum,
    navigate,
  });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pageNum]);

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

  const openModal = (companyTin: string) => {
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
    if (!userId) {
      return;
    }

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

    const companyTypeInfo = {
      name: form.name.value.trim(),
      description: form.description.value.trim(),
      user: userId,
    };

    try {
      await createCompanyTypeMutation(companyTypeInfo);
    } catch (error) {
      if (error instanceof ApiError && error.code === "CONFLICT") {
        validationObj.name = "Naziv tipa već postoji!";
        setTypeValidation(validationObj);
        return;
      }

      throw error;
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
    if (!userId) {
      return;
    }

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
      user: userId,
    };

    if (!selectedType.id) {
      return;
    }

    await updateCompanyTypeMutation({ id: selectedType.id, typeInfo });
    setTypeModalMain(true);
    showToast({
      title: "Uspešno",
      text: "Tip preduzeća je uspešno promenjen.",
    });
  };

  const deleteCompanyType = async () => {
    if (!selectedType.id) {
      return;
    }
    await deleteCompanyTypeMutation(selectedType.id);
    setTypeModalMain(true);
    showToast({
      title: "Uspešno",
      text: "Tip preduzeća je uspešno obrisan.",
    });
  };

  const changeCompanyType = async (id: number | "none") => {
    if (!modalCompany?.company) {
      return;
    }

    const currentCompany = modalCompany.company;

    const typeInfo = {
      type: id,
    };
    await changeCompanyTypeMutation({
      tin: currentCompany.tin,
      typeInfo,
    });
    showToast({
      title: "Uspešno",
      text: "Tip preduzeća uspešno promenjen.",
    });
  };

  const changeCompanyImg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const image = e.target.files?.[0];
    if (!image || !modalCompany?.company) {
      return;
    }

    const currentCompany = modalCompany.company;
    // Isti fajl mora moći ponovo da se izabere posle greške
    e.target.value = "";

    try {
      await changeCompanyImageMutation({
        tin: currentCompany.tin,
        image,
      });
    } catch (error) {
      const details =
        error instanceof ApiError
          ? (error.details as Record<string, unknown> | null)
          : null;
      const messages = details?.img;
      showToast({
        title: "Greška",
        error: true,
        text: Array.isArray(messages)
          ? messages.join(" ")
          : "Slika preduzeća nije promenjena, pokušajte ponovo.",
      });
      return;
    }

    showToast({
      title: "Uspešno",
      text: "Slika preduzeća uspešno promenjena.",
    });
  };

  useModalDismiss(resetModal);

  return (
    <div>
      <div className="l-container">
        <div className="companies">
          <TypeAnimation
            className="text-animator text-animator--fast pt-1 pb-3"
            sequence={[`Pregled preduzeća`]}
            wrapper="h1"
            speed={10}
            cursor={false}
          />
          <div className="companies__search mb-1">
            <div
              className={
                searchOpen
                  ? "companies__search-wrapper companies__search-wrapper--open"
                  : "companies__search-wrapper"
              }
            >
              <h2
                className="companies__search-title pb-2"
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
                  className="btn btn-primary btn-round mb-2"
                  type="submit"
                >
                  Pretraži
                </button>
              </form>
            </div>
          </div>
          <div className="companies__sort mb-2">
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
            className="btn btn-primary btn-round mb-2"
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
              <div className="spinner">
                <div></div>
                <div></div>
                <div></div>
                <div></div>
              </div>
            </div>
          ) : companies.length === 0 ? (
            <div className="companies__items-no-results">
              <h4>Nije pronađeno nijedno preduzeće.</h4>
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
                    openModal={openModal}
                  />
                );
              })}
            </div>
          )}
          {pageNumbers && !companiesLoading && pageCount > 1 && (
            <Paginator
              pageNumbers={pageNumbers}
              activePage={pageNum}
              path="/preduzeca"
            />
          )}
        </div>
      </div>
      {modalOpen && (
        <div className="modal">
          {modalCompany?.company ? (
            <div className="modal__content">
              <Company
                companyInfo={modalCompany}
                changeCompanyImg={changeCompanyImg}
                companyTypes={companyTypes}
                changeCompanyType={changeCompanyType}
              />
            </div>
          ) : (
            <div className="modal-empty">
              <div className="spinner">
                <div></div>
                <div></div>
                <div></div>
                <div></div>
              </div>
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
                  <h3 className="t-center">Pregled tipova preduzeća</h3>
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
                    <p className="company-type__empty t-center">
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
                              ? "d-none"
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
                    {selectedType.id && (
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
                              ? "d-none"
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
