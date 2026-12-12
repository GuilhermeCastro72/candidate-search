import type { AuthUser } from "@cs/shared";
import type { QueryClient } from "@tanstack/react-query";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

export type Credentials = { email: string; password: string };

type UserBody = { user: AuthUser };

const ME_KEY = ["me"] as const;

// Sign-in and logout write the answer into the cache themselves, so a fetched session stays
// good for a while. Window-focus refetches are kept (TanStack's default): once stale, coming
// back to the tab notices a session that expired, like a guest deleted after 24 hours.
const ME_STALE_MS = 5 * 60 * 1000;

const postJson = <T>(path: string, body?: unknown): Promise<T> =>
  apiFetch<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

/** The signed-in user, or null when nobody is. */
export const useMe = () =>
  useQuery({
    queryKey: ME_KEY,
    staleTime: ME_STALE_MS,
    queryFn: async () => (await apiFetch<{ user: AuthUser | null }>("/api/auth/me")).user,
  });

/**
 * Who is signed in changed: drop everything cached for the previous user (keeping only the
 * session itself) before recording the new one, so a later user on this tab never sees it.
 */
const switchUser = (queryClient: QueryClient, user: AuthUser | null) => {
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== ME_KEY[0] });
  queryClient.setQueryData(ME_KEY, user);
};

const useSignIn = <TVariables>(request: (variables: TVariables) => Promise<UserBody>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: ({ user }) => switchUser(queryClient, user),
  });
};

export const useGuestLogin = () => useSignIn(() => postJson<UserBody>("/api/auth/guest"));

export const useLogin = () => useSignIn((credentials: Credentials) => postJson<UserBody>("/api/auth/login", credentials));

export const useSignup = () =>
  useSignIn((credentials: Credentials) => postJson<UserBody>("/api/auth/signup", credentials));

export const useLogout = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => postJson<void>("/api/auth/logout"),
    onSuccess: () => switchUser(queryClient, null),
  });
};
