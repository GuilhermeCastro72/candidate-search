import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

/** Handlers every test gets: the server is awake and nobody is signed in. */
export const defaultHandlers = [
  http.get("/api/health", () => HttpResponse.json({ ok: true })),
  http.get("/api/auth/me", () => HttpResponse.json({ user: null })),
];

export const server = setupServer(...defaultHandlers);
