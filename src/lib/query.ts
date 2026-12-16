import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        const status = (error as { status?: number } | null)?.status;
        // 4xx responses are deterministic; retrying auth/validation failures
        // only creates duplicate requests and confusing loading states.
        if (status && status < 500) return false;
        return failureCount < 1;
      },
      staleTime: 60_000,
      refetchOnWindowFocus: false
    },
    mutations: {
      retry: 0
    }
  }
});
