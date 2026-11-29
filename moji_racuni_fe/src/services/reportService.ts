import { request } from "../api/http";
import type {
  Report,
  ReportCreateInput,
  ReportFilterParams,
  ReportPage,
  ReportResponseInput,
} from "../types/api";
import { nullIfNotFound } from "./nullIfNotFound";

export const getReport = (id: number) => request<Report>(`/api/reports/${id}/`);

/** Poslednja prijava ili null kada nema nijedne (samo ADMIN). */
export const getLastReport = () =>
  nullIfNotFound(request<Report>("/api/reports/last/"));

export const filterReports = (params: ReportFilterParams) =>
  request<ReportPage>("/api/reports/filter/", { query: { ...params } });

/** Datum prijave i korisnika postavlja server. */
export const createReport = (input: ReportCreateInput) =>
  request<Report>("/api/reports/", { method: "POST", json: input });

/** Odgovor administratora; "viđeno" postavlja server. */
export const respondToReport = (id: number, input: ReportResponseInput) =>
  request<Report>(`/api/reports/${id}/`, { method: "PUT", json: input });

export const setReportSeen = (id: number) =>
  request<Report>(`/api/reports/${id}/set-seen/`, { method: "PUT" });

export const deleteReport = (id: number) =>
  request<null>(`/api/reports/${id}/`, { method: "DELETE" });
