import { request } from "../api/http";
import type {
  CompanyDetail,
  CompanyFilterParams,
  CompanyPage,
  CompanyType,
  CompanyTypeInput,
} from "../types/api";

/** Preduzeće sa prodajnim mestima, tipom korisnika, brojem poseta i potrošnjom (jedan zahtev). */
export const getCompany = (tin: number) =>
  request<CompanyDetail>(`/api/companies/${tin}/`);

export const filterCompanies = (params: CompanyFilterParams) =>
  request<CompanyPage>("/api/companies/", { query: { ...params } });

/** Logo menja samo ADMIN; greška validacije (format, veličina) je u fieldErrors.img. */
export const changeCompanyImage = (tin: number, image: File) => {
  const formData = new FormData();
  formData.append("img", image);
  return request<CompanyDetail>(`/api/companies/${tin}/image/`, {
    method: "PUT",
    formData,
  });
};

/** Dodela tipa preduzeću; null uklanja korisnikov tip. */
export const setCompanyType = (tin: number, type: number | null) =>
  request<CompanyDetail>(`/api/companies/${tin}/type/`, {
    method: "PUT",
    json: { type },
  });

// --- Tipovi preduzeća (lični, svaki korisnik ima svoje) ---

export const getCompanyTypes = () =>
  request<CompanyType[]>("/api/company-types/");

/** Naziv je jedinstven po korisniku (duplikat: VALIDATION_ERROR sa fieldErrors.name). */
export const createCompanyType = (input: CompanyTypeInput) =>
  request<CompanyType>("/api/company-types/", { method: "POST", json: input });

export const updateCompanyType = (id: number, input: CompanyTypeInput) =>
  request<CompanyType>(`/api/company-types/${id}/`, {
    method: "PUT",
    json: input,
  });

export const deleteCompanyType = (id: number) =>
  request<null>(`/api/company-types/${id}/`, { method: "DELETE" });
