import { request } from "../api/http";
import type {
  AccountDeleteInput,
  AuthTokens,
  PasswordChangeInput,
  User,
  UserFilterParams,
  UserPage,
  UserUpdateInput,
} from "../types/api";

export const getUser = (id: number) => request<User>(`/api/users/${id}/`);

export const filterUsers = (params: UserFilterParams) =>
  request<UserPage>("/api/users/", { query: { ...params } });

/** Greške validacije (zauzeto korisničko ime, email) su u ApiError.fieldErrors. */
export const updateUser = (id: number, input: UserUpdateInput) =>
  request<User>(`/api/users/${id}/`, { method: "PUT", json: input });

/** BE poništava sve dotadašnje refresh tokene i vraća nov par za ovu sesiju. */
export const updateUserPassword = (id: number, input: PasswordChangeInput) =>
  request<AuthTokens>(`/api/users/${id}/password/`, {
    method: "PUT",
    json: input,
  });

/**
 * Briše nalog i sve podatke korisnika; tokeni naloga posle toga ne važe. Pogrešna lozinka:
 * ApiError sa fieldErrors.password; THROTTLED kod previše pokušaja.
 */
export const deleteAccount = (id: number, input: AccountDeleteInput) =>
  request<void>(`/api/users/${id}/delete/`, { method: "POST", json: input });
