import React, { useState } from "react";
import { toast } from "sonner";
import FormGroup from "../components/FormGroup";
import Spinner from "../components/Spinner";
import CompanyCard from "../components/CompanyCard";
import Company from "../components/Company";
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
import PageContainer from "@/components/layout/PageContainer";
import PageHeader from "@/components/layout/PageHeader";
import ChoiceFilter from "@/components/list/ChoiceFilter";
import type { FilterChip } from "@/components/list/FilterChips";
import ListResults from "@/components/list/ListResults";
import ListToolbar from "@/components/list/ListToolbar";
import { Button } from "@/components/ui/button";
import useListSearchParams from "@/hooks/useListSearchParams";
import {
  getCompanyListConfig,
  NO_TYPE,
  toCompanyApiParams,
} from "@/lib/lists/companies";

type TypeValidation = {
  name: string;
  description: string;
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

  const { isAdmin } = useAuthUser();
  // Tipovi preduzeća su lični: ADMIN ih nema, pa nema ni filtera i sortiranja po tipu
  const listConfig = getCompanyListConfig(isAdmin);
  const { params, page, setParams, clearFilters, setPage, getPageHref } =
    useListSearchParams(listConfig.schema);
  const { data: companyTypes = [] } = useCompanyTypesQuery();
  const companiesQuery = useCompaniesListQuery(
    toCompanyApiParams(params, page),
  );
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

  const showError = (text: string) => toast.error(text);

  const typeOptions = [
    { value: NO_TYPE, label: "Bez tipa" },
    ...companyTypes.map((type) => ({
      value: String(type.id),
      label: type.name,
    })),
  ];
  const chips: FilterChip[] = [];
  if (params.tip !== undefined) {
    const type = typeOptions.find((option) => option.value === params.tip);
    chips.push({
      key: "tip",
      label: `Tip: ${type?.label ?? "nepoznat"}`,
      onRemove: () => setParams({ tip: undefined }),
    });
  }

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
    toast.success("Tip preduzeća je uspešno kreiran.");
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
    toast.success("Tip preduzeća je uspešno promenjen.");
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
    toast.success("Tip preduzeća je uspešno obrisan.");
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
    toast.success("Tip preduzeća uspešno promenjen.");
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

    toast.success("Slika preduzeća uspešno promenjena.");
  };

  useModalDismiss(resetModal);

  return (
    <>
      <PageContainer>
        <PageHeader
          title="Preduzeća"
          description={
            isAdmin
              ? "Sva preduzeća sa unetih računa."
              : "Preduzeća u kojima imate račune."
          }
          actions={
            <Button
              variant="outline"
              onClick={() => {
                setModalOpenType(true);
                document.body.style.overflowY = "hidden";
              }}
            >
              Upravljaj tipovima preduzeća
            </Button>
          }
        />
        <ListToolbar
          id="preduzeca"
          search={{
            label: "Pretraga preduzeća",
            placeholder: "Naziv ili PIB preduzeća",
            value: params.q,
            onChange: (q) => setParams({ q }, { replace: true }),
          }}
          sort={{
            options: listConfig.sortOptions,
            value: params.sort,
            onChange: (sort) => setParams({ sort }),
          }}
          filters={
            isAdmin ? undefined : (
              <ChoiceFilter
                id="preduzeca-tip"
                label="Tip preduzeća"
                allLabel="Svi tipovi"
                options={typeOptions}
                value={params.tip}
                onChange={(tip) => setParams({ tip })}
              />
            )
          }
          chips={chips}
          onClearFilters={() => setParams({ tip: undefined })}
          onClearAll={() => clearFilters()}
          resultCount={companiesQuery.data?.count}
        />
        <ListResults
          query={companiesQuery}
          page={page}
          onPageCorrection={(nextPage) => setPage(nextPage, { replace: true })}
          getPageHref={getPageHref}
          countForms={{
            one: "Pronađeno {n} preduzeće",
            few: "Pronađena {n} preduzeća",
            other: "Pronađeno {n} preduzeća",
          }}
          filtered={params.q !== undefined || chips.length > 0}
          onClearFilters={() => clearFilters()}
          emptyTitle="Još nema nijednog preduzeća"
          emptyDescription={
            isAdmin
              ? undefined
              : "Preduzeće se dodaje automatski kada unesete račun iz njega."
          }
          errorTitle="Preduzeća nisu učitana"
        >
          {(companies) => (
            <div data-legacy>
              <div className="companies__items">
                {companies.map((company) => (
                  <CompanyCard
                    key={company.tin}
                    tin={company.tin}
                    name={company.name}
                    image={company.image}
                    type={company.type}
                    visits={company.visits}
                    openModal={openModal}
                  />
                ))}
              </div>
            </div>
          )}
        </ListResults>
      </PageContainer>
      <div data-legacy>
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
      </div>
    </>
  );
};

export default Companies;
