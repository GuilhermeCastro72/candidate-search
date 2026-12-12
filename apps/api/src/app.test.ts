import { closeTestDb, resetTestDb } from "@cs/core/testing";
import { COPY } from "@cs/shared";
import express from "express";
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { HttpError, createErrorHandler } from "./errors.js";
import { buildTestApp } from "./test/testApp.js";

let app: Express;

beforeAll(async () => {
  app = buildTestApp(await resetTestDb());
});

afterAll(closeTestDb);

describe("app skeleton", () => {
  it("answers the health check", async () => {
    const response = await request(app).get("/api/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });

  it("answers unknown API routes with a JSON 404", async () => {
    const response = await request(app).get("/api/nope");
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });

  it("rejects malformed JSON bodies as VALIDATION", async () => {
    const response = await request(app).post("/api/auth/login").set("content-type", "application/json").send("{oops");
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION");
  });

  it("answers an oversized JSON body with 413 and the JSON error shape", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "a@b.co", password: "x".repeat(200 * 1024) });
    expect(response.status).toBe(413);
    expect(response.body).toEqual({ error: { code: "PAYLOAD_TOO_LARGE", message: COPY.payloadTooLarge } });
    expect(log).not.toHaveBeenCalled();
  });
});

describe("HttpError", () => {
  it("carries status, code and message", () => {
    const error = new HttpError(409, "TAKEN", "Already taken.");
    expect(error).toMatchObject({ status: 409, code: "TAKEN", message: "Already taken." });
    expect(error).toBeInstanceOf(Error);
  });
});

describe("error handler", () => {
  it("hides unexpected errors behind a generic 500 and logs them", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = express();
    broken.get("/boom", () => {
      throw new Error("secret detail");
    });
    broken.get("/http", () => {
      throw new HttpError(418, "TEAPOT", "Short and stout.");
    });
    broken.use(createErrorHandler());

    const boom = await request(broken).get("/boom");
    expect(boom.status).toBe(500);
    expect(boom.body).toEqual({ error: { code: "INTERNAL", message: expect.any(String) } });
    expect(JSON.stringify(boom.body)).not.toContain("secret detail");
    expect(log).toHaveBeenCalled();

    const teapot = await request(broken).get("/http");
    expect(teapot.status).toBe(418);
    expect(teapot.body).toEqual({ error: { code: "TEAPOT", message: "Short and stout." } });
  });
});
