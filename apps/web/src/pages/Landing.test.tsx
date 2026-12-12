import { COPY } from "@cs/shared";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { currentPath, renderApp } from "../test/renderApp";
import { server } from "../test/server";
import { testSession } from "../test/session";

const guest = { id: "g1", email: null, isGuest: true };

/** A health check that stays unanswered until the test releases it, like a server still waking up. */
const sleepingHealth = () => {
  let wake = () => {};
  const answered = new Promise<void>((resolve) => {
    wake = resolve;
  });
  server.use(
    http.get("/api/health", async () => {
      await answered;
      return HttpResponse.json({ ok: true });
    }),
  );
  return { wake: () => wake() };
};

describe("Landing", () => {
  it("sends a signed-in visitor to /roles", async () => {
    testSession.signIn({ id: "u1", email: "ada@example.com", isGuest: false });

    renderApp("/");

    expect(await screen.findByRole("heading", { name: "Roles" })).toBeInTheDocument();
    expect(currentPath()).toBe("/roles");
  });

  it("shows the landing while the session check is still pending", async () => {
    server.use(
      http.get("/api/auth/me", async () => {
        await delay("infinite");
        return HttpResponse.json({ user: null });
      }),
    );

    renderApp("/");

    expect(screen.getByRole("button", { name: "Try the demo" })).toBeInTheDocument();
    expect(currentPath()).toBe("/");
  });

  it("pings health on mount", async () => {
    let pinged = false;
    server.use(
      http.get("/api/health", () => {
        pinged = true;
        return HttpResponse.json({ ok: true });
      }),
    );

    renderApp("/");

    await waitFor(() => expect(pinged).toBe(true));
  });

  it("shows the wake text while health hasn't answered, then signs in as a guest and opens /roles", async () => {
    const health = sleepingHealth();
    let guestRequests = 0;
    server.use(
      http.post("/api/auth/guest", () => {
        guestRequests += 1;
        return HttpResponse.json({ user: testSession.signIn(guest) }, { status: 201 });
      }),
    );
    renderApp("/");

    await userEvent.click(screen.getByRole("button", { name: "Try the demo" }));

    expect(await screen.findByRole("button", { name: COPY.waking })).toBeDisabled();
    expect(guestRequests).toBe(0);

    health.wake();

    expect(await screen.findByRole("heading", { name: "Roles" })).toBeInTheDocument();
    expect(currentPath()).toBe("/roles");
    expect(guestRequests).toBe(1);
  });

  it("doesn't sign in as a guest if the visitor leaves while the server is waking", async () => {
    const health = sleepingHealth();
    const guestLogin = countGuestRequests();
    renderApp("/");

    await userEvent.click(screen.getByRole("button", { name: "Try the demo" }));
    await screen.findByRole("button", { name: COPY.waking });
    await userEvent.click(screen.getByRole("link", { name: "Log in" }));
    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();

    health.wake();
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(guestLogin.requests).toBe(0);
    expect(currentPath()).toBe("/login");
  });

  it("never shows the idle label between the wake text and the guest login", async () => {
    const health = sleepingHealth();
    renderApp("/");
    const button = screen.getByRole("button", { name: "Try the demo" });
    const labels: string[] = [];
    const watcher = new MutationObserver(() => labels.push(button.textContent ?? ""));
    watcher.observe(button, { childList: true, characterData: true, subtree: true });

    await userEvent.click(button);
    await screen.findByRole("button", { name: COPY.waking });
    health.wake();
    await screen.findByRole("heading", { name: "Roles" });
    watcher.disconnect();

    expect(labels).not.toContain("Try the demo");
  });

  it("goes straight to guest login when the server is already awake", async () => {
    renderApp("/");
    await waitFor(() => expect(screen.getByRole("button", { name: "Try the demo" })).toBeEnabled());

    await userEvent.click(screen.getByRole("button", { name: "Try the demo" }));

    expect(await screen.findByRole("heading", { name: "Roles" })).toBeInTheDocument();
    expect(screen.queryByText(COPY.waking)).not.toBeInTheDocument();
  });

  it.each([
    ["an HTTP error", () => HttpResponse.json({ error: { code: "INTERNAL", message: "down" } }, { status: 502 })],
    ["a network error", () => HttpResponse.error()],
  ])("still signs in as a guest when health answers with %s", async (_label, healthResponse) => {
    server.use(http.get("/api/health", healthResponse));
    renderApp("/");

    await userEvent.click(screen.getByRole("button", { name: "Try the demo" }));

    expect(await screen.findByRole("heading", { name: "Roles" })).toBeInTheDocument();
    expect(testSession.user()).toEqual({ id: "guest-1", email: null, isGuest: true });
  });

  const countGuestRequests = () => {
    const counter = { requests: 0 };
    server.use(
      http.post("/api/auth/guest", async () => {
        counter.requests += 1;
        await delay(20);
        return HttpResponse.json({ user: testSession.signIn(guest) }, { status: 201 });
      }),
    );
    return counter;
  };

  it("sends exactly one guest request for a double click while the server is awake", async () => {
    const guestLogin = countGuestRequests();
    renderApp("/");

    await userEvent.dblClick(screen.getByRole("button", { name: "Try the demo" }));

    expect(await screen.findByRole("heading", { name: "Roles" })).toBeInTheDocument();
    expect(guestLogin.requests).toBe(1);
  });

  it("sends exactly one guest request for a double click while the server is waking", async () => {
    const health = sleepingHealth();
    const guestLogin = countGuestRequests();
    renderApp("/");

    await userEvent.dblClick(screen.getByRole("button", { name: "Try the demo" }));
    health.wake();

    expect(await screen.findByRole("heading", { name: "Roles" })).toBeInTheDocument();
    expect(guestLogin.requests).toBe(1);
  });

  it("shows the API's message in red pen when guest login fails", async () => {
    server.use(
      http.post("/api/auth/guest", () =>
        HttpResponse.json({ error: { code: "INTERNAL", message: COPY.internalError } }, { status: 500 }),
      ),
    );
    renderApp("/");

    await userEvent.click(screen.getByRole("button", { name: "Try the demo" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(COPY.internalError);
    expect(currentPath()).toBe("/");
  });

  it("labels its demo resume as fictional and links to log in, sign up and GitHub", () => {
    renderApp("/");

    expect(screen.getByText("Fictional resume for demo purposes")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "Sign up" })).toHaveAttribute("href", "/signup");
    expect(screen.getByRole("link", { name: /GitHub/ })).toHaveAttribute(
      "href",
      "https://github.com/GuilhermeCastro72/candidate-search",
    );
  });
});
