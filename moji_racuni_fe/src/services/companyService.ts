import { request } from "../api/http";
import type {
  Company,
  CompanyFilterParams,
  CompanyFull,
  CompanyPage,
  CompanyType,
  CompanyTypeInput,
  CompanyUnit,
  CompanyVisits,
} from "../types/api";

export const getCompany = (tin: number) =>
  request<Company>(`/api/companies/${tin}/`);

export const getCompanyUnit = (id: number) =>
  request<CompanyUnit>(`/api/company/units/${id}/`);

export const getCompanyUnits = (tin: number) =>
  request<CompanyUnit[]>("/api/company/units/", { query: { tin } });

/** Broj poseta i potrošnja korisnika u preduzeću (ADMIN: svih korisnika). */
export const getCompanyVisits = (tin: number) =>
  request<CompanyVisits>(`/api/companies/${tin}/visits/`);

export const filterCompanies = (params: CompanyFilterParams) =>
  request<CompanyPage>("/api/companies/filter/", { query: { ...params } });

/** Logo menja samo ADMIN; greška validacije (format, veličina) je u ApiError.details.img. */
export const changeCompanyImage = (tin: number, image: File) => {
  const formData = new FormData();
  formData.append("img", image);
  return request<Company>(`/api/companies/${tin}/change-img/`, {
    method: "PUT",
    formData,
  });
};

// --- Tipovi preduzeća (lični, svaki korisnik ima svoje) ---

export const getCompanyTypes = () =>
  request<CompanyType[]>("/api/company/types/");

/** Tip koji je korisnik dodelio preduzeću ili null. */
export const getCompanyTypeForCompany = (tin: number) =>
  request<CompanyType | null>("/api/company/types/company/", {
    query: { tin },
  });

/** 409 ako korisnik već ima tip sa istim nazivom. */
export const createCompanyType = (input: CompanyTypeInput) =>
  request<CompanyType>("/api/company/types/", { method: "POST", json: input });

export const updateCompanyType = (id: number, input: CompanyTypeInput) =>
  request<CompanyType>(`/api/company/types/${id}/`, {
    method: "PUT",
    json: input,
  });

export const deleteCompanyType = (id: number) =>
  request<null>(`/api/company/types/${id}/`, { method: "DELETE" });

/** Dodela tipa preduzeću; "none" uklanja korisnikov tip. */
export const setCompanyType = (tin: number, type: number | "none") =>
  request<Company>(`/api/companies/${tin}/change-type/`, {
    method: "PUT",
    json: { type },
  });

export const getCompanyFull = async (tin: number): Promise<CompanyFull> => {
  const [company, units, type, visits] = await Promise.all([
    getCompany(tin),
    getCompanyUnits(tin),
    getCompanyTypeForCompany(tin),
    getCompanyVisits(tin),
  ]);
  return { company, units, type, visits };
};
