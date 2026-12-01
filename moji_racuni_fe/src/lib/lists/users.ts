import { z } from "zod";
import {
  choiceParam,
  findOption,
  optionValues,
  searchParam,
  sortParam,
  type ListOption,
} from "@/lib/listSearchParams";
import type { UserFilterParams } from "@/types/api";

type ApiSort = NonNullable<UserFilterParams["sort"]>;
type ApiStatus = NonNullable<UserFilterParams["status"]>;

export const USER_SORT_OPTIONS = [
  { value: "-registracija", label: "Najnoviji", api: "-date_joined" },
  { value: "registracija", label: "Najstariji", api: "date_joined" },
  { value: "korisnik", label: "Korisničko ime A–Ž", api: "username" },
  { value: "-korisnik", label: "Korisničko ime Ž–A", api: "-username" },
  { value: "email", label: "Email A–Ž", api: "email" },
  { value: "id", label: "ID", api: "id" },
] as const satisfies readonly ListOption<ApiSort>[];

export const USER_STATUS_OPTIONS = [
  { value: "aktivni", label: "Aktivni", api: "active" },
  { value: "blokirani", label: "Blokirani", api: "blocked" },
] as const satisfies readonly ListOption<ApiStatus>[];

/** /korisnici?q=&status=&sort=&strana= */
export const userListSchema = z.object({
  q: searchParam,
  status: choiceParam(optionValues(USER_STATUS_OPTIONS)),
  sort: sortParam(optionValues(USER_SORT_OPTIONS), "-registracija"),
});

export type UserListParams = z.output<typeof userListSchema>;

export const toUserApiParams = (
  params: UserListParams,
  page: number,
): UserFilterParams => ({
  q: params.q,
  status: findOption(USER_STATUS_OPTIONS, params.status)?.api,
  sort: findOption(USER_SORT_OPTIONS, params.sort)?.api,
  page,
});
