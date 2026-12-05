import { useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

export function PublicQueryProvider({ children }: { children: ReactNode }) {
  // One client per request on the server, so that no visitor reads another's cache.
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } },
      })
  );
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
