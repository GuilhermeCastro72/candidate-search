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
  await userEvent.click(screen.getByRole("button", { name: "Sign up" }));
};

describe("Signup", () => {
  it("shows the demo warning above the form", () => {
    renderApp("/signup");

    expect(screen.getByRole("heading", { name: "Sign up" })).toBeInTheDocument();
    expect(screen.getByText(COPY.demoWarning)).toBeInTheDocument();
  });

  it("offers browser autofill for a new account", () => {
    renderApp("/signup");

    expect(screen.getByLabelText("Email")).toHaveAttribute("autocomplete", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "new-password");
  });

  it("shows the API's own message when sign-up is refused", async () => {
    server.use(
      http.post("/api/auth/signup", () =>
        HttpResponse.json({ error: { code: "EMAIL_TAKEN", message: COPY.emailTaken } }, { status: 409 }),
      ),
    );
    renderApp("/signup");

    await fillAndSubmit("ada@example.com", "long enough password");

    expect(await screen.findByRole("alert")).toHaveTextContent(COPY.emailTaken);
    expect(currentPath()).toBe("/signup");
    expect(screen.getByRole("button", { name: "Sign up" })).toBeEnabled();
  });

  it("disables the button while signing up, then opens /roles", async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post("/api/auth/signup", async () => {
        await held;
        return HttpResponse.json(
          { user: testSession.signIn({ id: "u1", email: "ada@example.com", isGuest: false }) },
          { status: 201 },
        );
      }),
    );
    renderApp("/signup");

    await fillAndSubmit("ada@example.com", "long enough password");

    expect(await screen.findByRole("button", { name: "Signing up…" })).toBeDisabled();
    release();
    expect(await screen.findByRole("heading", { name: "Roles" })).toBeInTheDocument();
    expect(currentPath()).toBe("/roles");
  });
});
