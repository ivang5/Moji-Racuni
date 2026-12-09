import { request } from "../api/http";
import type {
  AuthTokens,
  EmailVerificationResendInput,
  EmailVerificationResult,
  LoginInput,
  PasswordResetConfirmInput,
  PasswordResetLink,
  PasswordResetRequestInput,
  PasswordResetResult,
  RegistrationInput,
  RegistrationResult,
} from "../types/api";

export const obtainTokens = (input: LoginInput) =>
  request<AuthTokens>("/api/token/", {
    method: "POST",
    json: input,
    auth: false,
  });

/** Nalog sa nepotvrđenom email adresom; BE šalje link za potvrdu i ne prijavljuje korisnika. */
export const registerUser = (input: RegistrationInput) =>
  request<RegistrationResult>("/api/users/", {
    method: "POST",
    json: input,
    auth: false,
  });

/** Token iz linka; greške TOKEN_INVALID, TOKEN_EXPIRED (400) i EMAIL_TAKEN (409). */
export const verifyEmail = (token: string) =>
  request<EmailVerificationResult>("/api/email-verification/", {
    method: "POST",
    json: { token },
    auth: false,
  });

/** Uvek 204, bez obzira da li nalog postoji (BE ne otkriva registrovane adrese). */
export const resendVerificationEmail = (input: EmailVerificationResendInput) =>
  request<null>("/api/email-verification/resend/", {
    method: "POST",
    json: input,
    auth: false,
  });

/** Link za novu lozinku; uvek 204, bez obzira da li nalog postoji. */
export const requestPasswordReset = (input: PasswordResetRequestInput) =>
  request<null>("/api/password-reset/", {
    method: "POST",
    json: input,
    auth: false,
  });

/** Provera linka pre unosa lozinke (link ostaje važeći); greške TOKEN_INVALID i TOKEN_EXPIRED (400). */
export const checkPasswordResetLink = (link: PasswordResetLink) =>
  request<PasswordResetResult>("/api/password-reset/check/", {
    method: "POST",
    json: link,
    auth: false,
  });

/** Nova lozinka; BE odjavljuje sve sesije naloga i ne prijavljuje korisnika. */
export const confirmPasswordReset = (input: PasswordResetConfirmInput) =>
  request<PasswordResetResult>("/api/password-reset/confirm/", {
    method: "POST",
    json: input,
    auth: false,
  });

/** Poništava refresh token na BE-u; keepalive da zahtev stigne i ako se stranica zatvara. */
export const blacklistRefreshToken = (refresh: string) =>
  request<null>("/api/token/blacklist/", {
    method: "POST",
    json: { refresh },
    auth: false,
    keepalive: true,
  });
