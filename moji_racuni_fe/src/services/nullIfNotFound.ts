import { ApiError } from "../api/errors";

/** Za endpoint-e koji odgovorom 404 kažu "nema podataka" (npr. poslednji račun). */
export const nullIfNotFound = async <T>(
  promise: Promise<T>,
): Promise<T | null> => {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof ApiError && error.code === "NOT_FOUND") {
      return null;
    }
    throw error;
  }
};
