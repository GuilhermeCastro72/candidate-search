import { closeTestDb, resetTestDb } from "@cs/core/testing";
import type { Db } from "@cs/core";
import { sessions } from "@cs/core";
import { count } from "drizzle-orm";
import express from "express";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { loadConfig } from "../config.js";
import { SESSION_COOKIE_NAME, createSessionMiddleware, startSession } from "./session.js";

let db: Db;

beforeEach(async () => {
  db = await resetTestDb();
});

afterAll(closeTestDb);

const buildApp = (env: Record<string, string>) => {
  const config = loadConfig({ DATABASE_URL: "unused", ...env });
  const app = express();
  app.set("trust proxy", 1);
  app.use(createSessionMiddleware(db, config));
  app.get("/login", async (req, res) => {
    await startSession(req, "user-1");
    res.json({ ok: true });
  });
  app.get("/whoami", (req, res) => {
    res.json({ userId: req.session.userId ?? null });
  });
  return app;
};

describe("session middleware", () => {
  it("sets an httpOnly, lax cookie that lasts a week and persists the session in Postgres", async () => {
    const response = await request(buildApp({})).get("/login");
    const cookie = String(response.headers["set-cookie"]);
    expect(cookie.startsWith(`${SESSION_COOKIE_NAME}=`)).toBe(true);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    // express-session sends the lifetime as Expires, not Max-Age.
    const expires = new Date(/Expires=([^;]+)/i.exec(cookie)?.[1] ?? "").getTime();
    expect(Math.abs(expires - (Date.now() + 7 * 24 * 60 * 60 * 1000))).toBeLessThan(60_000);
    expect(cookie).not.toMatch(/Secure/i);
    const [row] = await db.select({ value: count() }).from(sessions);
    expect(row?.value).toBe(1);
  });

  it("restores the user id from the cookie", async () => {
    const agent = request.agent(buildApp({}));
    await agent.get("/login");
    expect((await agent.get("/whoami")).body).toEqual({ userId: "user-1" });
  });

  it("marks the cookie Secure in production", async () => {
    const app = buildApp({ NODE_ENV: "production", SESSION_SECRET: "s3cret" });
    const response = await request(app).get("/login").set("x-forwarded-proto", "https");
    expect(String(response.headers["set-cookie"])).toMatch(/Secure/i);
  });

  it("issues a new session id when a session starts, so a planted cookie is useless", async () => {
    const app = buildApp({});
    const first = await request(app).get("/login");
    const planted = String(first.headers["set-cookie"]).split(";")[0]!;
    const second = await request(app).get("/login").set("cookie", planted);
    expect(String(second.headers["set-cookie"]).split(";")[0]).not.toBe(planted);
    expect((await request(app).get("/whoami").set("cookie", planted)).body).toEqual({ userId: null });
  });
});
