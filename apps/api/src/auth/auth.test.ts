import { sessions, users } from "@cs/core";
import type { Db } from "@cs/core";
import { closeTestDb, resetTestDb } from "@cs/core/testing";
import { COPY } from "@cs/shared";
import { count, eq } from "drizzle-orm";
import express from "express";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createErrorHandler } from "../errors.js";
import { buildTestApp, testConfig } from "../test/testApp.js";
import { createRequireUser } from "./requireUser.js";
import { SESSION_COOKIE_NAME, createSessionMiddleware } from "./session.js";

let db: Db;
let app: ReturnType<typeof buildTestApp>;

beforeEach(async () => {
  db = await resetTestDb();
  app = buildTestApp(db);
});

afterAll(closeTestDb);

const credentials = { email: "Ada@Example.com", password: "correct horse" };

const sessionCount = async (): Promise<number> => {
  const [row] = await db.select({ value: count() }).from(sessions);
  return row?.value ?? 0;
};

describe("sign-up", () => {
  it("creates an account, logs in and lowercases the email", async () => {
    const agent = request.agent(app);
    const signup = await agent.post("/api/auth/signup").send(credentials);
    expect(signup.status).toBe(201);
    expect(signup.body.user).toMatchObject({ email: "ada@example.com", isGuest: false });

    const me = await agent.get("/api/auth/me");
    expect(me.body.user).toEqual({ id: signup.body.user.id, email: "ada@example.com", isGuest: false });
  });

  it("never returns or stores the plain password", async () => {
    const signup = await request(app).post("/api/auth/signup").send(credentials);
    expect(JSON.stringify(signup.body)).not.toMatch(/password|hash/i);
    const [row] = await db.select().from(users);
    expect(row?.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it("rejects a duplicate email with 409, ignoring case", async () => {
    await request(app).post("/api/auth/signup").send(credentials);
    const again = await request(app).post("/api/auth/signup").send({ ...credentials, email: "ADA@example.com" });
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: { code: "EMAIL_TAKEN", message: COPY.emailTaken } });
  });

  it.each([
    ["a short password", { email: "a@b.co", password: "short" }, COPY.passwordTooShort],
    ["a password over 72 bytes", { email: "a@b.co", password: "a".repeat(73) }, COPY.passwordTooLong],
    ["a bad email", { email: "not-an-email", password: "correct horse" }, COPY.invalidEmail],
    ["a missing password", { email: "a@b.co" }, COPY.passwordRequired],
    ["a non-string password", { email: "a@b.co", password: 12345678 }, COPY.passwordRequired],
    ["a missing email", { password: "correct horse" }, COPY.invalidEmail],
    ["a non-string email", { email: 42, password: "correct horse" }, COPY.invalidEmail],
  ])("rejects %s with 400 VALIDATION and only our copy", async (_name, body, message) => {
    const response = await request(app).post("/api/auth/signup").send(body);
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { code: "VALIDATION", message } });
    expect(await sessionCount()).toBe(0);
  });
});

describe("login", () => {
  beforeEach(async () => {
    await request(app).post("/api/auth/signup").send(credentials);
  });

  it("logs in with the right password, case-insensitive on email", async () => {
    const agent = request.agent(app);
    const login = await agent.post("/api/auth/login").send({ email: "ADA@example.com", password: credentials.password });
    expect(login.status).toBe(200);
    expect(login.body.user.email).toBe("ada@example.com");
    expect((await agent.get("/api/auth/me")).body.user.email).toBe("ada@example.com");
  });

  it("gives a wrong password and an unknown email the same 401", async () => {
    const wrongPassword = await request(app).post("/api/auth/login").send({ email: credentials.email, password: "wrong horse" });
    const unknownEmail = await request(app).post("/api/auth/login").send({ email: "nobody@example.com", password: "wrong horse" });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body).toEqual({ error: { code: "INVALID_CREDENTIALS", message: COPY.invalidCredentials } });
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it("rejects a malformed body with 400 VALIDATION", async () => {
    const response = await request(app).post("/api/auth/login").send({ email: credentials.email });
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { code: "VALIDATION", message: COPY.passwordRequired } });
  });

  it("starts a fresh session id, so an old one is never reused", async () => {
    const earlier = await request(app).post("/api/auth/signup").send({ email: "other@example.com", password: "correct horse" });
    const earlierCookie = String(earlier.headers["set-cookie"]).split(";")[0]!;
    const login = await request(app).post("/api/auth/login").set("cookie", earlierCookie).send(credentials);
    expect(String(login.headers["set-cookie"]).split(";")[0]).not.toBe(earlierCookie);
    expect((await request(app).get("/api/auth/me").set("cookie", earlierCookie)).body).toEqual({ user: null });
  });
});

describe("logout and me", () => {
  it("logout ends the session", async () => {
    const agent = request.agent(app);
    await agent.post("/api/auth/signup").send(credentials);
    const logout = await agent.post("/api/auth/logout");
    expect(logout.status).toBe(204);
    expect(String(logout.headers["set-cookie"])).toMatch(new RegExp(`^${SESSION_COOKIE_NAME}=;`));
    expect((await agent.get("/api/auth/me")).body).toEqual({ user: null });
    expect(await sessionCount()).toBe(0);
  });

  it("logout without a session still succeeds", async () => {
    expect((await request(app).post("/api/auth/logout")).status).toBe(204);
  });

  it("me is null without a session", async () => {
    expect((await request(app).get("/api/auth/me")).body).toEqual({ user: null });
  });
});

describe("requireUser", () => {
  const buildProtectedApp = () => {
    const protectedApp = express();
    protectedApp.use(createSessionMiddleware(db, testConfig()));
    protectedApp.get("/protected", createRequireUser(db), (req, res) => {
      res.json({ user: req.user });
    });
    protectedApp.use(createErrorHandler());
    return protectedApp;
  };

  it("answers 401 UNAUTHENTICATED without a session", async () => {
    const response = await request(buildProtectedApp()).get("/protected");
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: { code: "UNAUTHENTICATED", message: COPY.unauthenticated } });
  });

  it("sets req.user from the session", async () => {
    const signup = await request(app).post("/api/auth/signup").send(credentials);
    const cookie = String(signup.headers["set-cookie"]).split(";")[0]!;
    const response = await request(buildProtectedApp()).get("/protected").set("cookie", cookie);
    expect(response.body.user).toEqual({ id: signup.body.user.id, isGuest: false });
  });

  it("answers 401 and destroys the session when the user row is gone", async () => {
    const signup = await request(app).post("/api/auth/signup").send(credentials);
    const cookie = String(signup.headers["set-cookie"]).split(";")[0]!;
    await db.delete(users).where(eq(users.id, signup.body.user.id));
    expect(await sessionCount()).toBe(1);

    const response = await request(buildProtectedApp()).get("/protected").set("cookie", cookie);
    expect(response.status).toBe(401);
    expect(await sessionCount()).toBe(0);
  });

  it("makes me return null when the user row is gone", async () => {
    const agent = request.agent(app);
    const signup = await agent.post("/api/auth/signup").send(credentials);
    await db.delete(users).where(eq(users.id, signup.body.user.id));

    expect((await agent.get("/api/auth/me")).body).toEqual({ user: null });
    expect(await sessionCount()).toBe(0);
  });
});
