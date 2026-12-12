import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { testSession } from "./session";

const emailFrom = async (request: Request): Promise<string> => {
  const body: unknown = await request.json();
  return typeof body === "object" && body !== null && "email" in body && typeof body.email === "string"
    ? body.email
    : "";
};

/**
 * Handlers every test gets: the server is awake, and the auth routes behave like the real
 * API's happy path against `testSession`. Tests override a route to make it fail or wait.
 */
export const defaultHandlers = [
  http.get("/api/health", () => HttpResponse.json({ ok: true })),
  http.get("/api/auth/me", () => HttpResponse.json({ user: testSession.user() })),
  http.post("/api/auth/guest", () =>
    HttpResponse.json({ user: testSession.signIn({ id: "guest-1", email: null, isGuest: true }) }, { status: 201 }),
  ),
  http.post("/api/auth/login", async ({ request }) =>
    HttpResponse.json({ user: testSession.signIn({ id: "user-1", email: await emailFrom(request), isGuest: false }) }),
  ),
  http.post("/api/auth/signup", async ({ request }) =>
    HttpResponse.json(
      { user: testSession.signIn({ id: "user-1", email: await emailFrom(request), isGuest: false }) },
      { status: 201 },
    ),
  ),
  http.post("/api/auth/logout", () => {
    testSession.signOut();
    return new HttpResponse(null, { status: 204 });
  }),
];

export const server = setupServer(...defaultHandlers);
