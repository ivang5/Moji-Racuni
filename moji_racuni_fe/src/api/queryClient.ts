import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./errors";

const DEFAULT_STALE_TIME = 30 * 1000;
const DEFAULT_GC_TIME = 10 * 60 * 1000;

// Odgovor 4xx se ne menja ponavljanjem; ponavljaju se mrežne greške i greške servera
const shouldRetry = (failureCount: number, error: Error) => {
  if (
    error instanceof ApiError &&
    error.status !== null &&
    error.status < 500
  ) {
    return false;
  }
  return failureCount < 1;
};

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: DEFAULT_STALE_TIME,
      gcTime: DEFAULT_GC_TIME,
      retry: shouldRetry,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 0,
    },
  },
});
