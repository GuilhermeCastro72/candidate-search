import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { createTestQueryClient } from "../test/queryClient";
import { useGuestLogin, useLogin, useLogout, useMe, useSignup } from "./hooks";

const user = { id: "user-1", email: "ada@example.com", isGuest: false };

const renderWithClient = <T,>(hook: () => T) => {
  const client = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { ...renderHook(hook, { wrapper }), client };
};

describe("auth hooks", () => {
  it("useMe resolves to null when nobody is signed in", async () => {
    const { result } = renderWithClient(() => useMe());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("a login stores the user as the current user, and a logout clears it", async () => {
    const { result } = renderWithClient(() => ({ me: useMe(), login: useLogin(), logout: useLogout() }));
    await waitFor(() => expect(result.current.me.data).toBeNull());

    // Query observers hear about cache writes on the next tick, so wait for the update.
    await act(() => result.current.login.mutateAsync({ email: user.email, password: "correct horse" }));
    await waitFor(() => expect(result.current.me.data).toEqual(user));

    await act(() => result.current.logout.mutateAsync());
    await waitFor(() => expect(result.current.me.data).toBeNull());
  });

  it("forgets the previous user's cached data on logout", async () => {
    const { result, client } = renderWithClient(() => useLogout());
    client.setQueryData(["roles"], [{ id: "r1", name: "Previous user's role" }]);

    await act(() => result.current.mutateAsync());

    expect(client.getQueryData(["roles"])).toBeUndefined();
    expect(client.getQueryData(["me"])).toBeNull();
  });

  const credentials = { email: "ada@example.com", password: "correct horse" };

  it.each([
    ["login", false, () => { const login = useLogin(); return () => login.mutateAsync(credentials); }],
    ["signup", false, () => { const signup = useSignup(); return () => signup.mutateAsync(credentials); }],
    ["guest login", true, () => { const guest = useGuestLogin(); return () => guest.mutateAsync(); }],
  ])("forgets the previous user's cached data on %s", async (_label, isGuest, useSignInAction) => {
    const { result, client } = renderWithClient(useSignInAction);
    client.setQueryData(["roles"], [{ id: "r1", name: "Previous user's role" }]);

    await act(() => result.current());

    expect(client.getQueryData(["roles"])).toBeUndefined();
    expect(client.getQueryData(["me"])).toMatchObject({ isGuest });
  });
});
