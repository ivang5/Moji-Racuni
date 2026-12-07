/**
 * Backend base URL without a trailing slash, e.g. `http://192.168.1.10:8000`.
 * Empty: requests go to the app's own origin (`/api/...`), where a reverse
 * proxy forwards them to the backend (production, `npm run dev:https`).
 */
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(
  /\/+$/,
  "",
);
