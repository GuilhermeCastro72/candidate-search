import { http, HttpResponse } from "msw";
import { COPY } from "@cs/shared";
import { describe, expect, it, vi } from "vitest";
import { server } from "../test/server";
import { ApiError, apiFetch } from "./client";

describe("apiFetch", () => {
  it("sends cookies and JSON, and returns the parsed body", async () => {
    // Node's Request drops `credentials`, so check what apiFetch hands to fetch itself.
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    let seen: { contentType: string | null; body: unknown } | undefined;
    server.use(
      http.post("/api/echo", async ({ request }) => {
        seen = { contentType: request.headers.get("content-type"), body: await request.json() };
        return HttpResponse.json({ ok: true });
      }),
    );

    const result = await apiFetch<{ ok: boolean }>("/api/echo", { method: "POST", body: JSON.stringify({ a: 1 }) });

    expect(result).toEqual({ ok: true });
    expect(fetchSpy).toHaveBeenCalledWith("/api/echo", expect.objectContaining({ credentials: "include" }));
    expect(seen).toEqual({ contentType: "application/json", body: { a: 1 } });
    fetchSpy.mockRestore();
  });

  it("returns null for an empty 204", async () => {
    server.use(http.post("/api/empty", () => new HttpResponse(null, { status: 204 })));

    await expect(apiFetch("/api/empty", { method: "POST" })).resolves.toBeNull();
  });

  it("throws ApiError with the status, code and message the API sent", async () => {
    server.use(
      http.post("/api/auth/login", () =>
        HttpResponse.json({ error: { code: "INVALID_CREDENTIALS", message: "Incorrect email or password." } }, { status: 401 }),
      ),
    );

    const error = await apiFetch("/api/auth/login", { method: "POST" }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, code: "INVALID_CREDENTIALS", message: "Incorrect email or password." });
  });

  it("throws a generic ApiError when the error body isn't the API's shape", async () => {
    server.use(http.get("/api/broken", () => new HttpResponse("Bad Gateway", { status: 502 })));

    await expect(apiFetch("/api/broken")).rejects.toMatchObject({ status: 502, code: "UNKNOWN" });
  });

  it("throws a generic ApiError when a 2xx body isn't JSON", async () => {
    server.use(http.get("/api/html", () => HttpResponse.html("<!doctype html><title>Sleeping</title>")));

    const error = await apiFetch("/api/html").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 200, code: "UNKNOWN", message: COPY.internalError });
  });

  it("throws a NETWORK ApiError when the server can't be reached", async () => {
    server.use(http.get("/api/down", () => HttpResponse.error()));

    await expect(apiFetch("/api/down")).rejects.toMatchObject({ status: 0, code: "NETWORK" });
  });
});
