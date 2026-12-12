import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { currentPath, renderApp } from "../test/renderApp";
import { server } from "../test/server";
import { testSession } from "../test/session";

const signedInAs = testSession.signIn;

describe("signed-in pages", () => {
  it("redirect to the landing page when nobody is signed in", async () => {
    renderApp("/roles");

    await waitFor(() => expect(currentPath()).toBe("/"));
    expect(screen.queryByRole("heading", { name: "Roles" })).not.toBeInTheDocument();
  });

  it("show who is signed in with an email account", async () => {
    signedInAs({ id: "u1", email: "ada@example.com", isGuest: false });

    renderApp("/roles");

    expect(await screen.findByRole("heading", { name: "Roles" })).toBeInTheDocument();
    expect(screen.getByText("ada@example.com")).toBeInTheDocument();
  });

  it("show a guest that it is a guest session", async () => {
    signedInAs({ id: "g1", email: null, isGuest: true });

    renderApp("/roles");

    expect(await screen.findByText("Guest")).toBeInTheDocument();
  });

  it("stay on screen when a background refetch of the session fails", async () => {
    signedInAs({ id: "u1", email: "ada@example.com", isGuest: false });
    const { queryClient } = renderApp("/roles");
    expect(await screen.findByRole("heading", { name: "Roles" })).toBeInTheDocument();
    server.use(http.get("/api/auth/me", () => HttpResponse.error()));

    await act(() => queryClient.refetchQueries({ queryKey: ["me"] }));
    await waitFor(() => expect(queryClient.getQueryState(["me"])?.status).toBe("error"));

    expect(screen.getByRole("heading", { name: "Roles" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("log out and return to the landing page", async () => {
    signedInAs({ id: "u1", email: "ada@example.com", isGuest: false });
    let loggedOut = false;
    server.use(
      http.post("/api/auth/logout", () => {
        loggedOut = true;
        testSession.signOut();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderApp("/roles");

    await userEvent.click(await screen.findByRole("button", { name: "Log out" }));

    await waitFor(() => expect(currentPath()).toBe("/"));
    expect(loggedOut).toBe(true);
  });
});
