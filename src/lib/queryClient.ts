import { QueryClient } from "@tanstack/react-query";
import { DataError } from "./errors";

const NON_RETRYABLE_READ_ERRORS = new Set([
  "authentication_required",
  "conflict",
  "permission_denied",
  "validation",
]);

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnReconnect: true,
      refetchOnWindowFocus: true,
      retry(failureCount, error) {
        if (error instanceof DataError && NON_RETRYABLE_READ_ERRORS.has(error.code)) return false;
        return failureCount < 1;
      },
    },
    mutations: {
      retry: false,
    },
  },
});

export const queryKeys = {
  root: (userId: string, chronicleId: string, accessVersion: string) => ["portal", userId, chronicleId, accessVersion] as const,
  resource: (userId: string, chronicleId: string, accessVersion: string, resource: string, parameters: unknown = {}) =>
    [...queryKeys.root(userId, chronicleId, accessVersion), resource, parameters] as const,
};
