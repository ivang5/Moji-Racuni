import { request } from "../api/http";
import type {
  AuthTokens,
  PasswordChangeInput,
  User,
  UserFilterParams,
  UserPage,
  UserUpdateInput,
} from "../types/api";

export const getUser = (id: number) => request<User>(`/api/users/${id}/`);

export const filterUsers = (params: UserFilterParams) =>
  request<UserPage>("/api/users/filter/", { query: { ...params } });

/** 409 za zauzeto korisničko ime; 400 sa porukama po poljima u ApiError.details. */
export const updateUser = (id: number, input: UserUpdateInput) =>
  request<User>(`/api/users/${id}/`, { method: "PUT", json: input });

/** BE poništava sve dotadašnje refresh tokene i vraća nov par za ovu sesiju. */
export const updateUserPassword = (id: number, input: PasswordChangeInput) =>
  request<AuthTokens>(`/api/users/update-password/${id}/`, {
    method: "PUT",
    json: input,
  });
