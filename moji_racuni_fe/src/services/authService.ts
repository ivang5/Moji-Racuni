import { request } from "../api/http";
import type {
  AuthTokens,
  LoginInput,
  RegistrationInput,
  User,
} from "../types/api";

export const obtainTokens = (input: LoginInput) =>
  request<AuthTokens>("/api/token/", {
    method: "POST",
    json: input,
    auth: false,
  });

export const registerUser = (input: RegistrationInput) =>
  request<User>("/api/users/", { method: "POST", json: input, auth: false });

/** Poništava refresh token na BE-u; keepalive da zahtev stigne i ako se stranica zatvara. */
export const blacklistRefreshToken = (refresh: string) =>
  request<null>("/api/token/blacklist/", {
    method: "POST",
    json: { refresh },
    auth: false,
    keepalive: true,
  });
