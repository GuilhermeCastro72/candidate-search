import { COPY } from "@cs/shared";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { currentPath, renderApp } from "../test/renderApp";
import { server } from "../test/server";
import { testSession } from "../test/session";

const fillAndSubmit = async (email: string, password: string) => {
  await userEvent.type(screen.getByLabelText("Email"), email);
  await userEvent.type(screen.getByLabelText("Password"), password);
  await userEvent.click(screen.getByRole("button", { name: "Log in" }));
};

describe("Login", () => {
  it("offers browser autofill for saved credentials", () => {
    renderApp("/login");

    expect(screen.getByLabelText("Email")).toHaveAttribute("autocomplete", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "current-password");
  });

  it("shows the API's own message for wrong credentials", async () => {
    server.use(
      http.post("/api/auth/login", () =>
        HttpResponse.json({ error: { code: "INVALID_CREDENTIALS", message: COPY.invalidCredentials } }, { status: 401 }),
      ),
    );
    renderApp("/login");

    await fillAndSubmit("ada@example.com", "wrong password");

    expect(await screen.findByRole("alert")).toHaveTextContent(COPY.invalidCredentials);
    expect(currentPath()).toBe("/login");
  });

  it("sends the credentials and opens /roles", async () => {
    let sent: unknown;
    server.use(
      http.post("/api/auth/login", async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ user: testSession.signIn({ id: "u1", email: "ada@example.com", isGuest: false }) });
      }),
    );
    renderApp("/login");

    await fillAndSubmit("ada@example.com", "correct horse");

    expect(await screen.findByRole("heading", { name: "Roles" })).toBeInTheDocument();
    expect(currentPath()).toBe("/roles");
    expect(sent).toEqual({ email: "ada@example.com", password: "correct horse" });
  });
});
