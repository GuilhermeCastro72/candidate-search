import { QueryClient } from "@tanstack/react-query";

/** A fresh client per test: no retries, so failures surface immediately. */
export const createTestQueryClient = (): QueryClient =>
  new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
