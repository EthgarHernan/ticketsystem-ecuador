import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";

function shouldRetry(failureCount, error) {
  if (failureCount >= 2) {
    return false;
  }

  return Number(error?.status) >= 500;
}

function notifyError(error) {
  if (error?.message) {
    toast.error(error.message);
  }
}

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: notifyError,
  }),
  mutationCache: new MutationCache({
    onError: notifyError,
  }),
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      retry: shouldRetry,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: shouldRetry,
    },
  },
});
