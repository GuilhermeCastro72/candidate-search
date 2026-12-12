import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { createTestQueryClient } from "../test/queryClient";
import { server } from "../test/server";
import { useLogin, useLogout, useMe } from "./hooks";

const user = { id: "u1", email: "ada@example.com", isGuest: false };

const renderWithClient = <T,>(hook: () => T) => {
  const client = createTestQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(hook, { wrapper });
};

describe("auth hooks", () => {
  it("useMe resolves to null when nobody is signed in", async () => {
    const { result } = renderWithClient(() => useMe());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("a login stores the user as the current user, and a logout clears it", async () => {
    server.use(
      http.post("/api/auth/login", () => HttpResponse.json({ user })),
      http.post("/api/auth/logout", () => new HttpResponse(null, { status: 204 })),
    );
    const { result } = renderWithClient(() => ({ me: useMe(), login: useLogin(), logout: useLogout() }));
    await waitFor(() => expect(result.current.me.data).toBeNull());

    // Query observers hear about cache writes on the next tick, so wait for the update.
    await act(() => result.current.login.mutateAsync({ email: user.email, password: "correct horse" }));
    await waitFor(() => expect(result.current.me.data).toEqual(user));

    await act(() => result.current.logout.mutateAsync());
    await waitFor(() => expect(result.current.me.data).toBeNull());
  });
});
