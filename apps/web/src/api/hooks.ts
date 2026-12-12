import type { AuthUser } from "@cs/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./client";

export type Credentials = { email: string; password: string };

type UserBody = { user: AuthUser };

const ME_KEY = ["me"] as const;

const postJson = <T>(path: string, body?: unknown): Promise<T> =>
  apiFetch<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

/** The signed-in user, or null when nobody is. */
export const useMe = () =>
  useQuery({
    queryKey: ME_KEY,
    queryFn: async () => (await apiFetch<{ user: AuthUser | null }>("/api/auth/me")).user,
  });

const useSignIn = <TVariables>(request: (variables: TVariables) => Promise<UserBody>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: ({ user }) => queryClient.setQueryData(ME_KEY, user),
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
    onSuccess: () => queryClient.setQueryData(ME_KEY, null),
  });
};
