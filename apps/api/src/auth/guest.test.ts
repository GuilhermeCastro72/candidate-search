import { sessions, users } from "@cs/core";
import type { Db } from "@cs/core";
import { closeTestDb, resetTestDb } from "@cs/core/testing";
import { count, eq } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buildTestApp } from "../test/testApp.js";

let db: Db;
let app: ReturnType<typeof buildTestApp>;

beforeEach(async () => {
  db = await resetTestDb();
  app = buildTestApp(db);
});

afterAll(closeTestDb);

describe("guest login", () => {
  it("creates a guest user and logs in as it", async () => {
    const agent = request.agent(app);
    const guest = await agent.post("/api/auth/guest");
    expect(guest.status).toBe(201);
    expect(guest.body.user).toMatchObject({ email: null, isGuest: true });

    const me = await agent.get("/api/auth/me");
    expect(me.body.user).toEqual({ id: guest.body.user.id, email: null, isGuest: true });
    const [row] = await db.select().from(users).where(eq(users.id, guest.body.user.id));
    expect(row).toMatchObject({ isGuest: true, passwordHash: null });
  });

  it("gives every guest their own account", async () => {
    const first = await request(app).post("/api/auth/guest");
    const second = await request(app).post("/api/auth/guest");
    expect(first.body.user.id).not.toBe(second.body.user.id);
  });

  it("starts a fresh session id each time", async () => {
    const first = await request(app).post("/api/auth/guest");
    const firstCookie = String(first.headers["set-cookie"]).split(";")[0]!;
    const second = await request(app).post("/api/auth/guest").set("cookie", firstCookie);
    expect(String(second.headers["set-cookie"]).split(";")[0]).not.toBe(firstCookie);
  });

  it("logs a guest out when cleanup has removed the account but the cookie lives on", async () => {
    const agent = request.agent(app);
    const guest = await agent.post("/api/auth/guest");
    await db.delete(users).where(eq(users.id, guest.body.user.id));

    expect((await agent.get("/api/auth/me")).body).toEqual({ user: null });
    const [row] = await db.select({ value: count() }).from(sessions);
    expect(row?.value).toBe(0);
  });
});
